// Administration: roles and permissions, business rules, configuration, organisation, users, approval
// policies, custom fields, workflow, SLA timing, branding, notifications, feature flags, retention,
// system health, backups, localisation and the shared platform conventions.
// Every setting writes to the store the rest of DMS reads, and every change is audited with before/after.
import { ALL_MODULES, getModule } from '@/config/modules.js'
import { ADMIN_LOCK, PERM_OVR, PRIMARY, permDefault, permOf } from '@/config/permissions.js'
import { ROLES } from '@/config/roles.js'
import { CITIES, REGIONS, STATIONS } from '@/config/scope.js'
import { CFG, FLAGS, THEME, THEMES, USERS, USTAT, applyTheme, ustOf } from '@/data/admin.js'
import { CH_TO_BIZ, HOUR, NETWORK, SLA_H, ST } from '@/data/network.js'
import { AUDIT, OFFLINE, audit } from '@/data/security.js'
import { SYS, stOf, sysM } from '@/data/integrations.js'
import { UI_STATE, bump } from '@/data/store.js'
import { BUS6 } from '@/data/hub.js'
import { LOC, fD, inr } from '@/utils/format.js'
import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { MCQ, MCT, SEC_RULE, hiVal, mcOn, mcPendingFor, mcRaise, mcToggle } from '@/pages/InsightsGovernance/SecurityRisk/services/security.js'
import { MD_AP, rowsOf, setAp } from '@/pages/System/MasterData/services/masterData.js'
import { dlq } from '@/pages/System/Integrations/services/integrations.js'

const now = () => Date.now()
const DAY = 864e5
const SA = ROLES.SUPER_ADMIN
const notSa = (role) => (role !== SA ? { err: 'Only a super administrator can change this' } : null)
const done = (by, a, tg, b, af, msg) => {
  audit(by, a, tg, 'Administration', 'Done', b == null ? undefined : String(b), af == null ? undefined : String(af))
  bump()
  return { msg }
}
export const day0 = () => new Date().setHours(0, 0, 0, 0)
export const ADM_UI = { wfb: 'exp', pao: '', psd: '' }

/* ---------- roles ---------- */
export const ROLE_INFO = {
  [ROLES.SUPER_ADMIN]: ['Super administrator', 'Entire Delivez network'],
  [ROLES.NATIONAL_OPS_HEAD]: ['National operations head', 'All cities and businesses'],
  [ROLES.CITY_OPS_MANAGER]: ['City operations manager', 'Assigned city'],
  [ROLES.BUSINESS_OPS_MANAGER]: ['Business operations manager', 'Assigned business'],
  [ROLES.HUB_MANAGER]: ['Hub manager', 'Assigned hubs'],
  [ROLES.DISPATCHER]: ['Dispatcher', 'Delivery planning and allocation'],
  [ROLES.FLEET_MANAGER]: ['Fleet manager', 'Vehicles and trips'],
  [ROLES.CREW_SUPERVISOR]: ['Crew supervisor', 'Crew, shifts and performance'],
  [ROLES.WAREHOUSE_OPERATOR]: ['Warehouse operator', 'Shipment handovers'],
  [ROLES.NDR_EXECUTIVE]: ['NDR executive', 'Exceptions and reattempts'],
  [ROLES.FINANCE_EXECUTIVE]: ['Finance executive', 'COD and reconciliation'],
  [ROLES.CUSTOMER_SUPPORT]: ['Customer support', 'Tracking and customer communication'],
  [ROLES.AUDITOR]: ['Auditor', 'Read-only records and audit history'],
}
export const roleName = (r) => ROLE_INFO[r]?.[0] ?? r
export const ROLE_KEYS = Object.keys(ROLE_INFO)
export const modName = (id) => getModule(id)?.name ?? id
/** Modules the role can edit right now (defaults plus overrides). */
export const editMods = (r) => ALL_MODULES.filter((m) => permOf(r, m.id) === 'edit').map((m) => m.id)
export const primaryOf = (r) => (PRIMARY[r] === '*' ? '*' : PRIMARY[r] ?? [])
export const usersIn = (r) => USERS.filter((u) => u.role === r && ustOf(u.email) !== 'Deactivated').length

/* ---------- permissions ---------- */
export const overrides = () => Object.entries(PERM_OVR).map(([k, p]) => { const [r, m] = k.split('|'); return { r, m, p, d: permDefault(r, m) } })
export function setPerm(r, m, p, by, role) {
  const e = notSa(role)
  if (e) return e
  if (!['edit', 'view', 'none'].includes(p)) return { err: 'Choose Edit, View or None' }
  if (ADMIN_LOCK(r, m)) return { err: 'A super administrator always keeps Administration, so access cannot be lost' }
  const b = permOf(r, m)
  if (b === p) return { err: 'Nothing changed' }
  if (p === permDefault(r, m)) delete PERM_OVR[`${r}|${m}`]
  else PERM_OVR[`${r}|${m}`] = p
  return done(by, 'Permission changed', `${roleName(r)} · ${modName(m)}`, b, p, `${roleName(r)} on ${modName(m)}: ${p}`)
}
export function resetPerms(by, role) {
  const e = notSa(role)
  if (e) return e
  const n = Object.keys(PERM_OVR).length
  if (!n) return { err: 'No changes from the role defaults' }
  Object.keys(PERM_OVR).forEach((k) => delete PERM_OVR[k])
  return done(by, 'Permissions reset to role defaults', `${n} overrides`, `${n} overrides`, 'Defaults', `${n} overrides removed`)
}

