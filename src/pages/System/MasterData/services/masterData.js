// Master Data: one authoritative list per shared entity, read live from the stores other modules use.
// Changes to DMS-owned masters go through maker-checker; on approval they are applied to the live store,
// so a new PIN becomes serviceable for order validation, an SLA change applies to new orders, and a new
// failure reason appears in the rider app. Masters owned by Fleet, Finance, HRMS or Network planning are
// read-only copies here.
import { FULFILMENT_CENTRES as FCS, CITIES, STATIONS } from '@/config/scope.js'
import { LANES, SLA_H, VCAP, VCOST } from '@/data/network.js'
import { UI_STATE, bump } from '@/data/store.js'
import { audit } from '@/data/security.js'
import { NDR_R } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { COURSES } from '@/pages/WorkforceFleet/CrewManagement/services/crew.js'

const now = () => Date.now()
export const MD_UI = { k: 'hub', q: '' }
export const MD_AP = { on: 1 } // maker-checker for master data changes

// Local reference masters (DMS-owned, not yet read by other modules).
const LOCAL = {
  biz: [['BIZ', 'Delivez Biz', 'B2B dock and appointment delivery', 'Appointment, Dock delivery'], ['EXP', 'Delivez Express', 'E-commerce parcels', 'Standard, Express, Same day'], ['ONE', 'Delivez One', 'D2C brands', 'Scheduled slot, Open box'], ['NOW', 'Delivez Now', 'Hyperlocal in 2 hours', 'Same day'], ['MOVE', 'Delivez Move', 'Full truck load', 'Line-haul'], ['GO', 'Delivez Go', 'Two-wheeler on demand', 'Instant'], ['LOCAL', 'Delivez Local', 'Merchant pickups', 'Pickup, Bulk dispatch']],
  hol: [['2027-01-26', 'Republic Day', 'Hubs open, no doorstep delivery', 'No same day'], ['2027-03-04', 'Holi', 'Half day', 'No evening slots'], ['2027-08-15', 'Independence Day', 'Hubs open, no doorstep delivery', 'No same day'], ['2027-10-29', 'Diwali', 'Closed', 'All services paused'], ['2027-12-25', 'Christmas', 'Normal', '—']],
  pkg: [['PK-S', 'Small pouch', '25 × 18 × 10 cm', 'Apparel, accessories'], ['PK-M', 'Medium box', '32 × 24 × 12 cm', 'Shoes, electronics'], ['PK-L', 'Large box', '40 × 30 × 20 cm', 'Home goods'], ['PK-B2B', 'B2B carton', '60 × 40 × 40 cm', 'Bulk orders'], ['PK-CC', 'Insulated box', '40 × 30 × 30 cm', 'Cold chain']],
  cargo: [['CG-GEN', 'General', 'Standard', '—'], ['CG-FRG', 'Fragile', 'Top load only, no stacking', 'Air needs extra padding'], ['CG-HV', 'High value', 'Sealed bag, certified crew', 'Over ₹50,000'], ['CG-DG', 'Dangerous goods', 'DG-trained crew, labels', 'Road only'], ['CG-CC', 'Cold chain', '2–8 °C, logger', 'Max 24 h transit']],
  pod: [['POD-OTP', 'OTP', 'All deliveries', 'Yes'], ['POD-PH', 'Photo', 'COD over ₹5,000', 'Yes'], ['POD-SIG', 'Signature', 'Value over ₹10,000 and B2B', 'Yes'], ['POD-ID', 'Government ID', 'Age-restricted items', 'Yes'], ['POD-QC', 'Serial and condition check', 'Serialised electronics', 'Yes']],
  ntf: [['T01', 'Out for delivery', 'SMS, WhatsApp', 'Out for delivery today · English, Hindi'], ['T02', 'Delivery failed', 'SMS, WhatsApp', 'Reschedule link · English, Hindi'], ['T03', 'Delivered', 'WhatsApp', 'Delivered with POD photo · English'], ['T04', 'OTP', 'SMS', 'Delivery OTP · all languages']],
}
const pinRows = () => Object.entries(STATIONS).flatMap(([k, s]) => s.pins.map((p) => [p, k, UI_STATE.pinBlk[p] ? 'No' : 'Yes', UI_STATE.pinBlk[p] || '—']))

