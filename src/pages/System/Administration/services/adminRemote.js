// Administration on the DMS backend (api mode): users (dms_user_access) and role permissions (dms_role).
// Same results as services/admin.js ({ msg } or { err }) so the screens show them the same way.
import { ALL_MODULES } from '@/config/modules.js'
import { PERM_OVR, permDefault, permOf, registerRole, tierOf } from '@/config/permissions.js'
import { bump } from '@/data/store.js'
import { SLA_H } from '@/data/network.js'
import { adminApi, towerApi } from '@/services/dmsApi.js'
import { ENT, isGstin, roleName } from './admin.js'
import { OPS_KEY, applyOps, opsOf } from './opsRules.js'

const PLAB_OF = { edit: 'Edit', view: 'View', none: 'None' }
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '')
const errOf = (e) => ({ err: e?.message || 'Something went wrong' })

/* ---------- users ---------- */
const scopeText = (s) => {
  if (!s || (s.allCities && s.allHubs && s.allBusinesses)) return 'All cities'
  return [!s.allCities && s.cities.join(', '), !s.allHubs && s.hubs.join(', '), !s.allBusinesses && s.businesses.join(', ')].filter(Boolean).join(' · ') || '—'
}
/** a dms_user_access row → the row User management shows */
export const userRow = (r) => ({
  id: r.userId,
  name: r.user?.name || r.user?.email || `User ${r.userId}`,
  email: r.user?.email ?? '',
  role: r.roleKey,
  roleLabel: roleName(r.roleKey),
  scope: scopeText(r.scope),
  status: cap(r.status),
})

// every page (the server sends at most 200 rows a page)
export async function loadUsers() {
  const rows = []
  for (let page = 1; page <= 50; page++) {
    const d = await adminApi.users({ page })
    rows.push(...(d?.rows ?? []))
    if (!d?.rows?.length || rows.length >= (d.total ?? 0)) break
  }
  return rows.map(userRow)
}

/** the typed scope goes where the role's tier reads it: city roles → cities, station roles → hubs, business ops → businesses */
const scopeBody = (role, scope) => {
  const v = scope.trim()
  if (!v || ['admin', 'view'].includes(tierOf(role))) return {}
  if (role === 'business_ops_manager') return { allBusinesses: false, businesses: [v] }
  if (tierOf(role) === 'stn') return { allHubs: false, hubs: [v] }
  return { allCities: false, cities: [v] }
}

/** Invite = give an existing Delivez account access by e-mail; it shows as Invited until the first sign-in. */
export async function inviteRemote(v) {
  v = { ...v, name: v.name.trim(), email: v.email.trim(), scope: v.scope.trim() }
  if (!v.name) return { err: 'Name is required' }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email)) return { err: 'Enter a valid email address' }
  try {
    await adminApi.invite({ email: v.email, roleKey: v.role, status: 'invited', note: `Invited as ${v.name}`.slice(0, 400), ...scopeBody(v.role, v.scope) })
    return { msg: 'Invitation sent' }
  } catch (e) {
    return errOf(e)
  }
}

/** moves a user to another role (built-in or custom); the server applies the administrator ceiling */
export async function setRoleRemote(u, roleKey) {
  if (!roleKey || roleKey === u.role) return { err: 'Choose a different role' }
  try {
    await adminApi.updateUser(u.id, { roleKey })
    return { msg: `${u.name} is now ${roleName(roleKey)}` }
  } catch (e) {
    return errOf(e)
  }
}

export async function setUstRemote(u, st) {
  try {
    await adminApi.updateUser(u.id, { status: st.toLowerCase() })
    return { msg: '' }
  } catch (e) {
    return errOf(e)
  }
}

/* ---------- permissions ---------- */
// Each role's stored overrides as the server holds them: a change is merged into these (PUT replaces the whole map).
const SERVER = {}

// server levels → the overrides permOf() reads, for every role the server returns
export async function loadRolePerms() {
  const roles = await adminApi.roles()
  roles.forEach((r) => !r.isSystem && registerRole(r))
  for (const k of Object.keys(SERVER)) delete SERVER[k]
  for (const r of roles) {
    SERVER[r.key] = { ...r.overrides }
    for (const m of ALL_MODULES) {
      const lvl = r.permissions?.[m.id]
      if (!lvl || lvl === permDefault(r.key, m.id)) delete PERM_OVR[`${r.key}|${m.id}`]
      else PERM_OVR[`${r.key}|${m.id}`] = lvl
    }
  }
  bump()
  return roles
}

/** one cell changed: the role's stored overrides (from the server) + this change are saved, then every role is
    re-read, so the matrix always shows what the server enforces (e.g. a view-tier role never gets Edit). */