/* ---------- business rules ---------- */
// Values live where they are used: dispatch RULE (dispatch, exceptions, POD) and SEC_RULE (security checks).
RULE.respHrs ??= 24
RULE.photoCod ??= 5000
RULE.sigVal ??= 10000
// [key, store, label, min, max, step, used by]
export const RULES = [
  ['Exceptions', [['maxAtt', RULE, 'Attempts before return to origin', 1, 5, 1, 'Exceptions & NDR, AI NDR resolution'], ['respHrs', RULE, 'Customer reply window (hours)', 1, 72, 1, 'Exceptions › Customer responses']]],
  ['Dispatch', [['maxDrops', RULE, 'Max drops per rider per day', 1, 60, 1, 'Last-mile dispatch, AI dispatch, Reports'], ['codCap', RULE, 'COD cash cap per rider (₹)', 0, 500000, 5000, 'Dispatch allocation, AI dispatch']]],
  ['Proof of delivery', [['photoCod', RULE, 'Photo needed for COD from (₹)', 0, 200000, 500, 'POD › Photographs'], ['sigVal', RULE, 'Signature needed from value (₹)', 0, 500000, 1000, 'POD › Signatures'], ['gpsTol', SEC_RULE, 'POD GPS tolerance (km)', 0.1, 5, 0.1, 'Security › POD integrity, Fake delivery detection']]],
  ['Security', [['hiVal', SEC_RULE, 'High-value shipment from (₹)', 1000, 1000000, 1000, 'Security › Shipment security, Sensitive cargo']]],
]
export const ruleOf = (k) => RULES.flatMap((g) => g[1]).find((r) => r[0] === k)
export function setRule(k, v, by) {
  const r = ruleOf(k)
  if (!r) return { err: 'Unknown rule' }
  const [, S, l, min, max] = r
  const n = +v
  if (String(v).trim() === '' || !Number.isFinite(n) || n < min || n > max) return { err: `${l} must be between ${min} and ${max}` }
  if (S[k] === n) return { err: 'Nothing changed' }
  const b = S[k]
  S[k] = n
  return done(by, 'Rule changed', l, b, n, `${l}: ${n}`)
}
export function setAutoRto(on, by) {
  const b = RULE.autoRto ? 'On' : 'Off'
  RULE.autoRto = on ? 1 : 0
  return done(by, 'Rule changed', 'Move to RTO after the last attempt', b, on ? 'On' : 'Off', `Automatic RTO ${on ? 'on' : 'off'}`)
}

/* ---------- configurations ---------- */
export const CFG_F = [
  ['company', 'Legal name', (v) => (v.trim().length < 3 ? 'Enter the legal name' : '')],
  ['support', 'Support phone', (v) => (/^\+?[0-9][0-9 -]{7,15}$/.test(v.trim()) ? '' : 'Enter a phone number, e.g. +91 80 4000 1000')],
  ['awb', 'AWB prefix', (v) => (/^[A-Z]{2,4}$/.test(v.trim()) ? '' : 'Use 2 to 4 capital letters')],
  ['defSvc', 'Default service for bulk upload', (v) => (SLA_H[v] ? '' : 'Choose a service from the SLA master')],
]
export const nextAwb = () => { const n = UI_STATE.seq.awb + 1; return `${CFG.awb}${n}${n % 7}` }
export function setCfg(k, v, by) {
  const f = CFG_F.find((x) => x[0] === k)
  if (!f) return { err: 'Unknown setting' }
  const val = k === 'awb' ? String(v).trim().toUpperCase() : String(v).trim()
  const e = f[2](val)
  if (e) return { err: e }
  if (CFG[k] === val) return { err: 'Nothing changed' }
  const b = CFG[k]
  CFG[k] = val
  return done(by, 'Configuration changed', f[1], b, val, `${f[1]} saved`)
}

