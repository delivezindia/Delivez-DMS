// Administration: roles and permissions, business rules, configuration, organisation, users, approval
// policies, custom fields, workflow, SLA timing, branding, notifications, feature flags, retention,
// system health, backups, localisation and the shared platform conventions (artifact sections 20, 48, 51, 52, 54).
// Settings write to the stores the rest of DMS reads. As in the artifact, only the button actions
// (add entity, invite, user status, add field, restore test) write an audit entry.
import { getModule } from '@/config/modules.js'
import { CUSTOM_ROLE, PERM_OVR, TIER, permDefault, tierOf } from '@/config/permissions.js'
import { ROLES } from '@/config/roles.js'
import { CITIES } from '@/config/scope.js'
import { CFG, FLAGS, THEME, USERS, USTAT, applyTheme } from '@/data/admin.js'
import { CH_TO_BIZ, HOUR, NETWORK, SLA_H, ST } from '@/data/network.js'
import { audit } from '@/data/security.js'
import { sysM } from '@/data/integrations.js'
import { bump } from '@/data/store.js'
import { h01 } from '@/data/pickups.js'
import { LOC, fT } from '@/utils/format.js'
import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { MD_AP } from '@/pages/System/MasterData/services/masterData.js'
import { dlq } from '@/pages/System/Integrations/services/integrations.js'

const now = () => Date.now()
const DAY = 864e5
const done = (msg) => { bump(); return { msg } }
export const day0 = () => new Date().setHours(0, 0, 0, 0)
export const dK = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const ADM_UI = { wfcs: '', pao: '', psd: '' }

/* ---------- roles (artifact PROLES / ROLES2) ---------- */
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
export const roleName = (r) => ROLE_INFO[r]?.[0] ?? CUSTOM_ROLE[r]?.name ?? r
export const ROLE_KEYS = Object.keys(ROLE_INFO)
export const modName = (id) => getModule(id)?.name ?? id
// Access tier of each role (artifact PROLES[k][2]) and the data scope each tier shows (ROLES2[tier][1]).
export { TIER }
export const TIER_SCOPE = { admin: 'All cities and hubs, all actions', city: 'Bengaluru only', stn: 'Koramangala DS only; no line-haul, transfers or order intake actions', view: 'Read-only across the network' }

/* ---------- permissions ---------- */
export function setPerm(r, m, p) {
  if (p === permDefault(r, m)) delete PERM_OVR[`${r}|${m}`]
  else PERM_OVR[`${r}|${m}`] = p
  return done('Permission updated')
}

/* ---------- business rules (artifact RULE()) ---------- */
RULE.respHrs ??= 24
RULE.otpAll ??= 1
RULE.photoCod ??= 5000
RULE.sigVal ??= 10000
RULE.gpsTol ??= 0.5
export function setRule(k, v) {
  RULE[k] = typeof v === 'boolean' ? (v ? 1 : 0) : +v
  return done('Rule saved')
}
export function setSlaH(k, v) {
  SLA_H[k] = +v
  return done('SLA saved')
}

/* ---------- configurations (artifact CFG()) ---------- */
CFG.label ??= '4 × 6 inch thermal'
CFG.tz ??= 'Asia/Kolkata'
CFG.cur ??= 'INR (₹)'
CFG.otpLen ??= 4
CFG.drsClose ??= '22:30'
CFG.retain ??= 180
CFG.lang ??= 'English'
export function setCfg(k, v) {
  CFG[k] = v
  return done('Configuration saved')
}