// [key, name, owner, columns, rows(), note on where it is used]
// column: { l, ty: 'text' | 'num' | 'pin' | 'sel' | 'date', opts, ro (read-only when editing), opt (may be blank) }
const T = (l, x = {}) => ({ l, ty: 'text', ...x })
export const MASTERS = [
  ['hub', 'Hub master', 'DMS', [T('Code', { ro: 1 }), T('Name'), T('Type', { ro: 1 }), T('City', { ro: 1 }), T('Area')], () => [...Object.entries(FCS).map(([k, v]) => [k, v.name, 'Fulfilment centre', CITIES[v.city], '—']), ...Object.entries(STATIONS).map(([k, v]) => [k, v.name, 'Delivery station', CITIES[v.city], v.area])], 'Header filters, every station and hub label', { add: false }],
  ['pin', 'Pincode master', 'DMS', [T('Pincode', { ty: 'pin', ro: 1 }), T('Station', { ty: 'sel', opts: () => Object.keys(STATIONS) }), T('Serviceable', { ty: 'sel', opts: () => ['Yes', 'No'] }), T('Suspension reason', { opt: 1 })], pinRows, 'Order validation, Create delivery and Network planning › Serviceability'],
  ['sla', 'SLA master', 'DMS', [T('Service', { ro: 1 }), T('Delivery promise (hours)', { ty: 'num' })], () => Object.entries(SLA_H).map(([k, h]) => [k, String(h)]), 'SLA date of every new order', { add: false }],
  ['rc', 'Reason code master', 'DMS', [T('Code', { ro: 1 }), T('Failed-delivery reason')], () => NDR_R.map((r, i) => [`N${String(i + 1).padStart(2, '0')}`, r]), 'Rider app failed-delivery reasons and NDR'],
  ['cor', 'Corridor master', 'Network planning', [T('Code'), T('From'), T('To')], () => LANES.map(([a, b]) => [`${a}-${b}`, CITIES[a], CITIES[b]]), 'Line-haul trips'],
  ['veh', 'Vehicle class master', 'Fleet', [T('Class'), T('Capacity (kg)', { ty: 'num' }), T('Cost per km (₹)', { ty: 'num' })], () => Object.keys(VCAP).map((v) => [v, String(VCAP[v]), String(VCOST[v] ?? '—')]), 'Vehicle suggestion, trip cost'],
  ['skill', 'Crew skill master', 'HRMS', [T('Code'), T('Course')], () => COURSES.map(([k, n]) => [k.toUpperCase(), n]), 'Crew training and sensitive cargo'],
  ['biz', 'Business master', 'DMS', [T('Code', { ro: 1 }), T('Business'), T('Operating rules'), T('Enabled services')], () => LOCAL.biz, 'Reference'],
  ['hol', 'Holiday calendar', 'DMS', [T('Date', { ty: 'date', ro: 1 }), T('Holiday'), T('Operating days'), T('Service restrictions')], () => LOCAL.hol, 'Reference'],
  ['pkg', 'Package master', 'DMS', [T('Code', { ro: 1 }), T('Type'), T('Dimensions'), T('Use')], () => LOCAL.pkg, 'Reference'],
  ['cargo', 'Cargo master', 'DMS', [T('Code', { ro: 1 }), T('Category'), T('Handling'), T('Restrictions')], () => LOCAL.cargo, 'Reference'],
  ['pod', 'POD master', 'DMS', [T('Code', { ro: 1 }), T('Evidence'), T('Applies to'), T('Mandatory', { ty: 'sel', opts: () => ['Yes', 'No'] })], () => LOCAL.pod, 'Reference'],
  ['ntf', 'Notification master', 'DMS', [T('Code', { ro: 1 }), T('Trigger'), T('Channel'), T('Template · language')], () => LOCAL.ntf, 'Reference'],
]
export const mOf = (k) => MASTERS.find((m) => m[0] === k) ?? MASTERS[0]
export const rowsOf = (k) => mOf(k)[4]().map((r) => r.map(String))
export const canEdit = (k) => mOf(k)[2] === 'DMS'
export const canAdd = (k) => canEdit(k) && mOf(k)[6]?.add !== false

