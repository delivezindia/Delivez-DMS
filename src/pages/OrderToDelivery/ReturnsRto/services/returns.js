// Returns and RTO: authorisation, reverse pickup with doorstep QC, return QC, RTO decisions,
// reverse routing, receiving at the FC, WMS handover, refund eligibility and closure.
// Works on NETWORK.returns (the artifact's S.rev, shared with Delivery Management, Hub Operations,
// Manual dispatch, Labels & documents and COD & Finance). Dummy, in-memory; replace with API calls later.
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { RIDERS, SEED_SEQ, SLOTS } from '@/data/network.js'
import { NETWORK } from '@/data/network.js'
import { fo } from '@/data/hub.js'
import { UI_STATE, bump } from '@/data/store.js'
import { CFG } from '@/data/admin.js'
import { audit } from '@/data/security.js'
import { RULE, rto, setSt, stnName } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { createOrder } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { route } from '@/pages/OrderToDelivery/RoutingEngine/services/routing.js'
import { OUTBOX } from '@/pages/FinanceCustomers/CustomerExperience/services/cx.js'

const now = () => Date.now()
const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1))
const pick = (a) => a[Math.floor(Math.random() * a.length)]

export const RET_R = ['Wrong size or fit', 'Wrong item delivered', 'Damaged in transit', 'Defective or not working', 'Not as described', 'No longer needed']
export const RVB = { 'Pickup scheduled': 'y', 'Out for pickup': 'y', 'Awaiting forward leg': 'b', 'Picked up': 'b', 'In transit to FC': 'b', 'Received at FC': 'g', 'QC failed': 'r', Cancelled: 'r' }
export const RBINS = ['Restock', 'Refurbish', 'Damaged / scrap', 'Return to merchant']
export const QC_COND = ['Unused, sealed', 'Unused, opened', 'Used, good', 'Damaged', 'Wrong item']
// Screen state kept between visits (artifact S.ui): return QC forms, receiving scan result, new-request form.
export const RR_UI = { qc: {}, rrz: {}, rvO: '', rvT: 'Return', rvR: RET_R[0] }
// Artifact rtoOk: before the attempt limit (and without a refusal) only the network admin, city operations
// or a station manager may return a shipment to origin; for anyone else the button does nothing.
const RTO_EARLY = ['super_admin', 'national_ops_head', 'city_ops_manager', 'hub_manager']

// Every return record; screens narrow it to the header scope through useNetwork().returns (artifact RV()).
export const RV = () => NETWORK.returns
export const getRev = (id) => NETWORK.returns.find((r) => r.id === id)
export const itemOf = (r) => r.items[0]?.n ?? ''
// An RTO is received at the FC once it is scanned in, handed over or received at the hub returns desk (artifact S.ho).
export const rtoIn = (o) => !!o.rtoRecv