/* ---------- WMS / OMS integration (artifact V.api) ---------- */
export const API = [
  ['POST', '/v1/orders', 'WMS / OMS pushes a packed order; returns AWB, sort code and label (PDF or ZPL)'],
  ['POST', '/v1/orders/{id}/cancel', 'Cancel before manifest; after manifest raises RTO'],
  ['POST', '/v1/transfers', 'WMS raises a warehouse-to-warehouse STO'],
  ['POST', '/v1/transfers/{id}/grn', 'Receiving FC posts GRN quantities'],
  ['POST', '/v1/returns', 'OMS raises return, exchange or replacement; exchange creates new forward leg'],
  ['GET', '/v1/shipments/{awb}', 'Tracking with full event timeline'],
  ['GET', '/v1/labels/{awb}?format=zpl|pdf', 'Re-print shipping label'],
  ['POST', '/v1/ndr/{awb}/action', 'Customer or OMS decision: reattempt, pickup, address, rto'],
  ['WEBHOOK', 'shipment.status_changed', 'Pushed to OMS on every status change'],
  ['WEBHOOK', 'cod.remitted', 'Pushed to finance when DRS cash is deposited'],
]
/** Inbound order and status callback built from the first e-commerce shipment in the network. */
export function samplePayloads() {
  const o = NETWORK.orders.find((x) => x.ch === 'E-commerce') || NETWORK.orders[0]
  if (!o) return null
  const last = o.ev[o.ev.length - 1]
  return {
    o,
    req: { source: 'OMS', order_id: o.id, channel: o.ch, client_ref: o.ref, origin_fc: o.fc, service: o.opt, payment: { mode: o.pay, cod_amount: o.cod }, flags: { open_box: o.ob, doorstep_qc: o.qc, otp_required: true }, consignee: { name: o.cust, phone: o.phone, address: o.addr, city: CITIES[o.city] ?? o.city, pincode: o.pin }, packages: { count: o.pcs, weight_kg: o.wt, dims_cm: o.dims }, invoice: { number: o.inv, value: o.val }, items: o.items.map((i) => ({ sku: i.sku, name: i.n, qty: i.q, unit_price: i.p, serial: i.sr || null })) },
    cb: { event: 'shipment.status_changed', awb: o.awb || 'DZ5020001234', order_id: o.id, status: o.st, status_label: ST[o.st][0], location: last.loc, timestamp: new Date(last.t).toISOString(), attempt: o.att },
  }
}

/* ---------- organisation (artifact ADM().ent) ---------- */
// [entity, GSTIN (masked), registered office, business units]
export const ENT = [
  ['Delivez Logistics Private Limited', '29AAACD••••1Z5', 'Bengaluru', 'Delivez Biz, Express, Local'],
  ['Delivez Mobility Private Limited', '29AAACM••••1Z2', 'Bengaluru', 'Delivez Go, Move'],
  ['Delivez Quick Commerce Private Limited', '29AAACQ••••1Z8', 'Bengaluru', 'Delivez Now, One'],
]
/** a real GSTIN: state code, PAN (5 letters, 4 digits, 1 letter), entity number, Z and the mod-36 check character */
const GST_CH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
export function isGstin(raw) {
  const g = String(raw || '').toUpperCase()
  if (!/^(0[1-9]|[12][0-9]|3[0-8]|97|99)[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return false
  let s = 0
  for (let i = 0; i < 14; i++) {
    const p = GST_CH.indexOf(g[i]) * (i % 2 ? 2 : 1)
    s += Math.floor(p / 36) + (p % 36)
  }
  return GST_CH[(36 - (s % 36)) % 36] === g[14]
}
export function entNew(v, by) {
  v = v.map((x) => x.trim())
  if (!v[0]) return { err: 'Name is required' }
  if (!isGstin(v[1])) return { err: 'GSTIN must be 15 letters and digits' }
  v[1] = `${v[1].toUpperCase().slice(0, 5)}••••${v[1].slice(-3).toUpperCase()}`
  ENT.push(v)
  audit(by, 'Save', '', 'Administration')
  return done('')
}

/* ---------- users ---------- */
export const ST_TONE = { Active: 'g', Invited: 'y', Suspended: 'r', Deactivated: 'n' }
export function invite(v, by) {
  v = { ...v, name: v.name.trim(), email: v.email.trim(), scope: v.scope.trim() }
  if (!v.name) return { err: 'Name is required' }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email)) return { err: 'Enter a valid email address' }
  if (USERS.some((u) => u.email.toLowerCase() === v.email.toLowerCase())) return { err: 'That email already has an account' }
  USERS.push({ id: `U${String(USERS.length + 1).padStart(3, '0')}`, name: v.name, email: v.email, role: v.role, roleLabel: roleName(v.role), scope: v.scope || '—' })
  USTAT[v.email.toLowerCase()] = 'Invited'
  audit(by, 'Send invite', '', 'Administration')
  return done('Invitation sent')
}
// Production guard (not in the artifact): never leave the system without an active super administrator.
const ustOk = (u) => !USTAT[u.email.toLowerCase()]
export function setUst(u, st, by, label) {
  if (st !== 'Active' && u.role === ROLES.SUPER_ADMIN && ustOk(u) && !USERS.some((x) => x !== u && x.role === ROLES.SUPER_ADMIN && ustOk(x))) return { err: 'At least one active super administrator must remain' }
  if (st === 'Active') delete USTAT[u.email.toLowerCase()]
  else USTAT[u.email.toLowerCase()] = st
  audit(by, `User ${st.toLowerCase()}`, u.email, 'Administration')
  audit(by, label, '', 'Administration')
  return done('')
}