/* ---------- API reference ---------- */
export const API = [
  ['POST', '/v1/orders', 'WMS / OMS pushes a packed order; returns AWB, sort code and label (PDF or ZPL)'],
  ['POST', '/v1/orders/{id}/cancel', 'Cancel before manifest; after manifest raises RTO'],
  ['POST', '/v1/transfers', 'WMS raises a warehouse-to-warehouse stock transfer'],
  ['POST', '/v1/transfers/{id}/grn', 'Receiving FC posts GRN quantities'],
  ['POST', '/v1/returns', 'OMS raises return, exchange or replacement; exchange creates a new forward leg'],
  ['GET', '/v1/shipments/{awb}', 'Tracking with full event timeline'],
  ['GET', '/v1/labels/{awb}?format=zpl|pdf', 'Re-print shipping label'],
  ['POST', '/v1/ndr/{awb}/action', 'Customer or OMS decision: reattempt, pickup, address, rto'],
  ['WEBHOOK', 'shipment.status_changed', 'Pushed to OMS on every status change'],
  ['WEBHOOK', 'cod.remitted', 'Pushed to finance when run-sheet cash is deposited'],
]
const mask = (p) => (p ? `${p.slice(0, 4)}••••••${p.slice(-2)}` : '')
/** Request and callback bodies built from a live shipment (phone masked). */
export function samplePayloads(orders) {
  const o = orders.find((x) => x.ch === 'E-commerce' && x.awb) || orders[0]
  if (!o) return null
  const last = o.ev[o.ev.length - 1]
  return {
    o,
    req: { source: o.src, order_id: o.id, channel: o.ch, client_ref: o.ref, origin_fc: o.fc, service: o.opt, payment: { mode: o.pay, cod_amount: o.cod }, flags: { open_box: o.ob, doorstep_qc: o.qc, otp_required: true }, consignee: { name: o.cust, phone: mask(o.phone), address: o.addr, city: CITIES[o.city] ?? o.city, pincode: o.pin }, packages: { count: o.pcs, weight_kg: o.wt, dims_cm: o.dims }, invoice: { number: o.inv, value: o.val }, items: o.items.map((i) => ({ sku: i.sku, name: i.n, qty: i.q, unit_price: i.p, serial: i.sr || null })) },
    cb: { event: 'shipment.status_changed', awb: o.awb, order_id: o.id, status: o.st, status_label: ST[o.st]?.[0], location: last.loc, timestamp: new Date(last.t).toISOString(), attempt: o.att },
  }
}

/* ---------- organisation ---------- */
// GSTIN: 2-digit state, 10-character PAN, entity number, 'Z', check character.
export const GSTIN_RE = /^[0-3][0-9][A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/
export const ENT = [
  { n: 'Delivez Logistics Private Limited', g: '29AAACD1234A1Z5', o: 'Bengaluru', b: ['biz', 'exp'] },
  { n: 'Delivez Mobility Private Limited', g: '29AAACM5678B1Z2', o: 'Bengaluru', b: ['go', 'move'] },
  { n: 'Delivez Quick Commerce Private Limited', g: '29AAACQ9012C1Z8', o: 'Bengaluru', b: ['now', 'one'] },
]
export const gMask = (g) => `${g.slice(0, 5)}••••${g.slice(-3)}`
// Business master codes are upper case (EXP); DMS records use lower case (exp).
export const bizUnits = () => rowsOf('biz').map((r) => ({ k: r[0].toLowerCase(), n: r[1] }))
export const bizName = (k) => bizUnits().find((b) => b.k === k)?.n ?? BUS6.find((b) => b[0] === k)?.[1] ?? k
export function entNew(f, by) {
  const n = f.n?.trim()
  const g = f.g?.trim().toUpperCase().replace(/\s/g, '')
  if (!n) return { err: 'Name is required' }
  if (!GSTIN_RE.test(g)) return { err: 'GSTIN must be 15 characters: state code, PAN, entity number, Z and check character' }
  if (ENT.some((e) => e.g === g)) return { err: 'That GSTIN is already registered' }
  if (ENT.some((e) => e.n.toLowerCase() === n.toLowerCase())) return { err: 'An entity with that name exists' }
  if (!f.o?.trim()) return { err: 'Registered office is required' }
  if (!f.b?.length) return { err: 'Choose at least one business unit' }
  ENT.push({ n, g, o: f.o.trim(), b: f.b })
  return done(by, 'Legal entity added', n, '', gMask(g), `${n} added`)
}
export const regions = () => Object.values(REGIONS).map((r) => ({ n: r.name, c: r.cities.map((c) => ({ k: c, n: CITIES[c], s: Object.values(STATIONS).filter((s) => s.city === c).length })) }))

/* ---------- users ---------- */
export const ST_TONE = { Active: 'g', Invited: 'y', Suspended: 'r', Deactivated: 'n' }
const saLeft = (except) => USERS.filter((u) => u.role === SA && u !== except && !['Suspended', 'Deactivated'].includes(ustOf(u.email))).length
export function invite(f, by, role) {
  const e = notSa(role)
  if (e) return e
  const name = f.name?.trim()
  const email = f.email?.trim().toLowerCase()
  if (!name) return { err: 'Name is required' }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || '')) return { err: 'Enter a valid email address' }
  if (USERS.some((u) => u.email.toLowerCase() === email)) return { err: 'That email already has an account' }
  if (!ROLE_INFO[f.role]) return { err: 'Choose a role' }
  const id = `U${String(USERS.length + 1).padStart(3, '0')}`
  USERS.push({ id, name, email, role: f.role, roleLabel: roleName(f.role), scope: f.scope?.trim() || ROLE_INFO[f.role][1] })
  USTAT[email] = 'Invited'
  return done(by, 'User invited', email, '', roleName(f.role), `Invitation sent to ${email}`)
}
/** Allowed status moves: Deactivated is final and keeps the audit history. */
export const NEXT_ST = { Active: ['Suspended', 'Deactivated'], Invited: ['Deactivated'], Suspended: ['Active', 'Deactivated'], Deactivated: [] }
export function setUst(u, st, by, me, role) {
  const e = notSa(role)
  if (e) return e
  if (u.email.toLowerCase() === me?.toLowerCase()) return { err: 'You cannot change your own account status' }
  const b = ustOf(u.email)
  if (!NEXT_ST[b].includes(st)) return { err: `${b} users cannot be ${st.toLowerCase()}` }
  if (u.role === SA && st !== 'Active' && !saLeft(u)) return { err: 'At least one active super administrator must remain' }
  if (st === 'Active') delete USTAT[u.email.toLowerCase()]
  else USTAT[u.email.toLowerCase()] = st
  return done(by, `User ${st.toLowerCase()}`, u.email, b, st, `${u.name}: ${st}`)
}
/** Role changes go through Security › Maker-checker ('User role change'). */
export const rolePending = (u) => mcPendingFor({ t: 'role', r: u.email })
export function roleChange(u, to, by, me, role) {
  const e = notSa(role)
  if (e) return e
  if (u.email.toLowerCase() === me?.toLowerCase()) return { err: 'You cannot change your own role' }
  if (!ROLE_INFO[to]) return { err: 'Choose a role' }
  if (u.role === to) return { err: 'Nothing changed' }
  if (ustOf(u.email) === 'Deactivated') return { err: 'Deactivated users cannot be changed' }
  const from = u.role
  const fn = (ck) => {
    if (u.role !== from) return `${u.name}'s role changed since the request`
    if (from === SA && !saLeft(u)) return 'At least one active super administrator must remain'
    u.role = to
    u.roleLabel = roleName(to)
    audit(ck, 'User role changed', u.email, 'User management', 'Done', roleName(from), roleName(to))
    return null
  }
  return mcRaise({ ty: 'User role change', d: `${u.name}: ${roleName(from)} → ${roleName(to)}`, act: { t: 'role', r: u.email, fn }, by })
}