let rvSeq = SEED_SEQ.rv // next reverse id continues the artifact seed (RV126)
const awbNo = () => {
  const n = ++UI_STATE.seq.awb
  return `${CFG.awb || 'DZ'}${n}${n % 7}`
}
// Exchange / replacement: the new item ships first as its own forward order (artifact newOrder, pushed from OMS).
function newItemOrder(o, type, r) {
  const items = o.items.map((i) => ({ ...i, n: type === 'Exchange' ? `${i.n.replace(/ · .*$/, '')} · exchange variant` : i.n, sr: i.sr ? `SN${ri(10000000, 99999999)}` : '' }))
  const opt = o.opt === 'Pickup point' ? 'Standard' : o.opt
  const n = createOrder({ ch: o.ch, src: 'OMS', fc: o.fc, stn: o.stn, pin: o.pin, addr: o.addr, name: o.cust, phone: o.phone, items, pay: 'Prepaid', opt, validate: false, slot: opt === 'Scheduled slot' ? pick(SLOTS) : opt === 'Appointment' ? pick(['10:30 dock slot', '14:00 dock slot']) : '' })
  n.val = items.reduce((a, i) => a + i.q * i.p, 0)
  n.wt = Math.max(0.3, +items.reduce((a, i) => a + i.q * (i.w ?? 0), 0).toFixed(1))
  n.item = items.map((i) => (i.q > 1 ? `${i.n} × ${i.q}` : i.n)).join(', ')
  n.ref = `SO-${ri(100000, 999999)}`
  n.pcs = 1
  n.dims = pick(['25×18×10', '32×24×12', '40×30×20', '20×15×8'])
  n.ob = opt === 'Open box' || Math.random() < 0.12
  n.kind = type
  n.link = r.id
  n.ev[0].note = `Order pushed from OMS (${o.ch})`
  return n
}
export function createRev(o, type, reason) {
  const r = {
    id: `RV${++rvSeq}`, type, ord: o.id, awb: o.awb, rawb: awbNo(), stn: o.stn, fc: o.fc, ch: o.ch, cust: o.cust, addr: o.addr, city: STATIONS[o.stn].cn, pin: o.pin,
    items: o.items.map((i) => ({ ...i })), reason, t: now(), st: 'Pickup scheduled', rider: '', fwd: '', ev: [{ t: now(), note: `${type} requested by customer via OMS: ${reason}` }],
  }
  if (type !== 'Return') {
    const nf = newItemOrder(o, type, r)
    r.fwd = nf.id
    r.st = 'Awaiting forward leg'
    r.ev.push({ t: now(), note: `New item order ${nf.id} created; old item will be collected when it is delivered` })
  }
  NETWORK.returns.push(r)
  bump()
  return r
}
export const qcList = (r) => {
  const L = ['Item matches order (SKU, colour, size)', 'Brand tags and labels intact', 'Unused, no stains, odour or damage', 'All accessories and freebies present', 'Original packaging available']
  if (r.type === 'Replacement') L.splice(2, 1, 'Defect matches customer claim')
  r.items.filter((i) => i.sr).forEach((i) => L.push(`Serial matches ${i.sr}`))
  return L
}
export const rStage = (r) =>
  r.cl ? 'Closed'
  : ['Pickup scheduled', 'Out for pickup', 'Awaiting forward leg'].includes(r.st) ? 'Approved'
  : r.st === 'Picked up' ? 'Collected'
  : r.st === 'In transit to FC' ? 'In transit'
  : ['Received at FC', 'Return closed', 'QC failed'].includes(r.st) ? 'Received' : 'Approved'
export const binSug = (x) => (x.st === 'RTO' ? 'Restock' : /Damaged/.test(x.reason || '') ? 'Damaged / scrap' : /Defective/.test(x.reason || '') ? 'Refurbish' : /Wrong item|Not as described/.test(x.reason || '') ? 'Return to merchant' : 'Restock')
const ev = (r, note) => r.ev.push({ t: now(), note })
// Artifact pgWrap: each Returns & RTO action is written to the audit log with the button pressed.
const aud = (by, btn, tg, v) => audit(by, btn, tg, v)

/* ---------- Returns and exchanges (doorstep flow) ---------- */
export function revAssign(r) {
  r.rider = pick(RIDERS[r.stn])
  r.st = 'Out for pickup'
  ev(r, `Assigned to ${r.rider}`)
  bump()
}
export function revOk(r, note) {
  r.st = 'Picked up'
  r.qcNote = note
  ev(r, 'Picked up · doorstep QC passed')
  bump()
}
export function revFail(r) {
  r.st = 'QC failed'
  ev(r, 'Doorstep QC failed · pickup cancelled, customer notified via OMS')
  bump()
}
export function revShip(r) {
  r.st = 'In transit to FC'
  ev(r, `Bagged on reverse manifest to ${r.fc}`)
  bump()
}
export function revGrn(r) {
  r.st = 'Received at FC'
  ev(r, `GRN at ${FCS[r.fc].name}${r.type === 'Return' ? ' · refund triggered in OMS' : ' · restocked / sent for repair'}`)
  bump()
}