/* ---------- approval policies (artifact ADM().ap / hier) ---------- */
// Master data changes is the switch Master data reads (MD_AP); the rest are kept here.
const AP = { cod: 1, int: 1, price: 1, wf: 1 }
export const AP_L = [['md', 'Master data changes'], ['cod', 'COD write-offs and adjustments'], ['int', 'Integration credentials and endpoints'], ['price', 'Rate cards and charges'], ['wf', 'Workflow publishing']]
export const apOn = (k) => !!(k === 'md' ? MD_AP.on : AP[k])
export function setApE(k, on) {
  if (k === 'md') MD_AP.on = on ? 1 : 0
  else AP[k] = on ? 1 : 0
  return done('Policy updated')
}
export const HIER = [
  ['COD write-off up to ₹2,000', 'Hub manager'],
  ['COD write-off ₹2,001–₹25,000', 'Hub manager → City operations manager'],
  ['COD write-off above ₹25,000', 'Hub manager → City operations manager → Finance head'],
  ['Shipment interception after dispatch', 'Dispatcher → City operations manager'],
  ['Vehicle off-road over 48 h', 'Fleet manager → National operations head'],
]

/* ---------- custom fields (artifact ADM().cf) ---------- */
export const CF_TYPES = ['Text', 'Number', 'Date', 'Yes or no', 'List']
export const CF = [
  { n: 'Floor number', t: 'Number', v: '0–80', s: 'Express, One' },
  { n: 'Gate pass number', t: 'Text', v: 'Required for Biz', s: 'Biz' },
  { n: 'Temperature log ID', t: 'Text', v: 'Pattern TL-#####', s: 'Cold chain' },
]
export function cfNew(f, by) {
  const v = { n: f.n.trim(), t: f.t, v: f.v.trim(), s: f.s.trim() }
  if (!v.n || !v.s) return { err: 'Name and services are required' }
  if (CF.some((x) => x.n.toLowerCase() === v.n.toLowerCase())) return { err: 'A field with that name exists' }
  CF.push({ ...v, v: v.v || '—' })
  audit(by, 'Save', '', 'Administration')
  return done('')
}

/* ---------- workflow configuration (artifact WFSV / WSTN / trOK) ---------- */
export const WFSV = ['Delivez Express', 'Delivez Biz', 'Delivez One', 'Delivez Now', 'Delivez Local', 'Delivez Move', 'Delivez Go']
export const WSTN = ['Draft', 'Ready for pickup', 'Picked up', 'Hub received', 'Manifested', 'In transit', 'Out for delivery', 'Delivered', 'Delivery failed', 'Return initiated', 'Closed']
export const TR = {} // service → { 'A>B': 0 | 1 }
export function trOK(sv, a, b) {
  const o = TR[sv]?.[`${a}>${b}`]
  if (o !== undefined) return !!o
  const i = WSTN.indexOf(a)
  const j = WSTN.indexOf(b)
  const now2 = sv === 'Delivez Now'
  if (now2 && (['Hub received', 'Manifested'].includes(b) || ['Hub received', 'Manifested'].includes(a))) return false
  return j === i + 1 || (a === 'Out for delivery' && b === 'Delivery failed') || (a === 'Delivery failed' && ['Out for delivery', 'Return initiated'].includes(b)) || (a === 'Delivered' && b === 'Closed') || (a === 'Return initiated' && b === 'Closed') || (now2 && a === 'Picked up' && b === 'Out for delivery')
}
export function setTr(sv, a, b, on) {
  ;(TR[sv] ??= {})[`${a}>${b}`] = on ? 1 : 0
  return done('')
}