/* ---------- approval policies ---------- */
// [change, module that enforces it, on?, toggle]
export const POLICIES = () => [
  ['Master data changes', 'Master data', !!MD_AP.on, (on, by, role) => setAp(on, by, role)],
  ...MCT.map((t) => [t, 'Security › Maker-checker', mcOn(t), (on, by, role) => mcToggle(t, on, by, role)]),
]
export const pendingChecks = () => MCQ.filter((q) => q.st === 'Pending').length
export const HIER = [
  ['COD write-off up to ₹2,000', 'Hub manager'],
  ['COD write-off ₹2,001–₹25,000', 'Hub manager → City operations manager'],
  ['COD write-off above ₹25,000', 'Hub manager → City operations manager → Finance head'],
  ['Shipment interception after dispatch', 'Dispatcher → City operations manager'],
  ['Vehicle off-road over 48 h', 'Fleet manager → National operations head'],
]

/* ---------- custom fields ---------- */
export const CF_TYPES = ['Text', 'Number', 'Date', 'Yes or no', 'List']
// { n, t, req, min, max, pat ('#' = digit), opts, s: business codes }
export const CF = [
  { n: 'Floor number', t: 'Number', req: 0, min: 0, max: 80, s: ['exp', 'one'] },
  { n: 'Gate pass number', t: 'Text', req: 1, s: ['biz'] },
  { n: 'Temperature log ID', t: 'Text', req: 1, pat: 'TL-#####', s: ['spc'] },
]
export const cfRule = (f) => [f.req ? 'Required' : 'Optional', f.t === 'Number' && `${f.min ?? '−∞'}–${f.max ?? '∞'}`, f.pat && `Pattern ${f.pat}`, f.t === 'List' && f.opts?.join(' / ')].filter(Boolean).join(' · ')
const patRe = (p) => new RegExp(`^${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/#/g, '\\d')}$`)
/** Validate a value the way shipment capture will. '' = valid. */
export function cfCheck(f, v) {
  const s = String(v ?? '').trim()
  if (!s) return f.req ? `${f.n} is required` : ''
  if (f.t === 'Number') {
    const n = +s
    if (!Number.isFinite(n)) return `${f.n} must be a number`
    if (f.min != null && n < f.min) return `${f.n} must be at least ${f.min}`
    if (f.max != null && n > f.max) return `${f.n} must be at most ${f.max}`
  }
  if (f.t === 'Date' && Number.isNaN(Date.parse(s))) return `${f.n} must be a date`
  if (f.t === 'Yes or no' && !['yes', 'no'].includes(s.toLowerCase())) return `${f.n} must be yes or no`
  if (f.t === 'List' && !f.opts?.includes(s)) return `${f.n} must be one of ${f.opts?.join(', ')}`
  if (f.pat && !patRe(f.pat).test(s)) return `${f.n} must look like ${f.pat}`
  return ''
}
export function cfNew(f, by) {
  const n = f.n?.trim()
  if (!n) return { err: 'Field name is required' }
  if (CF.some((x) => x.n.toLowerCase() === n.toLowerCase())) return { err: 'A field with that name exists' }
  if (!CF_TYPES.includes(f.t)) return { err: 'Choose a type' }
  if (!f.s?.length) return { err: 'Choose at least one business' }
  const x = { n, t: f.t, req: f.req ? 1 : 0, s: f.s }
  if (f.t === 'Number') {
    const mn = f.min === '' || f.min == null ? null : +f.min
    const mx = f.max === '' || f.max == null ? null : +f.max
    if ((mn != null && !Number.isFinite(mn)) || (mx != null && !Number.isFinite(mx))) return { err: 'Minimum and maximum must be numbers' }
    if (mn != null && mx != null && mn > mx) return { err: 'Minimum cannot be more than maximum' }
    Object.assign(x, { min: mn, max: mx })
  }
  if (f.t === 'Text' && f.pat?.trim()) x.pat = f.pat.trim()
  if (f.t === 'List') {
    const o = [...new Set((f.opts || '').split(',').map((s) => s.trim()).filter(Boolean))]
    if (o.length < 2) return { err: 'A list needs at least two options, separated by commas' }
    x.opts = o
  }
  CF.push(x)
  return done(by, 'Custom field added', n, '', cfRule(x), `${n} added`)
}