export async function setPermRemote(r, m, p) {
  if (!SERVER[r]) return { err: 'Permissions are still loading. Try again in a moment.' }
  const overrides = { ...SERVER[r] }
  if (p === permDefault(r, m)) delete overrides[m]
  else overrides[m] = p
  const k = `${r}|${m}`
  const had = Object.prototype.hasOwnProperty.call(PERM_OVR, k)
  const prev = PERM_OVR[k]
  if (p === permDefault(r, m)) delete PERM_OVR[k]
  else PERM_OVR[k] = p
  bump()
  try {
    await adminApi.saveRole(r, { permissions: overrides })
  } catch (e) {
    if (had) PERM_OVR[k] = prev
    else delete PERM_OVR[k]
    bump()
    return errOf(e)
  }
  await loadRolePerms().catch(() => {})
  // the server caps some roles (a view-only role never edits): say so instead of a success that didn't stick
  if (SERVER[r] && permOf(r, m) !== p) return { err: `${roleName(r)} can only have ${PLAB_OF[permOf(r, m)] || permOf(r, m)} on this module.` }
  return { msg: 'Permission updated' }
}

/* ---------- invite: the account behind an e-mail ---------- */
/** the existing Delivez account with exactly this e-mail (name for the invite form), or null */
export async function findAccount(email) {
  const e = String(email || '').trim().toLowerCase()
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return null
  const list = await adminApi.candidates(e).catch(() => [])
  return (list ?? []).find((u) => String(u.email || '').toLowerCase() === e) ?? null
}

/* ---------- organisation: legal entities (setting "org.legal_entities") ---------- */
const ENT_KEY = 'org.legal_entities'
const isEntList = (v) => Array.isArray(v) && v.every((r) => Array.isArray(r) && r.length === 4 && r.every((x) => typeof x === 'string'))

/** the saved list; until the first one is added the built-in list is shown */
export async function loadEntities() {
  try {
    const d = await adminApi.setting(ENT_KEY)
    return isEntList(d?.value) ? d.value : ENT.map((r) => [...r])
  } catch (e) {
    if (e?.status === 404) return ENT.map((r) => [...r])
    throw e
  }
}

/** same checks and stored form as the demo (GSTIN kept masked); returns { msg } / { err } and the saved list */
export async function entNewRemote(v) {
  v = v.map((x) => x.trim())
  if (!v[0]) return { err: 'Name is required' }
  if (!isGstin(v[1])) return { err: 'GSTIN must be 15 letters and digits' }
  v[1] = `${v[1].toUpperCase().slice(0, 5)}••••${v[1].slice(-3).toUpperCase()}`
  try {
    // append to the list as the server has it now, so an entity another admin just added isn't overwritten;
    // if that list can't be read, nothing is saved (never the built-in list over the saved one)
    const now = await loadEntities()
    if (now.some((r) => r[0].toLowerCase() === v[0].toLowerCase())) return { err: 'This legal entity is already listed', list: now }
    const list = [...now, v]
    const d = await adminApi.saveSetting(ENT_KEY, list)
    return { msg: '', list: isEntList(d?.value) ? d.value : list }
  } catch (e) {
    return errOf(e)
  }
}

/** removes one legal entity (row index) from the saved list */
export async function entRemoveRemote(row) {
  try {
    const now = await loadEntities()
    // only the first matching row goes (like the demo), even if the same entity was listed twice
    const i = now.findIndex((r) => r.join('|') === row.join('|'))
    if (i < 0) return { err: 'This entity was already removed. The list has been refreshed.', list: now }
    const list = now.filter((_, j) => j !== i)
    const d = await adminApi.saveSetting(ENT_KEY, list)
    return { msg: 'Legal entity removed', list: isEntList(d?.value) ? d.value : list }
  } catch (e) {
    return errOf(e)
  }
}

/** drops the saved list: the built-in legal entities are shown again */
export async function entResetRemote() {
  try {
    await adminApi.removeSetting(ENT_KEY)
  } catch (e) {
    if (e?.status !== 404) return errOf(e)
  }
  return { msg: 'Legal entities restored to the defaults', list: ENT.map((r) => [...r]) }
}

/* ---------- one user ---------- */
/** the full access record of one user (User management › name) */
export async function loadUserDetail(userId) {
  const r = await adminApi.user(userId)
  return {
    ...userRow(r),
    mobile: r.user?.mobileMasked || '—',
    employeeId: r.user?.employeeId || '—',
    accountActive: r.user?.accountActive !== false,
    note: r.note || '',
    since: r.createdAt ? new Date(r.createdAt).getTime() : null,
    updated: r.updatedAt ? new Date(r.updatedAt).getTime() : null,
  }
}

/* ---------- custom roles ---------- */
export const TIER_LABEL = { admin: 'Administrator', city: 'City', stn: 'Station', view: 'View only' }

/** every role the server knows (13 built-in + custom); custom ones are registered for names and tiers */
export async function loadRoles() {
  const roles = await adminApi.roles()
  roles.forEach((r) => !r.isSystem && registerRole(r))
  return roles
}

// "Hub Lead – South" → hub_lead_south (the server key: 3–60 lower-case letters, digits or _)
const keyOf = (name) => {
  let k = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 50)
  if (!/^[a-z]/.test(k)) k = `role_${k}`.replace(/_+$/, '')
  if (k.length < 3) k = `${k}_role`
  return k
}