/* ---------- SLA configuration (artifact ADM().sla) ---------- */
export const SLA_CFG = { exp: '12:00', biz: '16:00', one: '15:00', now: '45 min', esc1: 2, esc2: 1 }
export const SLA_CUT = [['exp', 'Express same day cut-off'], ['biz', 'Biz pickup cut-off'], ['one', 'One next-day cut-off'], ['now', 'Now delivery promise']]
export function setSla(k, v) {
  SLA_CFG[k] = ['esc1', 'esc2'].includes(k) ? Math.max(0, +v || 0) : v
  return done('SLA setting saved')
}

/* ---------- branding ---------- */
export const TPL = [['Shipping label', 'Label v4'], ['POD receipt', 'POD receipt v2'], ['Customer SMS set', 'SMS set v3']]
export function setTheme(th) {
  THEME.th = th
  applyTheme()
  return done('Theme saved')
}

/* ---------- notification settings ---------- */
export const NCH = ['App', 'SMS', 'Email']
export const NT = { Operational: ['App'], SLA: ['App', 'SMS'], Hub: ['App'], Workforce: ['App'], Fleet: ['App', 'Email'], Quality: ['App', 'SMS'], Finance: ['App', 'Email'], Integration: ['App', 'Email'], Security: ['App', 'SMS', 'Email'], Approval: ['App', 'Email'] }
export const escTxt = (c) => (['SLA', 'Security', 'Quality', 'Integration'].includes(c) ? '15 min → next level' : '60 min → next level')
export function setNt(c, ch, on) {
  const L = NT[c]
  if (on) { if (!L.includes(ch)) L.push(ch) } else L.splice(L.indexOf(ch), 1)
  return done('')
}

/* ---------- feature flags ---------- */
export function setFlag(f, s) {
  f.s = s
  return done('')
}
export { FLAGS }

/* ---------- data retention (artifact ADM().ret) ---------- */
export const RET = [
  ['Shipments and POD', '8 years', 'Archive after 2 years'],
  ['GPS location history', '180 days', 'Delete'],
  ['Call recordings', '90 days', 'Delete'],
  ['Audit trail', '10 years', 'Archive after 1 year'],
  ['Crew documents', 'Employment + 8 years', 'Archive on exit'],
  ['Integration payloads', '30 days', 'Delete'],
]

/* ---------- system health (artifact H2) ---------- */
export function health() {
  const d = dK()
  const f = dlq().filter((x) => x.st === 'Failed').length
  const sms = sysM('sms')
  return [
    ['Application (web)', 'Healthy', `${(99.9 + h01(`ah${d}`) * 0.09).toFixed(2)}% uptime · p95 ${Math.round(180 + h01(`ap${d}`) * 90)} ms`],
    ['Application (crew API)', 'Healthy', '2,140 requests/min'],
    ['Database (primary)', 'Healthy', 'CPU 38% · replication lag 0.4 s'],
    ['Database (standby)', 'Healthy', 'Ready for failover'],
    ['Event queue', 'Healthy', `${Math.round(h01(`q${d}`) * 40)} messages waiting`],
    ['Dead-letter queue', f ? 'Attention' : 'Healthy', `${f} unresolved`],
    ['Object storage (POD photos)', 'Healthy', '4.2 TB used of 10 TB'],
    ['Notification service', sms.st, `${sms.err}% errors`],
  ]
}

/* ---------- backup and recovery (artifact BKP()) ---------- */
export const BKP = Array.from({ length: 8 }, (_, i) => ({
  t: day0() + 2 * HOUR - i * DAY,
  ty: i % 7 === 0 ? 'Full' : 'Incremental',
  sz: `${(i % 7 === 0 ? 182 : 6 + h01(`b${i}`) * 4).toFixed(1)} GB`,
  st: i === 3 ? 'Failed · retried and succeeded' : 'Succeeded',
  ver: i === 1 ? { t: day0() - DAY + 5 * HOUR, r: 'Restore test passed in 41 min' } : null,
}))
export function restoreTest(by) {
  BKP[0].ver = { t: now(), r: `Restore test passed in ${30 + Math.floor(Math.random() * 20)} min` }
  audit(by, 'Run restore test', '', 'Administration')
  return done('Restore test passed')
}
export const verTxt = (b) => (b.ver ? `${fT(b.ver.t)} · ${b.ver.r}` : '—')