/* ---------- workflow configuration ---------- */
export const WF_BIZ = [['exp', 'Delivez Express'], ['one', 'Delivez One'], ['biz', 'Delivez Biz']]
export const WST = ['NEW', 'RTD', 'MAN', 'LH', 'INB', 'DS', 'OFD', 'HOLD', 'NDR', 'DEL', 'RTO', 'CXL']
const FWD = ['NEW', 'RTD', 'MAN', 'LH', 'INB', 'DS', 'OFD']
const BASE = new Set([
  ...FWD.slice(1).map((b, i) => `${FWD[i]}>${b}`),
  'DS>HOLD', 'HOLD>DEL', 'HOLD>RTO', 'OFD>DEL', 'OFD>NDR', 'NDR>OFD', 'NDR>HOLD', 'NDR>RTO', 'NDR>DS', 'DEL>NDR',
  ...['NEW', 'RTD', 'MAN'].map((a) => `${a}>CXL`), ...['LH', 'INB', 'DS'].map((a) => `${a}>RTO`),
])
export const TR = { exp: {}, one: {}, biz: {} } // biz → { 'A>B': 0 | 1 } overrides
export const trDef = (a, b) => BASE.has(`${a}>${b}`)
export const trOK = (biz, a, b) => TR[biz]?.[`${a}>${b}`] ?? trDef(a, b)
export function setTr(biz, a, b, on, by, role) {
  const e = notSa(role)
  if (e) return e
  if (a === b) return { err: 'Pick two different statuses' }
  const k = `${a}>${b}`
  const bf = trOK(biz, a, b)
  if (bf === !!on) return { err: 'Nothing changed' }
  if (on === trDef(a, b)) delete TR[biz][k]
  else TR[biz][k] = on ? 1 : 0
  return done(by, 'Workflow transition changed', `${WF_BIZ.find((x) => x[0] === biz)?.[1]} · ${ST[a][0]} → ${ST[b][0]}`, bf ? 'Allowed' : 'Blocked', on ? 'Allowed' : 'Blocked', `${ST[a][0]} → ${ST[b][0]}: ${on ? 'allowed' : 'blocked'}`)
}
/** Status changes in shipment history that the configured workflow does not allow. */
export function wfBreaches(orders, biz) {
  const L = []
  orders.forEach((o) => {
    const bz = CH_TO_BIZ[o.ch]
    if (biz && bz !== biz) return
    let p = null
    o.ev.forEach((e) => {
      if (p && e.s !== p.s && WST.includes(p.s) && WST.includes(e.s) && !trOK(bz, p.s, e.s)) L.push({ o, a: p.s, b: e.s, t: e.t })
      p = e
    })
  })
  return L.sort((x, y) => y.t - x.t)
}

/* ---------- SLA configuration ---------- */
export const SLA_CFG = { cut: { exp: '12:00', biz: '16:00', one: '15:00' }, now: 45, esc1: 2, esc2: 1 }
export const CUT_L = { exp: 'Express same-day cut-off', biz: 'Biz pickup cut-off', one: 'One next-day cut-off' }
export function setSla(k, v, by) {
  const b = k in SLA_CFG.cut ? SLA_CFG.cut[k] : SLA_CFG[k]
  if (k in SLA_CFG.cut) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) return { err: 'Use a 24-hour time, e.g. 12:00' }
    if (b === v) return { err: 'Nothing changed' }
    SLA_CFG.cut[k] = v
    return done(by, 'SLA setting changed', CUT_L[k], b, v, `${CUT_L[k]}: ${v}`)
  }
  const n = +v
  if (String(v).trim() === '' || !Number.isFinite(n)) return { err: 'Enter a number' }
  if (k === 'now' && (n < 10 || n > 240)) return { err: 'Delivez Now promise must be 10–240 minutes' }
  if (k === 'esc1' && (n <= SLA_CFG.esc2 || n > 24)) return { err: `First escalation must be more than the second (${SLA_CFG.esc2} h) and at most 24 h` }
  if (k === 'esc2' && (n < 0 || n >= SLA_CFG.esc1)) return { err: `Second escalation must be less than the first (${SLA_CFG.esc1} h)` }
  if (b === n) return { err: 'Nothing changed' }
  SLA_CFG[k] = n
  return done(by, 'SLA setting changed', k, b, n, 'SLA setting saved')
}
const OPEN = new Set(['NEW', 'RTD', 'MAN', 'LH', 'INB', 'DS', 'OFD', 'HOLD', 'NDR'])
/** Open shipments by escalation stage, using each shipment's promise time. */
export function escStages(orders) {
  const t = now()
  const L = orders.filter((o) => OPEN.has(o.st))
  const left = (o) => (o.sla - t) / HOUR
  return {
    breached: L.filter((o) => left(o) <= 0),
    esc2: L.filter((o) => left(o) > 0 && left(o) <= SLA_CFG.esc2),
    esc1: L.filter((o) => left(o) > SLA_CFG.esc2 && left(o) <= SLA_CFG.esc1),
  }
}
/** Is an order placed at time t before its business cut-off? */
export const beforeCut = (biz, t = now()) => {
  const c = SLA_CFG.cut[biz]
  if (!c) return true
  const d = new Date(t)
  return d.getHours() * 60 + d.getMinutes() < +c.slice(0, 2) * 60 + +c.slice(3)
}

