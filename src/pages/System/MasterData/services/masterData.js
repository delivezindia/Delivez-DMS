// Master Data: one authoritative list per shared entity. Each master keeps its own copy of records,
// built once from the network data; changes to DMS-owned masters go through maker-checker when it is on.
// Masters owned by Fleet, Finance or HRMS are read-only copies here.
import { FULFILMENT_CENTRES as FCS, CITIES, STATIONS } from '@/config/scope.js'
import { LANES, NETWORK, VCAP, hubDist } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { audit } from '@/data/security.js'
import { SVX } from '@/pages/BusinessServices/SpecializedServices/services/specialized.js'

const now = () => Date.now()
const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
export const MD_UI = { k: 'hub', q: '' }
export const MD_AP = { on: 1 } // maker-checker for master data changes (Administration › Approval policies)

const dims = (k) => (k.includes('32') ? '32 × 8 × 8 ft' : k.includes('24') ? '24 × 8 × 8 ft' : k.includes('20') ? '20 × 7 × 7 ft' : k.includes('17') ? '17 × 6 × 6 ft' : k.includes('14') ? '14 × 6 × 6 ft' : '8 × 5 × 5 ft')

// [key, name, owner, columns, rows(orders)]
export const MASTERS = [
  ['biz', 'Business master', 'DMS', ['Code', 'Business', 'Operating rules', 'Enabled services'], () => [['BIZ', 'Delivez Biz', 'B2B, scheduled pickups, e-way bill above ₹50,000', 'Courier, PTL, FTL'], ['EXP', 'Delivez Express', 'E-commerce, COD allowed', 'Same day, next day'], ['ONE', 'Delivez One', 'Consumer courier', 'Documents, parcels'], ['NOW', 'Delivez Now', 'Minutes delivery, no hub scans', 'Food, pharmacy, shops'], ['MOVE', 'Delivez Move', 'Survey before quote', 'Home and office moves'], ['GO', 'Delivez Go', 'On-demand vehicle hire', 'Mini-truck, tempo, truck'], ['LOCAL', 'Delivez Local', 'Merchant branches', 'Local B2B and B2C']]],
  ['svc', 'Service master', 'DMS', ['Code', 'Service', 'Workflow', 'Requirements'], () => Object.entries(SVX).map(([k, v]) => [k.toUpperCase(), v.n, `${v.steps.length} steps`, v.d])],
  ['hub', 'Hub master', 'DMS', ['Code', 'Hub', 'Hierarchy', 'Facility capabilities'], () => [...Object.entries(FCS).map(([k, v]) => [k, v.name, `Fulfilment centre · ${CITIES[v.city]}`, 'Storage, packing, outbound docks']), ...Object.entries(STATIONS).map(([k, v]) => [k, v.name, `Delivery station · ${CITIES[v.city]}`, 'Sorting, last mile, COD'])]],
  ['zone', 'Zone master', 'DMS', ['Code', 'Zone', 'Hub', 'Boundary'], () => Object.entries(STATIONS).map(([k, v], i) => [`Z-${k}`, `${v.name} zone`, k, `${3 + (i % 4)} km radius polygon`])],
  ['pin', 'Pincode master', 'DMS', ['Pincode', 'Hub', 'Serviceable', 'Restrictions'], (orders) => [...new Set(orders.map((o) => `${o.pin}|${o.stn}`))].slice(0, 40).map((x) => { const [p, k] = x.split('|'); return [p, k, 'Yes', h01(p) < 0.1 ? 'No COD' : h01(p) > 0.92 ? 'Day time only' : '—'] })],
  ['cor', 'Corridor master', 'DMS', ['Code', 'From', 'To', 'Transport modes'], () => LANES.map(([a, b]) => [`${a}-${b}`, CITIES[a], CITIES[b], hubDist(a, b) > 1200 ? 'Road, air' : 'Road'])],
  ['route', 'Route master', 'DMS', ['Code', 'Route', 'Stops', 'Schedule'], () => Object.keys(STATIONS).slice(0, 8).map((k, i) => [`MR-${101 + i}`, `${STATIONS[k].name} milk run`, 3 + (i % 4), 'Mon–Sat 07:00'])],
  ['veh', 'Vehicle master', 'Fleet', ['Class', 'Dimensions', 'Capacity (kg)', 'Fuel'], () => Object.entries(VCAP).map(([k, c]) => [k, dims(k), c, 'Diesel'])],
  ['skill', 'Crew skill master', 'HRMS', ['Code', 'Skill', 'Training', 'Certification'], () => [['SK-DG', 'Dangerous goods handling', '8 h classroom', 'DG certificate, 2-year validity'], ['SK-CC', 'Cold chain', '4 h', 'Internal, yearly'], ['SK-HV', 'High-value custody', '2 h', 'Background check'], ['SK-FL', 'Forklift', '16 h', 'Licence'], ['SK-EV', 'EV safe charging', '1 h', 'Internal']]],
  ['sla', 'SLA master', 'DMS', ['Code', 'Service', 'Pickup deadline', 'Delivery timeline', 'Escalation'], () => [['SLA-EXP-SD', 'Express same day', '12:00 cut-off', 'By 21:00', 'City ops at 2 h before breach'], ['SLA-EXP-ND', 'Express next day', '18:00 cut-off', 'Next day 21:00', 'Dispatcher at 4 h'], ['SLA-BIZ', 'Biz B2B', '16:00', 'Per lane TAT', 'Account manager'], ['SLA-NOW', 'Now', '—', '45 minutes', 'Supervisor at 30 min'], ['SLA-ONE', 'One', '15:00', 'Next day', 'Dispatcher']]],
  ['hol', 'Holiday calendar', 'HRMS', ['Date', 'Holiday', 'Operating days', 'Service restrictions'], () => [['26 Jan', 'Republic Day', 'Closed for B2B', 'Now and Express run'], ['14 Mar', 'Holi', 'Open', 'No pickups in North after 12:00'], ['15 Aug', 'Independence Day', 'Closed for B2B', 'Now and Express run'], ['2 Oct', 'Gandhi Jayanti', 'Closed for B2B', 'Now runs'], ['1 Nov', 'Karnataka Rajyotsava', 'Bengaluru closed for B2B', 'Bengaluru only']]],
  ['pkg', 'Package master', 'DMS', ['Code', 'Type', 'Dimensions', 'Use'], () => [['BX-S', 'Box small', '20 × 15 × 10 cm', 'Parcels'], ['BX-M', 'Box medium', '35 × 25 × 20 cm', 'Parcels'], ['BG-C', 'Courier bag', '70 × 90 cm', 'Bagging'], ['CT-R', 'Reefer container', '60 × 40 × 40 cm', 'Cold chain'], ['PLT', 'Pallet', '120 × 100 cm', 'Line-haul']]],
  ['cargo', 'Cargo master', 'DMS', ['Code', 'Category', 'Handling', 'Restrictions'], () => [['GEN', 'General', 'Standard', '—'], ['FRG', 'Fragile', 'Top load, no stacking', 'No two-wheeler above 5 kg'], ['DG', 'Dangerous goods', 'Segregated', 'Not with food or pharma'], ['PH', 'Pharma', '2–8 °C', 'Not with DG'], ['HV', 'High value', 'Sealed bag, custody signatures', 'No overnight hub storage']]],
  ['pod', 'POD master', 'DMS', ['Code', 'Evidence', 'Applies to', 'Mandatory'], () => [['OTP', 'One-time password', 'COD, high value', 'Yes'], ['PHO', 'Photo', 'All', 'Yes'], ['SIG', 'Signature', 'B2B', 'Yes'], ['GEO', 'GPS within 200 m', 'All', 'Yes'], ['ID', 'ID check', 'Pharma, high value', 'Configurable']]],
  ['rc', 'Reason code master', 'DMS', ['Code', 'Type', 'Reason', 'Customer facing'], () => [['N01', 'NDR', 'Customer not available', 'Yes'], ['N02', 'NDR', 'Address incomplete', 'Yes'], ['N03', 'NDR', 'Refused by customer', 'Yes'], ['R01', 'Return', 'Damaged in transit', 'Yes'], ['C01', 'Cancellation', 'Cancelled by merchant', 'Yes'], ['E01', 'Exception', 'Shipment damaged at hub', 'No']]],
  ['cost', 'Cost master', 'Finance', ['Code', 'Parameter', 'Value', 'Approved by'], () => [['C-DSL', 'Diesel price', '₹92 per litre', 'Finance'], ['C-RKM', 'Rider cost per km', '₹4.5', 'Finance'], ['C-HUB', 'Hub handling per shipment', '₹6', 'Finance'], ['C-EV', 'EV charging per kWh', '₹9', 'Finance']]],
  ['ntf', 'Notification master', 'DMS', ['Code', 'Trigger', 'Channel', 'Template · language'], () => [['T01', 'Out for delivery', 'SMS, WhatsApp', 'OFD_v3 · English, Hindi, Kannada'], ['T02', 'Delivery failed', 'WhatsApp', 'NDR_v2 · English, Hindi'], ['T03', 'Delivered', 'SMS', 'DEL_v4 · English'], ['T04', 'Pickup scheduled', 'Email', 'PKP_v1 · English']]],
]
export const mOf = (k) => MASTERS.find((m) => m[0] === k) ?? MASTERS.find((m) => m[0] === 'hub')
// Records of a master, built on first use and then kept (the pincode master reads the orders in scope then).
const MD = {}
export const rowsOf = (k, orders = NETWORK.orders) => {
  const m = mOf(k)
  if (!MD[m[0]]) MD[m[0]] = m[4](orders).map((r) => r.map(String))
  return MD[m[0]]
}
export const canEdit = (k) => mOf(k)[2] === 'DMS'