/* ---------- localisation (artifact ADM().loc) ---------- */
LOC.cur ??= 'INR (₹)'
LOC.tz ??= 'Asia/Kolkata (UTC+05:30)'
export const LOC_F = [
  ['lang', 'Language', ['English', 'Hindi (pilot)', 'Kannada (pilot)']],
  ['cur', 'Currency', ['INR (₹)']],
  ['tz', 'Time zone', ['Asia/Kolkata (UTC+05:30)']],
  ['df', 'Date format', ['DD Mon YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD']],
  ['nf', 'Number format', ['Indian (1,00,000)', 'International (100,000)']],
]
export function setLoc(k, v) {
  LOC[k] = v
  return done('')
}
export const locPreview = () => `Preview: ${LOC.df === 'DD/MM/YYYY' ? '07/12/2026' : LOC.df === 'YYYY-MM-DD' ? '2026-12-07' : '07 Dec 2026'} · ${LOC.nf.startsWith('Indian') ? '₹1,25,000' : '₹125,000'}`

/* ---------- universal status system (artifact section 51) ---------- */
export const PST = [['Draft', 'n'], ['Awaiting fulfilment', 'n'], ['Ready for pickup', 'y'], ['Pickup assigned', 'b'], ['Picked up', 'b'], ['Hub received', 'b'], ['Sorting', 'y'], ['Manifested', 'y'], ['Dispatched', 'y'], ['In transit', 'y'], ['Out for delivery', 'y'], ['Delivered', 'g'], ['Delivery failed', 'r'], ['Exception', 'r'], ['Return initiated', 'p'], ['Returned', 'p'], ['Cancelled', 'n'], ['Closed', 'g']]
export const ST2P = { NEW: 'Awaiting fulfilment', RTD: 'Ready for pickup', MAN: 'Manifested', LH: 'In transit', INB: 'Hub received', DS: 'Sorting', OFD: 'Out for delivery', HOLD: 'Exception', NDR: 'Delivery failed', DEL: 'Delivered', RTO: 'Returned', CXL: 'Cancelled' }
export const pOf = (st) => ST2P[st] || 'In transit'
export const pTone = (p) => PST.find((s) => s[0] === p)?.[1] ?? 'n'
export const SMACH = [
  ['Shipment', () => Object.entries(ST).map(([k, v]) => [v[0], pOf(k)])],
  ['Trip', () => [['Planned', 'Ready for pickup'], ['Departed', 'Dispatched'], ['Arrived', 'Hub received'], ['Closed', 'Closed']]],
  ['Courier bag', () => [['Open', 'Draft'], ['Sealed', 'Manifested'], ['In transit', 'In transit'], ['Received', 'Hub received'], ['De-bagged', 'Closed']]],
  ['Return', () => [['Requested', 'Draft'], ['Authorised', 'Return initiated'], ['Picked up', 'Picked up'], ['Received at FC', 'Returned'], ['Closed', 'Closed']]],
  ['Package', () => [['Packed', 'Awaiting fulfilment'], ['Staged', 'Ready for pickup'], ['Handed over', 'Picked up'], ['Delivered', 'Delivered']]],
  ['COD transaction', () => [['Collected', 'Picked up'], ['With crew', 'In transit'], ['Deposited', 'Delivered'], ['Reconciled', 'Closed'], ['Variance', 'Exception']]],
]

