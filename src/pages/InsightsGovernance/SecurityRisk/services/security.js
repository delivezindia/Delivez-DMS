// Security & Risk: fraud signals, POD integrity, access and audit, shipment custody, GPS integrity,
// fake deliveries, COD fraud, duplicates, devices, geofences, sensitive cargo, maker-checker,
// privacy, incidents, SOS and business continuity.
// Every check and action follows the artifact (section 44/45 "Security"): same hashes, same seeds,
// same toasts. Shared records (audit log, sign-ins, crew phones) live in data/security.js.
import { STATIONS } from '@/config/scope.js'
import { tierIn } from '@/config/permissions.js'
import { NETWORK, RIDERS } from '@/data/network.js'
import { fo, gm, gt } from '@/data/hub.js'
import { PICKUPS } from '@/data/pickups.js'
import { AUDIT, DEVS, audit, devOf, offLock } from '@/data/security.js'
import { bump } from '@/data/store.js'
import { RSK, RULE, crew, day0, setSt, stnName, ymd } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { incidents, sosList, trOf } from '@/pages/WorkforceFleet/CrewManagement/services/crew.js'
import { accidents, clmSt } from '@/pages/WorkforceFleet/FleetManagement/services/fleet.js'
import { CASES, caseSync } from '@/pages/OrderToDelivery/CourierBags/services/bags.js'
import { depPending } from '@/pages/FinanceCustomers/CodFinance/services/finance.js'
import { inr } from '@/utils/format.js'