/* ---------- branding ---------- */
export const TPL = [['Shipping label', 'Label v4'], ['POD receipt', 'POD receipt v2'], ['Customer SMS set', 'SMS set v3']]
export function setTheme(th, by, role) {
  const e = notSa(role)
  if (e) return e
  if (!THEMES.includes(th)) return { err: 'Only approved themes can be used' }
  if (THEME.th === th) return { err: 'Nothing changed' }
  const b = THEME.th
  THEME.th = th
  applyTheme()
  return done(by, 'Theme changed', 'Branding', b, th, `Theme: ${th}`)
}

/* ---------- notification settings ---------- */
export const NCH = ['App', 'SMS', 'Email']
export const NT = { Operational: ['App'], SLA: ['App', 'SMS'], Hub: ['App'], Workforce: ['App'], Fleet: ['App', 'Email'], Quality: ['App', 'SMS'], Finance: ['App', 'Email'], Integration: ['App', 'Email'], Security: ['App', 'SMS', 'Email'], Approval: ['App', 'Email'] }
export const URGENT = ['SLA', 'Security', 'Quality', 'Integration']
export const escAfter = (c) => (URGENT.includes(c) ? 15 : 60)
export function setNt(c, ch, on, by) {
  if (ch === 'App') return { err: 'In-app notifications cannot be switched off' }
  const L = NT[c]
  if (!L) return { err: 'Unknown category' }
  if (L.includes(ch) === !!on) return { err: 'Nothing changed' }
  const b = L.join(', ')
  if (on) L.push(ch)
  else L.splice(L.indexOf(ch), 1)
  return done(by, 'Notification channels changed', c, b, L.join(', '), `${c}: ${L.join(', ')}`)
}
/** Categories that rely on SMS while the SMS gateway is not connected. */
export const smsAtRisk = () => (stOf('sms') === 'Connected' ? [] : Object.keys(NT).filter((c) => NT[c].includes('SMS')))

/* ---------- feature flags ---------- */
export function setFlag(f, s, by, role) {
  const e = notSa(role)
  if (e) return e
  if (!['Off', 'Pilot', 'On'].includes(s)) return { err: 'Choose Off, Pilot or On' }
  if (f.s === s) return { err: 'Nothing changed' }
  if (s === 'Pilot' && !f.h.length) return { err: 'Choose at least one pilot station first' }
  const b = f.s
  f.s = s
  return done(by, 'Feature flag changed', f.n, b, s, `${f.n}: ${s}`)
}
export function setPilot(f, stn, on, by, role) {
  const e = notSa(role)
  if (e) return e
  if (!STATIONS[stn]) return { err: 'Unknown station' }
  if (f.h.includes(stn) === !!on) return { err: 'Nothing changed' }
  if (!on && f.s === 'Pilot' && f.h.length === 1) return { err: 'A pilot needs at least one station. Switch the flag off instead.' }
  const b = f.h.join(', ') || '—'
  if (on) f.h.push(stn)
  else f.h.splice(f.h.indexOf(stn), 1)
  return done(by, 'Pilot stations changed', f.n, b, f.h.join(', ') || '—', `${f.n}: ${on ? 'added' : 'removed'} ${STATIONS[stn].name}`)
}
export const liveAt = (f) => (f.s === 'Off' ? [] : f.s === 'On' ? Object.keys(STATIONS) : f.h)
export { FLAGS }

/* ---------- data retention ---------- */
// [record, value, unit, legal minimum, then]
export const RET = [
  ['Shipments and POD', 8, 'years', 8, 'Archive after 2 years'],
  ['GPS location history', 180, 'days', 90, 'Delete'],
  ['Call recordings', 90, 'days', 30, 'Delete'],
  ['Audit trail', 10, 'years', 8, 'Archive after 1 year'],
  ['Crew documents', 8, 'years after exit', 8, 'Archive on exit'],
  ['Integration payloads', 30, 'days', 7, 'Delete'],
]
export function setRet(r, v, by, role) {
  const e = notSa(role)
  if (e) return e
  const n = Math.round(+v)
  if (!Number.isFinite(n) || n <= 0) return { err: 'Enter a whole number' }
  if (n < r[3]) return { err: `${r[0]} must be kept at least ${r[3]} ${r[2]} (legal minimum)` }
  if (n === r[1]) return { err: 'Nothing changed' }
  const b = `${r[1]} ${r[2]}`
  r[1] = n
  return done(by, 'Retention changed', r[0], b, `${n} ${r[2]}`, `${r[0]}: ${n} ${r[2]}`)
}
/** Record counts held today, from the live stores. */
export const retCounts = (orders) => ({ 'Shipments and POD': orders.length, 'Audit trail': AUDIT.length, 'Integration payloads': dlq().length })