/* ---------- dynamic record actions (artifact section 52) ---------- */
export const PACT = {
  Draft: ['Edit', 'Validate', 'Delete draft'], 'Awaiting fulfilment': ['View WMS status', 'Request clarification'], 'Ready for pickup': ['Plan route', 'Assign resources'],
  'Pickup assigned': ['Reassign', 'Reschedule', 'Revoke assignment'], 'Picked up': ['Track', 'Route', 'Intercept'], 'Hub received': ['Track', 'Route', 'Intercept'],
  Sorting: ['Track', 'Route', 'Intercept'], Manifested: ['Track', 'Route', 'Intercept'], 'In transit': ['Monitor', 'Raise exception', 'Reroute'], Dispatched: ['Monitor', 'Raise exception', 'Reroute'],
  'Out for delivery': ['Contact', 'Reschedule where permitted'], Delivered: ['View POD', 'Generate billing event', 'Raise claim'], 'Delivery failed': ['Investigate', 'Reattempt', 'Initiate return'],
  Exception: ['Investigate', 'Reattempt', 'Initiate return'], Returned: ['Verify receipt', 'Reconcile'], 'Return initiated': ['Track', 'Verify receipt'], Cancelled: ['View', 'Audit'], Closed: ['View', 'Export', 'Audit'],
}
export const PACT_ROWS = [['Draft'], ['Awaiting fulfilment'], ['Ready for pickup', 'Ready'], ['Pickup assigned', 'Assigned'], ['Picked up'], ['In transit'], ['Out for delivery'], ['Delivered'], ['Delivery failed', 'Failed'], ['Returned'], ['Closed']]
const ACTGO = {
  'View WMS status': '/integrations/wms', 'Plan route': '/lastmile-dispatch/dispatch-workspace', 'Assign resources': '/lastmile-dispatch/dispatch-workspace', Reassign: '/lastmile-dispatch/reassignment',
  Track: '/live-tracking/shipment-tracking', Route: '/routing-engine/run-sheet-routes', Intercept: '/integrations/oms-event-log', Monitor: '/transport-management/trip-monitoring',
  'Raise exception': '/exceptions-ndr/exception-cases', Reroute: '/routing-engine/dynamic-routing', Contact: '/customer-experience/shipment-support', 'View POD': '/pod-compliance/photographs',
  'Generate billing event': '/cod-finance/billing-events', 'Raise claim': '/cod-finance/claims', Investigate: '/exceptions-ndr/exception-cases', Reattempt: '/exceptions-ndr/reattempts',
  'Initiate return': '/returns-rto/return-authorisation', 'Verify receipt': '/returns-rto/return-receiving', Reconcile: '/cod-finance/reconciliation', Audit: '/security-risk/audit-trail', Export: '/reports-analytics/custom-report-builder',
}
export const actPath = (a) => ACTGO[a] || '/delivery-management/all-deliveries'
const RO_OK = ['View', 'View POD', 'Track', 'Monitor', 'Audit', 'Export', 'View WMS status']
/** Actions for a shipment, each with the reason it is unavailable ('' when allowed). */
export function recActs(o, role) {
  const r = tierOf(role) // custom roles too
  return (PACT[pOf(o.st)] || []).map((a) => {
    let why = ''
    if (r === 'view' && !RO_OK.includes(a)) why = 'Your role is read-only'
    else if (a === 'Reschedule where permitted' && (CH_TO_BIZ[o.ch] || 'exp') === 'biz') why = 'Biz deliveries follow the customer’s dock schedule'
    else if (a === 'Intercept' && r === 'stn') why = 'Interception needs city operations approval'
    else if (a === 'Raise claim' && now() - (o.pod?.t || 0) > 7 * DAY) why = 'Claims close 7 days after delivery'
    else if (a === 'Reroute' && o.val > 50000) why = 'High-value cargo cannot be rerouted without security approval'
    else if (o.blk && ['Plan route', 'Assign resources'].includes(a)) why = 'Blocked by WMS inventory discrepancy'
    return { a, why }
  })
}

/* ---------- operational UI states (artifact section 54) ---------- */
export const UIS = [
  ['loading', 'Loading', 'Skeletons and operation-specific progress'],
  ['empty', 'Empty', 'Explanation and permitted next action'],
  ['nores', 'No search results', 'Clear filters and revise search'],
  ['valid', 'Validation failed', 'Field-level errors and correction guidance'],
  ['server', 'Server error', 'Error reference and safe retry'],
  ['offline', 'Offline', 'Connectivity warning and supported offline tasks'],
  ['gps', 'Stale GPS', 'Last known location with timestamp'],
  ['perm', 'Permission denied', 'Explain restricted action'],
  ['pend', 'Pending approval', 'Approval owner and status'],
  ['sync', 'Synchronisation pending', 'Source system and event status'],
  ['dup', 'Duplicate scan', 'Audible or visual warning'],
  ['conc', 'Concurrent modification', 'Refresh or resolve version conflict'],
  ['part', 'Partial success', 'Successful and failed bulk-operation records'],
]
