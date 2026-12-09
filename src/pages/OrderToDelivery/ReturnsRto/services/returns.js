// Returns and RTO: authorisation, reverse pickup with doorstep QC, return QC, RTO decisions,
// reverse routing, receiving at the FC, WMS handover, refund eligibility and closure.
// Works on NETWORK.returns (shared with Delivery Management, Hub Operations and Manual dispatch).
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { NETWORK, RIDERS } from '@/data/network.js'
import { fo } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { RULE, rto, setSt, stnName } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { createOrder } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { route } from '@/pages/OrderToDelivery/RoutingEngine/services/routing.js'

const now = () => Date.now()
const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000

export const RET_R = ['Wrong size or fit', 'Wrong item delivered', 'Damaged in transit', 'Defective or not working', 'Not as described', 'No longer needed']
export const RVB = { 'Pickup scheduled': 'y', 'Out for pickup': 'y', 'Awaiting forward leg': 'b', 'Picked up': 'b', 'In transit to FC': 'b', 'Received at FC': 'g', 'Return closed': 'g', 'QC failed': 'r' }
export const RBINS = ['Restock', 'Refurbish', 'Damaged / scrap', 'Return to merchant']
export const QC_COND = ['Unused, sealed', 'Unused, opened', 'Used, good', 'Damaged', 'Wrong item']
export const RR_UI = { qc: {}, scan: {}, rvO: '', rvT: 'Return', rvR: RET_R[0] }
const SUP_ROLES = ['super_admin', 'national_ops_head', 'city_ops_manager', 'hub_manager', 'crew_supervisor']
export const canRtoEarly = (role) => SUP_ROLES.includes(role)

let rvSeq = 200
let rawbSeq = 600100
const rawbNo = () => `RZ${++rawbSeq}${rawbSeq % 7}`

// Fill fields that older return records (seed, Delivery Management) do not carry.
function norm(r) {
  if (r.rawb) return r
  const o = fo(r.ord)
  r.rawb = rawbNo()
  r.items ??= o ? o.items.map((i) => ({ ...i })) : []
  r.reason ??= RET_R[Math.floor(h01(r.id) * RET_R.length)]
  r.addr ??= o?.addr ?? ''
  r.pin ??= o?.pin ?? ''
  r.rider ??= ''
  r.fwd ??= ''
  r.ev ??= [{ t: r.t, note: `${r.type} requested by customer via OMS: ${r.reason}` }]
  return r
}
export const RV = () => NETWORK.returns.map(norm)
export const getRev = (id) => RV().find((r) => r.id === id)
export const itemOf = (r) => r.items[0]?.n ?? '—'