/* ---------- system health ---------- */
export function health() {
  const D = dlq().filter((d) => d.st === 'Failed')
  const rows = SYS.map(([k, n]) => { const m = sysM(k, D.filter((d) => d.sys === k).length); return [n, m.st === 'Connected' ? 'Healthy' : m.st === 'Degraded' ? 'Degraded' : 'Down', m.st === 'Disconnected' ? 'No connection' : `${m.up}% uptime · p95 ${m.p95} ms · ${m.err}% errors${m.q ? ` · ${m.q} queued` : ''}`, 'integrations/integration-control-centre'] })
  return [
    ['Failed transactions', D.length ? 'Attention' : 'Healthy', `${D.length} unresolved`, 'integrations/failed-transactions'],
    ['Offline mode', OFFLINE.on ? 'Attention' : 'Healthy', OFFLINE.on ? 'DMS is running offline · critical approvals locked' : 'Online', 'offline-continuity/offline-operations'],
    ['Audit trail', 'Healthy', `${AUDIT.length} entries recorded`, 'security-risk/audit-trail'],
    ...rows,
  ]
}

/* ---------- backup and recovery ---------- */
export const BKP = Array.from({ length: 8 }, (_, i) => ({
  t: day0() + 2 * HOUR - i * DAY,
  ty: i % 7 === 0 ? 'Full' : 'Incremental',
  gb: i % 7 === 0 ? 182 : +(6 + ((i * 37) % 40) / 10).toFixed(1),
  st: i === 3 ? 'Failed · retried and succeeded' : 'Succeeded',
  ver: i === 1 ? { t: day0() - DAY + 5 * HOUR, r: 'Restore test passed in 41 min', by: 'Scheduled job' } : null,
}))
export const lastVerified = () => BKP.find((b) => b.ver)
export function restoreTest(by, role) {
  const e = notSa(role)
  if (e) return e
  const b = BKP[0]
  if (b.ver && now() - b.ver.t < HOUR) return { err: 'The latest backup was verified less than an hour ago' }
  const mins = Math.round(20 + b.gb / 8) // restore time grows with backup size
  b.ver = { t: now(), r: `Restore test passed in ${mins} min`, by }
  return done(by, 'Restore test run', `Backup ${fD(b.t)}`, '', b.ver.r, b.ver.r)
}

/* ---------- localisation ---------- */
export const LOC_F = [
  ['lang', 'Language', ['English', 'Hindi (pilot)', 'Kannada (pilot)']],
  ['df', 'Date format', ['DD Mon YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD']],
  ['nf', 'Number format', ['Indian (1,00,000)', 'International (100,000)']],
]
export const LOC_FIXED = [['Currency', 'INR (₹)'], ['Time zone', 'Asia/Kolkata (UTC+05:30)']]
export function setLoc(k, v, by) {
  const f = LOC_F.find((x) => x[0] === k)
  if (!f || !f[2].includes(v)) return { err: 'Choose one of the listed values' }
  if (LOC[k] === v) return { err: 'Nothing changed' }
  const b = LOC[k]
  LOC[k] = v
  return done(by, 'Localisation changed', f[1], b, v, `${f[1]}: ${v}`)
}
export const locPreview = () => `${fD(now())} · ${inr(125000)}`

/* ---------- universal status system ---------- */
export const PST = [['Draft', 'n'], ['Awaiting fulfilment', 'n'], ['Ready for pickup', 'y'], ['Pickup assigned', 'b'], ['Picked up', 'b'], ['Hub received', 'b'], ['Sorting', 'y'], ['Manifested', 'y'], ['Dispatched', 'y'], ['In transit', 'y'], ['Out for delivery', 'y'], ['Delivered', 'g'], ['Delivery failed', 'r'], ['Exception', 'r'], ['Return initiated', 'y'], ['Returned', 'n'], ['Cancelled', 'n'], ['Closed', 'g']]
export const ST2P = { NEW: 'Awaiting fulfilment', RTD: 'Ready for pickup', MAN: 'Manifested', LH: 'In transit', INB: 'Hub received', DS: 'Sorting', OFD: 'Out for delivery', HOLD: 'Exception', NDR: 'Delivery failed', DEL: 'Delivered', RTO: 'Returned', CXL: 'Cancelled', CON: 'Closed', SPL: 'Closed' }
export const pTone = (p) => PST.find((s) => s[0] === p)?.[1] ?? 'n'
export const SMACH = [
  ['Trip', [['Planned', 'Ready for pickup'], ['Departed', 'Dispatched'], ['Arrived', 'Hub received'], ['Closed', 'Closed']]],
  ['Courier bag', [['Open', 'Draft'], ['Sealed', 'Manifested'], ['In transit', 'In transit'], ['Received', 'Hub received'], ['De-bagged', 'Closed']]],
  ['Return', [['Requested', 'Draft'], ['Authorised', 'Return initiated'], ['Picked up', 'Picked up'], ['Received at FC', 'Returned'], ['Closed', 'Closed']]],
  ['COD transaction', [['Collected', 'Picked up'], ['With crew', 'In transit'], ['Deposited', 'Delivered'], ['Reconciled', 'Closed'], ['Variance', 'Exception']]],
]