/* ---------- authorisation ---------- */
// Return requests from OMS: the last five delivered forward orders (not B2B) with no return yet, taken the
// first time a Returns & RTO screen needs them (artifact RREQ). Not narrowed by the header scope.
const NORET = /T-shirt|Innerwear|food|grocery/i
export const isForward = (o) => !o.kind || o.kind === 'Forward'
let RREQ = null
export const requests = () =>
  (RREQ ??= NETWORK.orders.filter((o) => o.st === 'DEL' && isForward(o) && o.ch !== 'B2B' && !NETWORK.returns.some((r) => r.ord === o.id)).slice(-5).map((o, i) => ({ id: `RA${3301 + i}`, o: o.id, reason: RET_R[i % RET_R.length], t: now() - (i + 1) * 36e5, st: 'Requested' })))
export function rEl(x) {
  const o = fo(x.o)
  if (!o || !o.pod) return [0, 'Not delivered']
  // One return per order: another request or Initiate return may already have raised it.
  if (NETWORK.returns.some((r) => r.ord === o.id && r.rawb !== x.rv)) return [0, 'Return already raised']
  const d = (now() - o.pod.t) / 864e5
  if (d > 7) return [0, `Delivered ${Math.round(d)} days ago; window is 7 days`]
  if (o.items.some((i) => NORET.test(i.n)) && !/Damaged|Wrong item|Defective/.test(x.reason)) return [0, 'Item is not returnable for this reason']
  return [1, `Within 7-day window (day ${Math.max(1, Math.ceil(d))})`]
}
export function raOk(x, by) {
  if (x.st !== 'Requested' || !rEl(x)[0]) return null
  const r = createRev(fo(x.o), 'Return', x.reason)
  r.auth = { by, t: now() }
  x.st = 'Approved'
  x.rv = r.rawb
  aud(by, 'Approve', x.id, 'Return authorisation')
  bump()
  return r
}
export function raNo(x, by) {
  x.st = 'Rejected'
  aud(by, 'Reject', x.id, 'Return authorisation')
  bump()
}

/* ---------- reverse pickup ---------- */
export function assignPickup(r, rider) {
  r.rider = rider
  r.st = 'Out for pickup'
  r.slot ||= now() + 2 * 36e5
  ev(r, `Assigned to ${rider}`)
  bump()
}
export function pickedUp(r, by) {
  r.st = 'Picked up'
  ev(r, `Collected by ${r.rider}`)
  aud(by, 'Collected', r.id, 'Reverse pickup')
  bump()
}

/* ---------- return QC ---------- */
export function qcGo(r, res, f, by) {
  const sr = r.items.find((i) => i.sr)
  if (sr && f.sr && f.sr.trim().toUpperCase() !== sr.sr && res === 'Pass') return { err: 'Serial number does not match the order' }
  r.qc2 = { res, cond: f.cond, ph: f.ph, t: now(), by }
  r.qcNote = f.cond
  if (res === 'Fail') r.st = 'QC failed'
  ev(r, `Return QC ${res.toLowerCase()}: ${f.cond}`)
  aud(by, res, r.id, 'Return quality check')
  bump()
  return { msg: `QC ${res.toLowerCase()}` }
}

/* ---------- RTO decisions ---------- */
// Returns null when the role may not return this shipment early (the artifact ignores the click).
export function rtoOk(o, user) {
  const early = (o.att || 1) < RULE.maxAtt && !/refus/i.test(o.ndr?.r || '')
  if (early && !RTO_EARLY.includes(user.role)) {
    aud(user.name, 'Approve RTO', o.id, 'RTO approval')
    return null
  }
  rto(o, `RTO approved by ${user.name} after ${o.att || 1} attempts`)
  aud(user.name, 'Approve RTO', o.id, 'RTO approval')
  return { msg: `${o.awb} returning to origin; reverse ID R${o.awb}` }
}
export function rtoNo(o, by) {
  setSt(o, 'DS', stnName(o.stn), 'Reattempt approved instead of RTO')
  delete o.drs
  o.rider = ''
  aud(by, 'Reattempt', o.id, 'RTO approval')
  bump()
}