/* ---------- change requests ---------- */
export const MDQ = [] // { k, op, i, row, by, t, st, ap }
export function save(k, i, row, by) {
  const [, name, , cols] = mOf(k)
  row = row.map((v) => String(v ?? '').trim())
  if (!row[0]) return { err: `${cols[0]} is required` }
  if (row.some((v) => !v)) return { err: 'Fill in every field' }
  const R = rowsOf(k)
  if (i < 0 && R.some((r) => r[0].toLowerCase() === row[0].toLowerCase())) return { err: `${row[0]} already exists: duplicates are not allowed` }
  if (i < 0 && R.some((r) => r[1] && r[1].toLowerCase() === row[1].toLowerCase())) return { err: `A record named “${row[1]}” already exists` }
  const before = i < 0 ? '—' : R[i].join(' · ')
  let msg
  if (MD_AP.on) {
    MDQ.push({ k, op: i < 0 ? 'add' : 'edit', i, row, by, t: now(), st: 'Pending' })
    msg = 'Sent for approval'
  } else {
    if (i < 0) R.push(row)
    else R[i] = row
    msg = 'Saved'
  }
  audit(by, `${i < 0 ? 'Added' : 'Edited'} ${name} record`, row[0], 'Master data', 'Done', before, row.join(' · '))
  bump()
  return { msg }
}
export function approve(p, by) {
  if (p.by === by) return { err: 'You cannot approve your own change. Switch role.' }
  const R = rowsOf(p.k)
  if (p.op === 'add') R.push(p.row)
  else R[p.i] = p.row
  p.st = 'Approved'
  p.ap = by
  bump()
  return { msg: 'Change approved' }
}
export function reject(p) {
  p.st = 'Rejected'
  bump()
  return {}
}
export function setAp(on, by, role) {
  if (role !== 'super_admin') return { err: 'Only a super administrator can change the approval policy' }
  MD_AP.on = on ? 1 : 0
  audit(by, 'Master data maker-checker changed', '', 'Master data', 'Done', on ? 'Off' : 'On', on ? 'On' : 'Off')
  bump()
  return { msg: `Maker-checker ${on ? 'on' : 'off'} for master data` }
}