/* ---------- validation ---------- */
export function check(k, row, op, base) {
  const [, , , cols] = mOf(k)
  for (let j = 0; j < cols.length; j++) {
    const c = cols[j]
    const v = row[j]
    if (!v && !c.opt) return `${c.l} is required`
    if (c.ty === 'pin' && !/^\d{6}$/.test(v)) return `${c.l} must be 6 digits`
    if (c.ty === 'num' && !(+v > 0 && +v <= 1000)) return `${c.l} must be a number between 1 and 1000`
    if (c.ty === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return `${c.l} must be a date (yyyy-mm-dd)`
    if (c.ty === 'sel' && !c.opts().includes(v)) return `${c.l} must be one of ${c.opts().join(', ')}`
  }
  const R = rowsOf(k)
  if (op === 'add' && R.some((r) => r[0].toLowerCase() === row[0].toLowerCase())) return `${row[0]} already exists: duplicates are not allowed`
  if (k === 'pin' && row[2] === 'No' && !row[3]) return 'Give the reason the PIN is suspended'
  if (k === 'rc' && R.some((r) => r[1].toLowerCase() === row[1].toLowerCase() && r[0] !== row[0])) return `"${row[1]}" already exists`
  if (op === 'edit') {
    const cur = R.find((r) => r[0] === row[0])
    if (!cur) return `${row[0]} no longer exists`
    if (base && cur.join('|') !== base.join('|')) return `${row[0]} changed after this request was raised · reject it and raise a new one`
    if (cur.join('|') === row.join('|')) return 'Nothing changed'
  }
  return null
}
// Next free code for masters that number their rows.
export const nextCode = (k) => (k === 'rc' ? `N${String(NDR_R.length + 1).padStart(2, '0')}` : '')

/* ---------- applying a change to the live store ---------- */
function apply(k, op, row) {
  if (k === 'hub') {
    const s = STATIONS[row[0]]
    if (s) {
      s.name = row[1]
      s.area = row[4]
    } else if (FCS[row[0]]) FCS[row[0]].name = row[1]
  } else if (k === 'pin') {
    const [p, stn, sv, why] = row
    Object.values(STATIONS).forEach((s) => (s.pins = s.pins.filter((x) => x !== p)))
    STATIONS[stn].pins.push(p)
    if (sv === 'No') UI_STATE.pinBlk[p] = why
    else delete UI_STATE.pinBlk[p]
  } else if (k === 'sla') SLA_H[row[0]] = +row[1]
  else if (k === 'rc') {
    const i = +row[0].slice(1) - 1
    if (op === 'add') NDR_R.push(row[1])
    else NDR_R[i] = row[1]
  } else if (LOCAL[k]) {
    const L = LOCAL[k]
    const i = L.findIndex((r) => r[0] === row[0])
    if (op === 'add') L.push(row)
    else L[i] = row
  }
}

/* ---------- change requests ---------- */
export const MDQ = [] // { id, k, op, row, base, by, t, st, ck, ct, why }
let seq = 300
export const pendingFor = (k, code) => MDQ.find((q) => q.st === 'Pending' && q.k === k && q.row[0] === code)
export function save(k, op, row, by) {
  if (!canEdit(k)) return { err: `${mOf(k)[1]} is owned by ${mOf(k)[2]} · change it there` }
  if (op === 'add' && !canAdd(k)) return { err: 'New records come from Network planning' }
  row = row.map((v) => String(v ?? '').trim())
  const base = op === 'edit' ? rowsOf(k).find((r) => r[0] === row[0]) : null
  const e = check(k, row, op, base)
  if (e) return { err: e }
  if (pendingFor(k, row[0])) return { err: `${row[0]} already has a change waiting for approval` }
  const name = mOf(k)[1]
  if (!MD_AP.on) {
    apply(k, op, row)
    audit(by, `${op === 'add' ? 'Added' : 'Edited'} ${name} record`, row[0], 'Master data', 'Done', base ? base.join(' · ') : '—', row.join(' · '))
    bump()
    return { msg: 'Saved' }
  }
  const id = `MDC-${++seq}`
  MDQ.push({ id, k, op, row, base, by, t: now(), st: 'Pending' })
  audit(by, `Requested ${op === 'add' ? 'new' : 'change to'} ${name} record`, row[0], 'Master data', 'Done', base ? base.join(' · ') : '—', row.join(' · '))
  bump()
  return { msg: `${id} sent for approval · another person must approve it` }
}
export function approve(q, by) {
  if (q.st !== 'Pending') return { err: 'Already decided' }
  if (q.by === by) return { err: 'You cannot approve your own change' }
  const e = check(q.k, q.row, q.op, q.base)
  if (e) return { err: e }
  apply(q.k, q.op, q.row)
  q.st = 'Approved'
  q.ck = by
  q.ct = now()
  audit(by, `Approved ${mOf(q.k)[1]} change`, q.row[0], 'Master data', 'Done', q.base ? q.base.join(' · ') : '—', q.row.join(' · '))
  bump()
  return { msg: `${q.id} approved · live from now` }
}
export function reject(q, by, why) {
  if (q.st !== 'Pending') return { err: 'Already decided' }
  const self = q.by === by
  if (!self && !why?.trim()) return { err: 'Give a reason for rejecting' }
  q.st = self ? 'Withdrawn' : 'Rejected'
  q.ck = by
  q.ct = now()
  q.why = why?.trim() || ''
  audit(by, `${q.st} ${mOf(q.k)[1]} change`, q.row[0], 'Master data')
  bump()
  return { msg: self ? 'Request withdrawn' : 'Rejected · maker informed' }
}
export function setAp(on, by, role) {
  if (role !== 'super_admin') return { err: 'Only a super administrator can change the approval policy' }
  MD_AP.on = on ? 1 : 0
  audit(by, 'Master data maker-checker changed', '', 'Master data', 'Done', on ? 'Off' : 'On', on ? 'On' : 'Off')
  bump()
  return { msg: `Maker-checker ${on ? 'on' : 'off'} for master data` }
}

/* ---------- export ---------- */
export const toCsv = (k) => {
  const q = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  return [mOf(k)[3].map((c) => c.l), ...rowsOf(k)].map((r) => r.map(q).join(',')).join('\n')
}