/* ---------- routing ---------- */
// Path from the return's station city to its FC's city; the first hub on a multi-city path is the reverse hub.
export function revPath(stn, fc) {
  const a = STATIONS[stn].city
  const b = FCS[fc].city
  const p = a === b ? [a] : route(a, b).p
  return p.length > 1 ? { txt: p.join(' → '), hub: p[0] } : { txt: 'Same city, direct to FC', hub: '' }
}

/* ---------- receiving and WMS handover ---------- */
export const RRL = [] // receiving log (artifact S.rrl)
export const RHOL = [] // handover notes (artifact S.rhol)
// Scan at the FC (artifact rrScanDo). Any return or RTO in the network can be scanned, not only those in scope.
export function rrScan(v, by, viaBtn) {
  v = String(v || '').trim().toUpperCase()
  if (!v) return {}
  if (viaBtn) aud(by, v, v, 'Return receiving')
  const r = NETWORK.returns.find((x) => x.rawb === v)
  // Artifact fo(): order id, AWB or a package barcode (AWB-n).
  const o = !r && NETWORK.orders.find((x) => x.id === v || x.awb === v || (x.awb && v.startsWith(`${x.awb}-`)))
  if (r) {
    if (!['Picked up', 'In transit to FC'].includes(r.st)) return { err: `${v} is ${r.st.toLowerCase()}, not expected here` }
    r.st = 'Received at FC'
    ev(r, 'Received at FC by return scan')
    RRL.push({ id: v, ty: r.type, cond: r.qcNote || 'As collected', q: r.items.reduce((a, i) => a + i.q, 0), by, t: now() })
    bump()
    return { ok: `${v} received · custody with FC` }
  }
  if (o && o.st === 'RTO') {
    if (o.rtoRecv) return { err: `${v} already received` }
    o.rtoRecv = now()
    setSt(o, 'RTO', FCS[o.fc].name, 'RTO received at FC')
    RRL.push({ id: v, ty: 'RTO', cond: 'Sealed', q: o.pcs, by, t: now() })
    bump()
    return { ok: `${v} RTO received` }
  }
  return { err: `${v} is not an expected return` }
}
export function whGo(R, T) {
  R.forEach((r) => {
    r.st = 'Received at FC'
    ev(r, 'Handed over to FC with handover note · GRN posted to WMS')
  })
  T.forEach((o) => (o.rtoRecv = now()))
  const id = `HO${700 + RHOL.length}`
  RHOL.push({ id, t: now(), n: R.length + T.length, to: [...new Set([...R.map((r) => r.fc), ...T.map((o) => o.fc)])].join(', ') })
  bump()
  return `${id}: ${R.length + T.length} items handed over`
}

/* ---------- refund eligibility and closure ---------- */
// QC result as Financial reconciliation reads it: the return QC result, Pass once the WMS closed the return.
export const finQc = (r) => (r.qc2 ? r.qc2.res : r.st === 'Return closed' ? 'Pass' : 'Pending')
export function rfGo(r, by) {
  r.vlt = `VLT-RF-${880000 + +r.id.slice(2)}`
  ev(r, `Refund eligibility sent to OMS · Vault ${r.vlt}`)
  OUTBOX.push({ t: now(), msg: 'Refund eligible', ref: r.ord, d: r.vlt })
  aud(by, 'Send to OMS', r.id, 'Financial reconciliation')
  bump()
  return r.vlt
}
export function rcGo(r, d, by) {
  r.cl = { d, t: now(), by }
  if (r.st !== 'QC failed') r.st = 'Return closed'
  ev(r, `Closed · disposition ${d}`)
  aud(by, 'Close', r.id, 'Return closure')
  bump()
}