/* ---------- dynamic record actions ---------- */
// action → [module, sub-menu slug, read-only roles may use it]
export const ACT = {
  'View WMS status': ['integrations', 'wms', 1], 'Request clarification': ['integrations', 'oms-event-log', 0],
  'Plan route': ['lastmile-dispatch', 'dispatch-workspace', 0], 'Assign resources': ['lastmile-dispatch', 'pending-allocation', 0],
  Track: ['live-tracking', 'shipment-tracking', 1], Intercept: ['exceptions-ndr', 'shipment-interception', 0],
  Monitor: ['transport-management', 'trip-monitoring', 1], 'Raise exception': ['exceptions-ndr', 'exception-cases', 0], Reroute: ['routing-engine', 'dynamic-routing', 0],
  Contact: ['customer-experience', 'shipment-support', 0], Reschedule: ['customer-experience', 'rescheduling', 0],
  'View POD': ['pod-compliance', 'photographs', 1], 'Generate billing event': ['cod-finance', 'billing-events', 0], 'Raise claim': ['cod-finance', 'claims', 0],
  Investigate: ['exceptions-ndr', 'exception-cases', 0], Reattempt: ['exceptions-ndr', 'reattempts', 0], 'Initiate return': ['returns-rto', null, 0],
  'Verify receipt': ['returns-rto', null, 0], Reconcile: ['cod-finance', 'reconciliation', 0], Audit: ['security-risk', 'audit-trail', 1], View: ['delivery-management', 'all-deliveries', 1],
}
const PACT = {
  'Awaiting fulfilment': ['View WMS status', 'Request clarification'], 'Ready for pickup': ['Plan route', 'Assign resources'],
  Manifested: ['Track', 'Intercept'], 'In transit': ['Monitor', 'Raise exception', 'Reroute'], 'Hub received': ['Track', 'Intercept'], Sorting: ['Track', 'Intercept', 'Assign resources'],
  'Out for delivery': ['Track', 'Contact', 'Reschedule'], Delivered: ['View POD', 'Generate billing event', 'Raise claim'],
  'Delivery failed': ['Investigate', 'Reattempt', 'Initiate return'], Exception: ['Investigate', 'Reattempt', 'Initiate return'],
  Returned: ['Verify receipt', 'Reconcile'], Cancelled: ['View', 'Audit'], Closed: ['View', 'Audit'],
}
export const pactOf = (p) => PACT[p] ?? []
export const actPath = (a) => { const [m, s] = ACT[a] ?? ['delivery-management', null]; const mod = getModule(m); return `/${m}/${s && mod?.subs.some((x) => x.slug === s) ? s : mod?.subs[0].slug ?? ''}` }
/** Actions for a shipment with the reason each unavailable one is blocked. */
export function recActs(o, role) {
  const p = ST2P[o.st] ?? 'In transit'
  const delAt = o.st === 'DEL' ? [...o.ev].reverse().find((e) => e.s === 'DEL')?.t : 0
  return pactOf(p).map((a) => {
    const [m, , ro] = ACT[a]
    const perm = permOf(role, m)
    let why = ''
    if (perm === 'none') why = `Your role has no access to ${modName(m)}`
    else if (perm === 'view' && !ro) why = `Your role can only view ${modName(m)}`
    else if (a === 'Reschedule' && o.ch === 'B2B') why = 'Biz deliveries follow the customer’s dock schedule'
    else if (a === 'Intercept' && role === ROLES.HUB_MANAGER) why = 'Interception needs city operations approval'
    else if (a === 'Raise claim' && delAt && now() - delAt > 7 * DAY) why = 'Claims close 7 days after delivery'
    else if (a === 'Reroute' && hiVal(o)) why = 'High-value cargo cannot be rerouted without security approval'
    else if (o.blk && ['Plan route', 'Assign resources'].includes(a)) why = 'Blocked by a WMS inventory discrepancy'
    else if (a === 'Reattempt' && o.att >= RULE.maxAtt) why = `${o.att} of ${RULE.maxAtt} attempts used · return to origin is due`
    return { a, why, to: actPath(a) }
  })
}

/* ---------- operational UI states ---------- */
export const UIS = [
  ['loading', 'Loading', 'Skeletons and operation-specific progress'],
  ['empty', 'Empty', 'Explanation and permitted next action'],
  ['nores', 'No search results', 'Clear filters and revise search'],
  ['valid', 'Validation failed', 'Field-level errors and correction guidance'],
  ['server', 'Server error', 'Error reference and safe retry'],
  ['offline', 'Offline', 'Connectivity warning and supported offline tasks'],
  ['gps', 'Stale GPS', 'Last known location with timestamp'],
  ['perm', 'Permission denied', 'Explain the restricted action'],
  ['pend', 'Pending approval', 'Approval owner and status'],
  ['sync', 'Synchronisation pending', 'Source system and event status'],
  ['dup', 'Duplicate scan', 'Audible or visual warning'],
  ['conc', 'Concurrent modification', 'Refresh or resolve version conflict'],
  ['part', 'Partial success', 'Successful and failed bulk-operation records'],
]
export const liveOrders = () => NETWORK.orders