/** a new role; its levels start as a copy of an existing role's */
export async function createRole(v, roles) {
  const name = v.name.trim()
  if (name.length < 2) return { err: 'Name is required' }
  if (!TIER_LABEL[v.tier]) return { err: 'Choose a data access level' }
  if (roles.some((r) => r.name.trim().toLowerCase() === name.toLowerCase())) return { err: 'A role with this name already exists' }
  // names that give the same key (other scripts, punctuation) get _2, _3 …
  const base = keyOf(name).slice(0, 55)
  let key = base
  for (let n = 2; roles.some((r) => r.key === key); n++) key = `${base}_${n}`
  const from = roles.find((r) => r.key === v.from)
  try {
    const role = await adminApi.createRole({ key, name, description: v.description.trim(), tier: v.tier, permissions: { ...from?.permissions } })
    registerRole(role)
    return { msg: 'Role created', role }
  } catch (e) {
    return errOf(e)
  }
}

export const loadRole = (key) => adminApi.role(key)

/** saves every module level of a custom role; the server answers with what it enforces (a view-only role never edits) */
export async function saveRoleLevels(key, levels) {
  try {
    const role = await adminApi.saveRole(key, { permissions: levels })
    const capped = Object.keys(levels).some((m) => role.permissions?.[m] !== levels[m])
    return { msg: capped ? 'Role saved. View-only roles keep View where Edit was chosen.' : 'Role saved', role }
  } catch (e) {
    return errOf(e)
  }
}

export async function deleteRole(key) {
  try {
    await adminApi.deleteRole(key)
    return { msg: 'Role deleted' }
  } catch (e) {
    return errOf(e)
  }
}

/* ---------- rules the server reads (Rules: attempts before RTO, auto RTO, delivery SLA hours) ---------- */
// "ndr.rules" { maxAttempts, autoRto } and "sla.delivery" { hours } are read by the DMS backend (failed deliveries, NDR, SLA);
// the other rules on the screen are "ops.rules" (opsRules.js), shared by every device.
const NDR_KEY = 'ndr.rules'
const SLA_KEY = 'sla.delivery'
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v)
const SLA_DEF = { ...SLA_H } // the built-in hours (the server's defaults), before any change on this device
const ndrOf = (v) => {
  const n = isObj(v) ? v : {}
  return { maxAtt: Number.isInteger(n.maxAttempts) && n.maxAttempts >= 1 && n.maxAttempts <= 10 ? n.maxAttempts : 3, autoRto: n.autoRto === undefined ? true : !!n.autoRto }
}
// the same defaults and checks as the server's slaRule
const hoursOf = (v) => {
  const h = isObj(v) && isObj(v.hours) ? v.hours : {}
  return Object.fromEntries(Object.keys(SLA_DEF).map((k) => [k, Number.isInteger(h[k]) && h[k] >= 1 && h[k] <= 720 ? h[k] : SLA_DEF[k]]))
}

/** { maxAtt, autoRto, hours } as the server applies them */
export async function loadRules() {
  const list = await adminApi.settings()
  const by = Object.fromEntries((Array.isArray(list) ? list : []).map((r) => [r.key, r.value]))
  // the SLA the server applies; without control-tower access the saved setting gives the same result
  const rule = await towerApi.slaRule().catch(() => null)
  return {
    ...ndrOf(by[NDR_KEY]),
    hours: isObj(rule?.hours) ? { ...hoursOf(by[SLA_KEY]), ...rule.hours } : hoursOf(by[SLA_KEY]),
    ops: applyOps(opsOf(by[OPS_KEY])),
  }
}

/** saves attempts before RTO (k = 'maxAtt') or auto RTO (k = 'autoRto'); returns { msg } / { err } and the saved rules */
export async function saveNdrRule(k, v) {
  let patch
  if (k === 'maxAtt') {
    const n = Number(v)
    if (!Number.isInteger(n) || n < 1 || n > 5) return { err: 'Attempts before RTO must be a whole number from 1 to 5' }
    patch = { maxAttempts: n }
  } else patch = { autoRto: !!v }
  try {
    // only the changed field: the server merges it with what is saved now (another admin's change stays)
    const d = await adminApi.saveSetting(NDR_KEY, patch)
    return { msg: 'Rule saved', rule: ndrOf(d?.value) }
  } catch (e) {
    return errOf(e)
  }
}

/** saves one service's delivery SLA (whole hours, 1–720); the other services keep what the server has now */
export async function saveSlaHours(svc, v) {
  const n = Number(v)
  if (!(svc in SLA_DEF)) return { err: 'Unknown service' }
  if (!Number.isInteger(n) || n < 1 || n > 720) return { err: 'SLA must be a whole number of hours from 1 to 720' }
  try {
    // only this service: the server adds it to the hours in force now, as a new version
    const d = await adminApi.saveSetting(SLA_KEY, { hours: { [svc]: n } })
    return { msg: 'SLA saved', hours: hoursOf(d?.value) }
  } catch (e) {
    return errOf(e)
  }
}