export function createRev(o, type, reason) {
  const r = norm({ id: `RV${++rvSeq}`, type, ord: o.id, awb: o.awb, stn: o.stn, fc: o.fc, ch: o.ch, cust: o.cust, addr: o.addr, pin: o.pin, items: o.items.map((i) => ({ ...i })), reason, t: now(), st: 'Pickup scheduled', rider: '', fwd: '' })
  r.ev = [{ t: now(), note: `${type} requested by customer via OMS: ${reason}` }]
  if (type !== 'Return') {
    const items = o.items.map((i) => ({ ...i, n: type === 'Exchange' ? `${i.n.replace(/ · .*$/, '')} · exchange variant` : i.n, sr: i.sr ? `SN${10000000 + Math.floor(Math.random() * 89999999)}` : '' }))
    const nf = createOrder({ ch: o.ch, src: 'OMS', fc: o.fc, stn: o.stn, pin: o.pin, addr: o.addr, name: o.cust, phone: o.phone, pay: 'Prepaid', opt: o.opt === 'Pickup point' ? 'Standard' : o.opt, items, item: items[0]?.n, val: o.val, wt: o.wt, via: `${type.toLowerCase()} for ${o.id}` })
    nf.kind = type
    nf.link = r.id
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

/* ---------- authorisation ---------- */
const NORET = /T-shirt|Innerwear|food|grocery|rice/i
export const isForward = (o) => !o.kind || o.kind === 'Forward'
let RREQ = null
export const requests = () =>
  (RREQ ??= NETWORK.orders.filter((o) => o.st === 'DEL' && o.pod && isForward(o) && o.ch !== 'B2B' && !NETWORK.returns.some((r) => r.ord === o.id)).slice(-5).map((o, i) => ({ id: `RA${3301 + i}`, o: o.id, reason: RET_R[i % RET_R.length], t: now() - (i + 1) * 36e5, st: 'Requested' })))
export function rEl(x) {
  const o = fo(x.o)
  if (!o || !o.pod) return [0, 'Not delivered']
  const d = (now() - o.pod.t) / 864e5
  if (d > 7) return [0, `Delivered ${Math.round(d)} days ago; window is 7 days`]
  if (o.items.some((i) => NORET.test(i.n)) && !/Damaged|Wrong item|Defective/.test(x.reason)) return [0, 'Item is not returnable for this reason']
  return [1, `Within 7-day window (day ${Math.max(1, Math.ceil(d))})`]
}
export function raOk(x, by) {
  if (!rEl(x)[0]) return null
  const r = createRev(fo(x.o), 'Return', x.reason)
  r.auth = { by, t: now() }
  x.st = 'Approved'
  x.rv = r.rawb
  bump()
  return r
}
export function raNo(x) {
  x.st = 'Rejected'
  bump()
}

/* ---------- reverse pickup ---------- */
export function assignPickup(r, rider) {
  r.rider = rider || RIDERS[r.stn][Math.floor(h01(r.id + 'r') * RIDERS[r.stn].length)]
  r.st = 'Out for pickup'
  r.slot ||= now() + 2 * 36e5
  ev(r, `Assigned to ${r.rider}`)
  bump()
}
export function pickedUp(r, note, qcDone) {
  r.st = 'Picked up'
  if (note) r.qcNote = note
  ev(r, qcDone ? 'Picked up · doorstep QC passed' : `Collected by ${r.rider}`)
  bump()
}
export function pickFail(r) {
  r.st = 'QC failed'
  ev(r, 'Doorstep QC failed · pickup cancelled, customer notified via OMS')
  bump()
}
export function shipToFc(r) {
  r.st = 'In transit to FC'
  ev(r, `Bagged on reverse manifest to ${r.fc}`)
  bump()
}
export function grnAtFc(r) {
  r.st = 'Received at FC'
  ev(r, `GRN at ${FCS[r.fc].name}${r.type === 'Return' ? '' : ' · restocked / sent for repair'}`)
  bump()
}

/* ---------- return QC ---------- */
export function qcGo(r, res, f, by) {
  const sr = r.items.find((i) => i.sr)
  if (res === 'Pass' && sr && f.sr && f.sr.trim().toUpperCase() !== sr.sr) return { err: 'Serial number does not match the order' }
  r.qc2 = { res, cond: f.cond, ph: f.ph, t: now(), by }
  r.qcNote = f.cond
  if (res === 'Fail') r.st = 'QC failed'
  ev(r, `Return QC ${res.toLowerCase()}: ${f.cond}`)
  bump()
  return { msg: `QC ${res.toLowerCase()}` }
}

/* ---------- RTO decisions ---------- */
export function rtoOk(o, user) {
  const early = (o.att || 1) < RULE.maxAtt && !/refus/i.test(o.ndr?.r || '')
  if (early && !canRtoEarly(user.role)) return { err: 'Returning before the attempt limit needs a supervisor or city operations' }
  rto(o, `RTO approved by ${user.name} after ${o.att || 1} attempts`)
  return { msg: `${o.awb} returning to origin; reverse ID R${o.awb}` }
}
export function rtoNo(o) {
  delete o.drs
  o.rider = ''
  setSt(o, 'DS', stnName(o.stn), 'Reattempt approved instead of RTO')
  bump()
}

/* ---------- routing ---------- */
export function revPath(stn, fc) {
  const a = STATIONS[stn].city
  const b = FCS[fc].city
  if (a === b) return { txt: 'Same city, direct to FC', hub: a }
  const p = route(a, b).p
  return { txt: p.join(' → '), hub: p[0] }
}

/* ---------- receiving and WMS handover ---------- */
export const HO = {} // RTO order id → received at FC
export const RRL = [] // receiving log
export const RHOL = [] // handover notes
function rtoReceived(o) {
  HO[o.id] = now()
  o.rtoRecv = now() // closure checks in Delivery Management read this
}
export function rrScan(v, by) {
  v = String(v || '').trim().toUpperCase()
  if (!v) return {}
  const r = RV().find((x) => x.rawb === v)
  const o = !r && fo(v)
  if (r) {
    if (!['Picked up', 'In transit to FC'].includes(r.st)) return { err: `${v} is ${r.st.toLowerCase()}, not expected here` }
    r.st = 'Received at FC'
    ev(r, 'Received at FC by return scan')
    RRL.push({ id: v, ty: r.type, cond: r.qcNote || 'As collected', q: r.items.reduce((a, i) => a + i.q, 0), by, t: now() })
    bump()
    return { ok: `${v} received · custody with FC` }
  }
  if (o && o.st === 'RTO') {
    if (HO[o.id]) return { err: `${v} already received` }
    rtoReceived(o)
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
  T.forEach((o) => {
    rtoReceived(o)
    o.ev.push({ t: now(), s: 'RTO', loc: FCS[o.fc].name, note: 'Handed over to FC with handover note · GRN posted to WMS' })
  })
  const id = `HO${700 + RHOL.length}`
  RHOL.push({ id, t: now(), n: R.length + T.length, to: [...new Set([...R.map((r) => r.fc), ...T.map((o) => o.fc)])].join(', ') })
  bump()
  return `${id}: ${R.length + T.length} items handed over`
}

/* ---------- refund eligibility and closure ---------- */
export const refundState = (r) => (r.qc2?.res === 'Fail' || r.st === 'QC failed' ? ['Not eligible', 'r'] : r.qc2?.res === 'Pass' ? ['Eligible', 'g'] : ['Waiting for QC', 'y'])
export function rfGo(r) {
  r.vlt = `VLT-RF-${880000 + +r.id.slice(2)}`
  ev(r, `Refund eligibility sent to OMS · Vault ${r.vlt}`)
  bump()
  return r.vlt
}
export function rcGo(r, d, by) {
  r.cl = { d, t: now(), by }
  if (r.st !== 'QC failed') r.st = 'Return closed'
  ev(r, `Closed · disposition ${d}`)
  bump()
}