const now = () => Date.now()
const MIN = 6e4
const HOUR = 36e5
const DAY = 864e5
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
export const stnN = (k) => STATIONS[k]?.name ?? k
export const stnLabel = (k) => (STATIONS[k] ? `${STATIONS[k].name}, ${STATIONS[k].cn}` : k)
const note = (o, txt) => o.ev.push({ t: now(), s: o.st, loc: 'Delivez DMS', note: txt })
const DEAD = ['CXL', 'SPL', 'CON']
const dK = () => ymd(now())
// Artifact lcAgo: minutes under an hour, hours under two days, then days.
export const lcAgo = (t) => {
  const h = (now() - t) / HOUR
  return h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} d`
}

// hiVal is the high-value threshold. POD GPS tolerance is the shared RULE.gpsTol (Administration › Rules, Live tracking › Geofencing).
export const SEC_RULE = { hiVal: 50000 }
export const gpsTol = () => RULE.gpsTol ?? 0.5
export const SEC_UI = { fr: '', axq: '', axu: '' }

/* ---------- fraud dashboard ---------- */
export const FRINV = {} // shipment id → { by, t }
export function frEvents(orders) {
  const L = []
  orders.forEach((o) => {
    const h = h01(o.id + 'fr')
    if (o.st === 'DEL' && h < 0.06) L.push({ ty: 'Delivery', sev: 'High', o, why: 'POD captured 1.8 km from the address' })
    else if (o.cod && h > 0.95) L.push({ ty: 'Payment', sev: 'Medium', o, why: `COD ${inr(o.cod)} collected but not handed over within 24 h` })
    else if (o.st === 'OFD' && h > 0.9) L.push({ ty: 'Location', sev: 'High', o, why: 'Rider location jumped 14 km in 20 seconds' })
  })
  return L
}
export function frInv(o, by) {
  FRINV[o.id] = { by, t: now() }
  audit(by, 'Open investigation', o.id, 'Fraud dashboard')
  bump()
  return { msg: 'Investigation opened; no action taken against anyone yet' }
}

/* ---------- POD integrity ---------- */
export const podDup = (o) => h01(o.id + 'dp') < 0.05
export const podMiss = (o) => !o.pod.otp && !o.pod.sig && h01(o.id + 'mv') < 0.3

/* ---------- security incidents ---------- */
export const IS = ['Reported', 'Investigating', 'Action taken', 'Closed']
export const SI_TYPES = ['Theft', 'Tamper', 'Fraud', 'Data access', 'Assault', 'Unauthorised entry']
export const SECI = [
  { id: 'SI61', ty: 'Theft', d: 'Parcel stolen from rider bike at Koramangala signal', sev: 'High', t: now() - 2 * DAY, own: 'Security desk', st: 'Investigating', ev: 3 },
  { id: 'SI62', ty: 'Data access', d: 'Bulk export of customer phones attempted from viewer account', sev: 'Medium', t: now() - DAY, own: 'IT security', st: 'Action taken', ev: 1 },
]
function siPush(ty, d, sev, own, ev, by) {
  const id = `SI${61 + SECI.length}`
  SECI.push({ id, ty, d, sev, t: now(), own, st: 'Reported', ev })
  audit(by, `Security incident reported: ${ty}`, id, 'Incident management')
  bump()
  return id
}
export function siNew({ ty, d, sev, by }) {
  siPush(ty, d, sev, 'Security desk', 0, by)
  return { msg: 'Incident reported' }
}
export function siNext(i, by) {
  const nx = IS[IS.indexOf(i.st) + 1]
  audit(by, 'Incident status changed', i.id, 'Incident management', 'Done', i.st, nx)
  i.st = nx
  bump()
  return {}
}
// COD fraud › Investigate
export function secInc(ty, d, by) {
  siPush(ty, d, 'Medium', 'Finance controls', 0, by)
  return { msg: 'Investigation opened' }
}

/* ---------- GPS integrity ---------- */
export const GPSOK = {} // rider + signal → time explained
export function gpsEv(stations) {
  const L = []
  stations.forEach((k) => RIDERS[k].forEach((r) => {
    const h = h01(r + dK() + 'gs')
    if (h < 0.12) L.push({ r, k, ty: 'Impossible jump', d: `Moved ${(8 + h * 60).toFixed(1)} km in 2 min (${Math.round(240 + h * 900)} km/h)`, sev: 'High', t: now() - h * 5e6 })
    else if (h < 0.2) L.push({ r, k, ty: 'Mock location app', d: 'Developer mock-location setting detected on device', sev: 'High', t: now() - h * 4e6 })
    else if (h < 0.28) L.push({ r, k, ty: 'Frozen coordinates', d: 'Identical coordinates for 38 min while 4 deliveries were marked', sev: 'Medium', t: now() - h * 3e6 })
  }))
  return L.filter((e) => !GPSOK[e.r + e.ty])
}
export function gpsClr(e, by) {
  GPSOK[e.r + e.ty] = now()
  audit(by, 'Explained', `${e.r}|${e.ty}`, 'GPS spoofing')
  bump()
  return {}
}
export function gpsInc(e, by) {
  siPush('GPS spoofing', `${e.r}: ${e.ty}`, 'High', 'Security desk', 1, by)
  GPSOK[e.r + e.ty] = now()
  bump()
  return { msg: 'Incident opened' }
}

/* ---------- fake deliveries ---------- */
export const runOf = (o) => (o.pod?.drs ? NETWORK.drs.find((d) => d.id === o.pod.drs) : undefined)
export const podDist = (o) => +(h01(o.id + 'pd') < 0.07 ? 0.6 + h01(o.id) * 2.4 : h01(o.id + 'pd2') * 0.3).toFixed(2)
// The four checks: [check, passed, detail].
export function fakeChk(o) {
  const d = runOf(o)
  const km = podDist(o)
  const fast = !!d && o.pod.t - d.t < 12 * MIN
  const otp = h01(o.id + 'otp') < 0.08
  const dup = h01(o.id + 'dup') < 0.04
  const hr = new Date(o.pod.t).getHours()
  const slot = !!o.slot && !!+o.slot.slice(0, 2) && (hr < +o.slot.slice(0, 2) || hr >= +o.slot.slice(6, 8))
  return [
    ['Location', km <= gpsTol(), `${km} km from address`],
    ['Time', !fast && !slot, fast ? 'Faster than travel time' : slot ? 'Outside booked slot' : 'Plausible'],
    ['OTP', !otp, otp ? 'Entered after 3 failed tries' : 'First try'],
    ['Photo', !dup, dup ? 'Matches another POD' : 'Unique'],
  ]
}
export function podOk(o, by) {
  o.podOk = now()
  audit(by, 'Verified by call', o.id, 'Fake delivery detection')
  bump()
  return {}
}

/* ---------- COD fraud ---------- */
export function codSignals(drs, stations) {
  const R = []
  drs.filter((d) => d.st === 'Closed' && d.cash < d.cashExp).forEach((d) => R.push(['Short hand-in', d.rider, `${d.id} short by ${inr(d.cashExp - d.cash)}`, 'High']))
  depPending(drs).filter((d) => now() - (d.ct || d.t) > 24 * HOUR).forEach((d) => R.push(['Deposit delayed', stnN(d.stn), `${d.id}: ${inr(d.cash)} held ${lcAgo(d.ct || d.t)}`, 'Medium']))
  stations.forEach((k) => RIDERS[k].forEach((r) => {
    const D = NETWORK.orders.filter((o) => o.pod && o.pod.rider === r && o.pay === 'COD')
    const c = D.filter((o) => o.pod.pm === 'Cash').length
    if (D.length >= 3 && c / D.length > 0.9 && h01(r + 'cs') < 0.4) R.push(['Unusual cash share', r, `${c} of ${D.length} COD taken in cash vs 30% network average`, 'Medium'])
  }))
  const up = {}
  NETWORK.orders.filter((o) => o.pod && o.pod.pm === 'UPI').forEach((o) => {
    const v = 'upi' + Math.floor(h01(o.id + 'v') * 5)
    ;(up[v] ??= []).push(o)
  })
  Object.entries(up).filter(([, L]) => L.length >= 3).forEach(([v, L]) => R.push(['One UPI ID paying many orders', `${v}@okaxis`, `${L.length} orders for ${new Set(L.map((o) => o.phone)).size} different customers`, 'Medium']))
  return R
}

/* ---------- duplicate shipments ---------- */
export function dupSets(orders) {
  const g = {}
  orders.filter((o) => !DEAD.includes(o.st) && !o.notDup).forEach((o) => (g[`${o.ref}|${o.phone}`] ??= []).push(o))
  const g2 = {}
  orders.filter((o) => o.st === 'NEW' && !o.notDup).forEach((o) => (g2[`${o.phone}|${o.items.map((i) => i.sku + i.q).join(',')}|${o.pin}`] ??= []).push(o))
  return [
    ...Object.values(g).filter((x) => x.length > 1).map((x) => ['Same order reference', x]),
    ...Object.values(g2).filter((x) => x.length > 1 && !x.every((o, i, a) => o.ref === a[0].ref)).map((x) => ['Same customer, items and address', x]),
  ]
}
export function dupHold(L, by) {
  L.forEach((o) => {
    o.hold = now()
    o.dupHold = 1
    note(o, 'Held as possible duplicate')
  })
  audit(by, 'Hold later copies', L.map((o) => o.id).join(','), 'Duplicate shipments')
  bump()
  return { msg: 'Later copies held' }
}
export function dupNo(L, by) {
  L.forEach((o) => (o.notDup = 1))
  audit(by, 'Not a duplicate', L.map((o) => o.id).join(','), 'Duplicate shipments')
  bump()
  return {}
}

/* ---------- shipment security ---------- */
export const hiVal = (o) => o.val > SEC_RULE.hiVal || o.items.some((i) => /LP|PH/.test(i.sku))
export const tripOf = (o) => {
  const m = o.mf && gm(o.mf)
  return m && m.trip ? gt(m.trip) : null
}

/* ---------- maker-checker ---------- */
export const MCT = ['Return-to-origin override', 'COD write-off', 'Credit limit change', 'POD reopen after closure', 'Rate card change', 'User role change', 'Manual status override', 'Customer refund']
export const MCOFF = {} // type → 1 when single approval is allowed
export const mcOn = (t) => !MCOFF[t]
export const MCQ = [
  { id: 'MC401', ty: 'COD write-off', d: 'Write off ₹1,299 short on DRS412 (rider deceased family emergency)', by: 'City ops · Bengaluru', t: now() - 2 * HOUR, st: 'Pending' },
  { id: 'MC402', ty: 'Customer refund', d: 'Refund ₹2,499 for damaged headphones, claim CLM801', by: 'Station · Koramangala DS', t: now() - 5 * HOUR, st: 'Pending' },
  { id: 'MC403', ty: 'User role change', d: 'Give Imran P supervisor access at Koramangala DS', by: 'Network admin', t: now() - DAY, st: 'Approved', ck: 'City ops · Bengaluru' },
]
const mcId = () => `MC${401 + MCQ.length}`
export const mcSelf = (q, by) => !!by && q.by.startsWith(by)
// Applies an approved request's effect; returns an error string when it cannot be applied.
function mcApply(a, by) {
  if (!a) return null
  if (a.fn) return a.fn(by) // actions raised by other modules (Administration › user role change)
  if (a.t === 'reopen') {
    const o = fo(a.o)
    if (!o) return null
    setSt(o, 'NDR', stnName(o.stn), 'Delivery reopened after maker-checker approval')
    o.ndr = { r: 'POD invalid', t: now() }
  }
  return null
}
export const mcPendingFor = (a) => MCQ.find((q) => q.st === 'Pending' && q.act && q.act.t === a.t && (q.act.o ?? q.act.drs ?? q.act.r) === (a.o ?? a.drs ?? a.r))
// Used by Administration (user role change): its own checks, then a request or a single approval.
export function mcRaise({ ty, d, act, by }) {
  if (!d || d.trim().length < 8) return { err: 'Describe the change in a few words' }
  if (act && mcPendingFor(act)) return { err: `${mcPendingFor(act).id} is already waiting for a checker` }
  if (!mcOn(ty)) {
    const e = mcApply(act, by)
    if (e) return { err: e }
    audit(by, `${ty} (single approval)`, act?.o ?? act?.drs ?? act?.r ?? '', 'Maker-checker')
    bump()
    return { msg: 'Done · dual approval is switched off for this action' }
  }
  const id = mcId()
  MCQ.push({ id, ty, d: d.trim(), by, t: now(), st: 'Pending', act })
  audit(by, `Maker-checker request: ${ty}`, id, 'Maker-checker')
  bump()
  return { msg: `${id} sent · another person must approve` }
}
// Maker-checker › Submit for approval (artifact mcNew).
export function mcNew(ty, d, by) {
  const id = mcId()
  MCQ.push({ id, ty, d, by, t: now(), st: 'Pending' })
  audit(by, 'Submit for approval', id, 'Maker-checker')
  bump()
  return { msg: 'Submitted · another role must approve' }
}
// Fake delivery detection › Request reopen (artifact fkReq).
export function fkReq(o, by) {
  MCQ.push({ id: mcId(), ty: 'POD reopen after closure', d: `Reopen ${o.awb}: fake delivery checks failed`, by, t: now(), st: 'Pending', act: { t: 'reopen', o: o.id } })
  audit(by, 'Request reopen', o.id, 'Fake delivery detection')
  bump()
  return { msg: 'Sent to maker-checker' }
}
export function mcOk(q, by) {
  const off = offLock(by, 'Maker-checker approval', q.id)
  if (off) return { err: off }
  if (mcSelf(q, by)) return { err: 'The maker cannot approve their own request' }
  const e = mcApply(q.act, by)
  if (e) return { err: e }
  q.st = 'Approved'
  q.ck = by
  audit(by, `Approved: ${q.ty}`, q.id, 'Maker-checker', 'Done', 'Pending', 'Approved')
  bump()
  return { msg: 'Approved by a second person' }
}
export function mcNo(q, by) {
  q.st = 'Rejected'
  q.ck = by
  audit(by, `Rejected: ${q.ty}`, q.id, 'Maker-checker', 'Done', 'Pending', 'Rejected')
  bump()
  return {}
}
// Maker-checker › Actions that need a checker (artifact change handler: any role, no toast).
export function mcSet(t, on, by) {
  if (on) delete MCOFF[t]
  else MCOFF[t] = 1
  audit(by, 'Maker-checker rule changed', t, 'Maker-checker')
  bump()
  return {}
}
// Administration › approval policies keep their own super-administrator check.
export function mcToggle(t, on, by, role) {
  if (role !== 'super_admin') return { err: 'Only a super administrator can change which actions need a checker' }
  mcSet(t, on, by)
  return { msg: `${t}: ${on ? 'dual approval required' : 'single approval'}` }
}

/* ---------- devices ---------- */
export const UNK = [
  { id: 'UD1', r: RIDERS['BLR-KRM'][1], dev: 'Unknown Vivo Y16', t: now() - 40 * MIN, st: 'Pending' },
  { id: 'UD2', r: RIDERS['BOM-ADH'][0], dev: 'Emulator (Android SDK)', t: now() - 3 * HOUR, st: 'Pending' },
]
export function udSet(u, st, by) {
  u.st = st
  audit(by, st === 'Approved' ? 'Approve and bind' : 'Block', u.id, 'Device security')
  bump()
  return {}
}
export function devRevoke(r, by) {
  DEVS[r] = { ...DEVS[r], st: 'Revoked' }
  audit(by, 'Revoke', r, 'Device security')
  bump()
  return { msg: 'Device revoked · rider signed out' }
}
export function devReauth(r, by) {
  DEVS[r] = { st: 'Authorised', root: false, mdm: true }
  audit(by, 'Re-authorise', r, 'Device security')
  bump()
  return {}
}
export function devWipe(r, by) {
  DEVS[r] = { ...DEVS[r], st: 'Wiped' }
  audit(by, 'Remote wipe', r, 'Device security')
  bump()
  return { msg: 'Remote wipe sent' }
}
export { devOf }

/* ---------- geofence ---------- */
export const pkKm = (p) => +(h01(p.id + 'pg') < 0.1 ? 0.7 + h01(p.id) * 1.5 : h01(p.id + 'p2') * 0.25).toFixed(2)
export const pickupsIn = (stations) => PICKUPS.filter((p) => ['Picked', 'Failed'].includes(p.st) && stations.includes(p.stn))

/* ---------- sensitive cargo ---------- */
export const CARGO = [
  ['High value (over ₹50,000)', (o) => o.val > 50000, 'hv', 'High-Value Secure certification'],
  ['Serialised electronics', (o) => o.qc, 'qc', 'Doorstep QC skill'],
  ['Open-box delivery', (o) => o.ob, 'ob', 'Open-box skill'],
  ['B2B dock delivery', (o) => o.ch === 'B2B', 'b2b', 'B2B dock skill'],
]
export function cargoViol(orders) {
  return orders.filter((o) => ['OFD', 'DS'].includes(o.st) && o.rider).flatMap((o) => CARGO.filter((c) => c[1](o)).map((c) => {
    let ok
    if (c[2] === 'hv') {
      const cr = crew().find((x) => x.n === o.rider)
      ok = !!cr && trOf(cr, 'hv').st === 'Certified'
    } else ok = RSK(o.rider)[c[2]]
    return ok ? null : { o, c }
  }).filter(Boolean))
}
export function cargoCounts(stations) {
  const cs = crew().filter((c) => stations.includes(c.stn))
  const cert = (k) => cs.filter((c) => trOf(c, k).st === 'Certified').length
  return [
    ...CARGO.map(([l, , k, req]) => [l, req, k === 'hv' ? cert('hv') : Object.values(RIDERS).flat().filter((r) => RSK(r)[k]).length]),
    ['Pharma (Schedule H/X)', 'Pharma good distribution practice training', cert('med')],
    ['Confidential documents', 'Confidential document handling training', cert('conf')],
  ]
}

/* ---------- data privacy ---------- */
export const PRIV_ROLES = [['super_admin', 'Super administrator'], ['national_ops_head', 'National operations head'], ['city_ops_manager', 'City operations manager'], ['business_ops_manager', 'Business operations manager'], ['dispatcher', 'Dispatcher'], ['hub_manager', 'Hub manager'], ['fleet_manager', 'Fleet manager'], ['crew_supervisor', 'Crew supervisor'], ['warehouse_operator', 'Warehouse operator'], ['ndr_executive', 'NDR executive'], ['customer_support', 'Customer support'], ['finance_executive', 'Finance executive'], ['auditor', 'Auditor']]
// Defaults follow the artifact PRIVD (admin all; city and station ops name + address; view nothing). Roles the artifact
// lacks take the closest one: business ops → city ops; fleet manager, crew supervisor → station ops;
// warehouse operator → hub manager; NDR executive → customer support (calls customers).
export const PRIV = {
  super_admin: { n: 1, ph: 1, ad: 1 }, national_ops_head: { n: 1, ph: 0, ad: 1 }, city_ops_manager: { n: 1, ph: 0, ad: 1 }, business_ops_manager: { n: 1, ph: 0, ad: 1 }, dispatcher: { n: 1, ph: 0, ad: 1 },
  hub_manager: { n: 1, ph: 0, ad: 0 }, fleet_manager: { n: 1, ph: 0, ad: 1 }, crew_supervisor: { n: 1, ph: 0, ad: 1 }, warehouse_operator: { n: 1, ph: 0, ad: 0 },
  ndr_executive: { n: 1, ph: 1, ad: 1 }, customer_support: { n: 1, ph: 1, ad: 1 }, finance_executive: { n: 1, ph: 0, ad: 0 }, auditor: { n: 0, ph: 0, ad: 0 },
}
export const PRIV_F = [['n', 'Customer name'], ['ph', 'Phone'], ['ad', 'Full address']]
export const privOf = (role) => PRIV[role] ?? { n: 0, ph: 0, ad: 0 }
export const mPh = (p) => String(p).replace(/(\+91\s?\d{2})\d+(\d{3})$/, '$1•••••$2')
export const mName = (n) => n.split(' ').map((w) => `${w[0]}.`).join(' ')
// Reveal log (artifact REV): one entry per shipment and role, with the reason.
export const REVEALS = [] // { t, o, by, role, why }
export const revealed = (o, by) => REVEALS.some((r) => r.o === o.id && r.by === by)
export function reveal(o, by, why, role = '') {
  const i = REVEALS.findIndex((r) => r.o === o.id && r.by === by)
  if (i >= 0) REVEALS.splice(i, 1)
  REVEALS.push({ t: now(), o: o.id, by, role: role || by, why })
  audit(by, 'Customer details revealed', o.id, 'Data privacy', 'Done', '', why)
  bump()
  return { msg: `Revealed · logged with reason: ${why}` }
}
export function privSet(r, f, v, by, myRole) {
  if (!tierIn(myRole, 'admin')) return { err: 'Only the network admin can change privacy settings' }
  PRIV[r][f] = v ? 1 : 0
  audit(by, 'Privacy setting changed', `${r} ${f}`, 'Data privacy')
  bump()
  return {}
}

/* ---------- incident management ---------- */
export function incAll() {
  caseSync()
  return [
    ...SECI.map((i) => ({ ...i, src: 'Security', x: i })),
    ...incidents().map((i) => ({ id: i.id, ty: i.ty, d: i.act, sev: i.sev, t: i.t, own: 'Safety desk', st: i.st, src: 'Crew safety' })),
    ...CASES.filter((c) => c.type === 'Tamper' || c.type === 'Lost bag').map((c) => ({ id: c.id, ty: c.type, d: c.note, sev: 'High', t: c.t, own: c.own || 'Unassigned', st: c.st, src: 'Courier bags' })),
    ...accidents().map((a) => ({ id: a.id, ty: 'Vehicle accident', d: a.desc, sev: 'Medium', t: a.t, own: 'Fleet', st: clmSt(a), src: 'Fleet' })),
  ].sort((a, b) => b.t - a.t)
}

/* ---------- emergency response ---------- */
export const ESC = [[0, 'Station supervisor'], [10, 'City operations head'], [20, 'National control tower and 112 emergency']]
const climb = (s) => ESC.filter((e) => (now() - s.t) / MIN >= e[0]).length - 1
export const sosLv = (s) => (s.st === 'Resolved' ? s.lv || 0 : Math.max(s.lv || 0, climb(s)))
export const sosCrew = (s) => crew().find((c) => c.id === s.c)
export function sosSim(stations, by) {
  const c = crew().find((x) => stations.includes(x.stn) && x.r === 'Rider') || crew()[0]
  const id = `SOS${90 + sosList().length}`
  sosList().push({ id, c: c.id, t: now(), loc: `${STATIONS[c.stn].area} · live location shared`, st: 'Active', why: 'SOS button pressed in crew app' })
  audit(by, 'Simulate SOS', id, 'Emergency response')
  bump()
  return { msg: 'SOS received · station supervisor alerted' }
}
export function sosAck(s, by) {
  s.st = 'Help on the way'
  audit(by, 'Acknowledge', s.id, 'Emergency response')
  bump()
  return {}
}
export function sosEsc(s, by) {
  s.lv = Math.min(2, Math.max(s.lv || 0, climb(s)) + 1)
  audit(by, 'Escalate now', s.id, 'Emergency response', 'Done', '', ESC[s.lv][1])
  bump()
  return { msg: `Escalated to ${ESC[s.lv][1]}` }
}
export function sosOk(s, by) {
  s.lv = sosLv(s)
  s.st = 'Resolved'
  audit(by, 'Resolve', s.id, 'Emergency response')
  bump()
  return {}
}

/* ---------- business continuity ---------- */
export const BCP = [
  ['OMS unavailable', 'Orders stop arriving', 'Switch to WMS-only intake; queue OMS events; reconcile on recovery', '30 min', '0 (events queued)'],
  ['WMS unavailable', 'No pick, pack or staging events', 'Manual readiness confirmation at dock; paper staging list; backfill events', '1 h', '15 min'],
  ['Hub internet outage', 'Scanners cannot sync', 'Crew app offline mode; 4G backup router; sync when back', '15 min', '0 (on device)'],
  ['Power failure at hub', 'Lights, scanners, chargers down', 'DG set auto-start; prioritise EV charging; manual scans', '5 min', '0'],
  ['Flood or curfew', 'Area unreachable', 'Suspend PINs; hold shipments at nearest station; notify customers', '4 h', '—'],
  ['Cloud region failure', 'DMS unavailable', 'Fail over to secondary region; read-only mode until DNS switch', '1 h', '5 min'],
]
// Artifact HEALTH: the live service list shown on this screen.
export const HEALTH = [['OMS order feed', 'Operational', 120], ['WMS order feed', 'Operational', 95], ['AWB & label service', 'Operational', 60], ['Tracking API', 'Operational', 140], ['SMS / WhatsApp gateway', 'Degraded', 2400], ['UPI COD collections', 'Operational', 310]]
export const health = () => HEALTH
const BCPS = {}
export const bcpOf = (n) => (BCPS[n] ??= { on: 0, log: [] })
export const bcpDrillAt = (i) => day0() - (20 + i * 17) * DAY
export function bcpSet(n, on, by) {
  const b = bcpOf(n)
  b.on = on ? 1 : 0
  b.log.push([now(), on ? `activated by ${by}` : 'recovered'])
  audit(by, on ? 'Activate plan' : 'Mark recovered', n, 'Business continuity')
  bump()
  return on ? { msg: 'Plan activated · teams notified' } : {}
}
export function bcpDrill(n, by) {
  bcpOf(n).log.push([now(), 'drill completed'])
  audit(by, 'Record drill', n, 'Business continuity')
  bump()
  return { msg: 'Drill recorded' }
}

/* ---------- audit trail ---------- */
export function auditRows(orders, ST) {
  const T = AUDIT.map((a) => ({ t: a.t, u: a.by, a: a.a, e: a.tg || '—', b: a.b ?? '—', af: a.af ?? '—', s: a.s }))
  // an audit trail lists only what has happened: sample events stamped later than now join once their time comes
  const at = Date.now()
  orders.forEach((o) => o.ev.forEach((e, i) => {
    const p = o.ev[i - 1]
    if (p && p.s !== e.s && e.t <= at) T.push({ t: e.t, u: e.by || 'System', a: 'Status changed', e: o.id, b: ST[p.s]?.[0] ?? p.s, af: ST[e.s]?.[0] ?? e.s, s: 'Done' })
  }))
  return T
}
