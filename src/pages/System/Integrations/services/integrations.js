// Integrations: message logs, failed transactions, replay, reconciliation, credentials and the
// WMS, OMS, crew, finance and merchant adapters (artifact sections "WMS and OMS integration", 41–44).
// Message logs (artifact S.ix):
//  · IX.o — updates sent to OMS. The fresh-load log is ixSeed.json (the artifact's own, times relative
//    to the first order); after that every status change any module makes is reported (artifact omsPush
//    on setSt), plus the updates Customer Experience sends.
//  · IX.i — messages from OMS: the six order messages of the last 60 orders, then requests and test events.
//  · IX.w — WMS events: readiness steps (from each order's history) and the events sent from these screens.
import { audit, offLock } from '@/data/security.js'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { CHANNELS, NETWORK, RIDERS, SKUS, ST } from '@/data/network.js'
import { fo, gm, gt, pkgs, tripOrders } from '@/data/hub.js'
import { INTST, INTDOWN, SYS, inLog, sysM, sysN } from '@/data/integrations.js'
import { bump } from '@/data/store.js'
import { LC, ago, createOrder, lcStage, log, readyStep } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { setSt } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { createRev } from '@/pages/OrderToDelivery/ReturnsRto/services/returns.js'
import { hov, hovConfirm } from '@/pages/OrderToDelivery/HubOperations/services/hubOps.js'
import { phoneSync, phones } from '@/pages/InsightsGovernance/OfflineContinuity/services/offline.js'
import { OUTBOX } from '@/pages/FinanceCustomers/CustomerExperience/services/cx.js'
import { fT, inr, plural } from '@/utils/format.js'
import SEED from './ixSeed.json'

const now = () => Date.now()
const MIN = 6e4
const HOUR = 36e5
const DAY = 864e5
const T0 = now()
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
export const day0 = () => new Date().setHours(0, 0, 0, 0)
export const dK = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export { SYS, INTST, INTDOWN, sysM, sysN }
export const lcAgo = ago
const rnd = (a) => a[Math.floor(Math.random() * a.length)]
export const IN_UI = { evf: '', oef: '', oes: '', oeT: 'Order confirmed', omq: '' }

/* ---------- message logs ---------- */
export const WEV = [['Picking initiated', 'Display expected readiness'], ['Picking completed', 'Prepare delivery planning'], ['Packing completed', 'Import package dimensions and weight'], ['Quality check passed', 'Update fulfilment status'], ['Shipment staged', 'Place in dispatch queue'], ['Handover completed', 'Verify package scans and custody'], ['Inventory discrepancy', 'Block affected shipment'], ['Return received', 'Update reverse delivery'], ['Return QC completed', 'Close warehouse return workflow']]
export const OIN = ['Order confirmed', 'Customer details', 'Delivery address', 'Service selection', 'Payment information', 'Promised delivery SLA', 'Cancellation request', 'Return request', 'Address modification request']
export const OOUT = ['Shipment created', 'Pickup completed', 'Shipment dispatched', 'In-transit status', 'Updated ETA', 'Delivery attempted', 'Delivery failed', 'Delivered with POD', 'Return completed']
const OMAP = { RTD: 'Shipment created', LH: 'Shipment dispatched', INB: 'In-transit status', DS: 'In-transit status', OFD: 'In-transit status', HOLD: 'In-transit status', NDR: 'Delivery failed', DEL: 'Delivered with POD', RTO: 'In-transit status', CXL: 'In-transit status' }
const hm = (t) => fT(t).split(', ')[1]

const BASE = NETWORK.orders[0]?.created ?? T0
// The artifact stamps its start-up log with now(), so no seeded update may sit in the future.
const SEED_O = SEED.o.map(([dt, msg, ref, d, tt]) => ({ t: Math.min(BASE + dt, T0), msg, ref, d: d === '{today}' ? `Today by ${hm(BASE + tt)}` : d === '{fT}' ? fT(BASE + tt) : d }))
const OX = [] // updates sent from these screens
// The artifact logs the six order messages for the 60 orders before its start-up migrations add the rest
// (orders 17–76 of the sample, up to OMS-240176).
const I_END = NETWORK.orders.findIndex((o) => o.id === 'OMS-240176') + 1 || NETWORK.orders.length
const IXI = NETWORK.orders.slice(Math.max(0, I_END - 60), I_END).flatMap((o) => ['Order confirmed', 'Customer details', 'Delivery address', 'Service selection', 'Payment information', 'Promised delivery SLA'].map((msg) => ({ t: o.created, msg, ref: o.id, res: 'Accepted', ok: 1 }))).sort((a, b) => a.t - b.t)
const IXW = [] // WMS events raised from these screens (handover, discrepancies, returns)
export const oIn = (msg, ref, res, ok = 1) => IXI.push({ t: now(), msg, ref, res, ok: ok ? 1 : 0 })
export const wLog = (ev, ref, act, ok = 1) => IXW.push({ t: now(), ev, ref, act, ok })
export const oOut = (msg, ref, d) => OX.push({ t: now(), msg, ref, d })

// Updates to OMS from status changes made after start-up (artifact omsPush).
// Events already in an order's history at start-up are the sample's own (their updates are in ixSeed).
const EVN = new Map(NETWORK.orders.map((o) => [o.id, o.ev.length]))
const isLive = (o, i) => i >= (EVN.get(o.id) ?? 0)
function liveOut() {
  const L = []
  NETWORK.orders.forEach((o) => o.ev.forEach((e, i) => {
    const p = o.ev[i - 1]
    if (!p || !isLive(o, i) || p.s === e.s || !OMAP[e.s]) return
    const s = e.s
    if (s === 'NDR') L.push({ t: e.t, msg: 'Delivery attempted', ref: o.id, d: `Attempt ${o.att}${o.ndr ? ` · ${o.ndr.r}` : ''}` })
    L.push({ t: e.t, msg: OMAP[s], ref: o.id, d: s === 'RTD' ? `AWB ${o.awb}` : s === 'CXL' ? 'Shipment cancelled' : s === 'DEL' ? `POD: OTP verified${o.pod?.rcv ? ` · ${o.pod.rcv}` : ''}` : ST[s][0] + (s === 'RTO' ? ' · return to origin' : '') })
    if (s === 'LH') {
      const t = o.trip && gt(o.trip)
      if (t) L.push({ t: e.t, msg: 'Updated ETA', ref: o.id, d: fT((t.eta ?? e.t) + 12 * HOUR) })
    } else if (s === 'OFD') L.push({ t: e.t, msg: 'Updated ETA', ref: o.id, d: `Today by ${hm(e.t + 3 * HOUR)}` })
  }))
  return L
}
// Readiness steps WMS applied to orders (from their history) after start-up.
const WSTEP = new Map(WEV.slice(0, 5).map(([e], i) => [e.toLowerCase(), i]))
function liveW() {
  const L = []
  NETWORK.orders.forEach((o) => o.ev.forEach((e, i) => {
    if (!isLive(o, i) || !(e.note || '').startsWith('WMS: ')) return
    const m = e.note.slice(5).split(' · ')
    const k = WSTEP.get(m[0])
    if (k != null) L.push({ t: e.t, ev: WEV[k][0], ref: o.id, act: m.slice(1).join(' · '), ok: 1 })
  }))
  return L
}
const byT = (a, b) => a.t - b.t
export const IX = () => ({
  o: [...SEED_O, ...liveOut(), ...OX, ...OUTBOX].sort(byT),
  i: IXI,
  w: [...IXW, ...liveW()].sort(byT),
})
// Updates sent to OMS (kept for Customer Experience › Communication centre, which adds its own outbox).
export const outEvents = () => [...SEED_O, ...liveOut(), ...OX].map((e) => ({ ...e, sys: 'oms', ev: e.msg }))

// Every message in and out, newest first (artifact webhooks()).
export function webhooks() {
  const X = IX()
  const out = X.o.slice(-60).reverse().map((e) => ({ t: e.t, sys: 'mer', dir: 'Out', ev: e.msg, ref: e.ref, code: h01(e.ref + e.t) < 0.05 ? 503 : 200, ms: Math.round(80 + h01(e.ref + e.msg) * 400) }))
  const inn = [
    ...X.i.slice(-30).map((e) => ({ t: e.t, sys: 'oms', dir: 'In', ev: e.msg, ref: e.ref, code: e.ok ? 200 : 422, ms: Math.round(40 + h01(e.ref) * 90) })),
    ...X.w.slice(-30).map((e) => ({ t: e.t, sys: 'wms', dir: 'In', ev: e.ev, ref: e.ref, code: e.ok ? 200 : 409, ms: Math.round(40 + h01(e.ref) * 90) })),
  ]
  return [...out, ...inn].sort((a, b) => b.t - a.t)
}
export function evReplay(w, by) {
  inLog(by, 'Event replayed', `${w.ev} · ${w.ref} → ${sysN(w.sys)}`)
  bump()
  return { msg: `${w.ev} replayed · acknowledged (idempotent)` }
}

/* ---------- control centre ---------- */
export const ICC = [['oms', '🛒', 'Delivez OMS', 'Orders and commercial events', '/integrations/oms'], ['wms', '🏬', 'Delivez WMS', 'Packing, staging and warehouse handover', '/hub-operations/warehouse-handover'], ['app', '📱', 'Delivez Crew', 'Assignments, location, scanning and POD', '/integrations/crew'], ['pay', '👛', 'Delivez Vault', 'COD and accounting events', '/cod-finance/vault-integration'], ['mer', '🏪', 'Delivez Local', 'Merchant and branch readiness', '/delivez-local/merchant-pickup-board'], ['hrms', '👥', 'HRMS', 'Employment, attendance and payroll interface', '/crew-management/payroll-reconciliation'], ['gps', '📍', 'GPS gateway', 'Fleet location and telemetry', '/live-tracking/live-map'], ['sms', '🔔', 'Notification service', 'Customer and operational messages', '/customer-experience/sms']]
// The GPS gateway always reads degraded here (artifact iccSt).
export const iccSt = (k) => (INTST[k] === 'Disconnected' ? ['Disconnected', 'r'] : sysM(k).hs === 'Degraded' || k === 'gps' ? ['Degraded', 'y'] : ['Connected', 'g'])
export function iccToggle(k, by) {
  const off = INTST[k] !== 'Disconnected'
  if (off) INTST[k] = 'Disconnected'
  else delete INTST[k]
  inLog(by, off ? 'Marked disconnected' : 'Reconnected', ICC.find((x) => x[0] === k)[2])
  bump()
  return { msg: off ? `${ICC.find((x) => x[0] === k)[2]} marked disconnected` : 'Reconnected' }
}

/* ---------- monitoring centre ---------- */
export function intDown(k, by) {
  if (INTDOWN[k]) delete INTDOWN[k]
  else INTDOWN[k] = 1
  inLog(by, INTDOWN[k] ? 'Outage simulated' : 'Marked recovered', sysN(k))
  bump()
}

/* ---------- OMS event log ---------- */
export const OMSET = [['Order confirmed', 'New shipment or delivery planning request'], ['Order modified', 'Amendment review and version comparison'], ['Order cancelled', 'Cancel, intercept or initiate return'], ['Split order', 'Create linked shipment records'], ['Customer address changed', 'Revalidate serviceability and route'], ['Payment confirmed', 'Update payment reference'], ['Return authorised', 'Create reverse pickup'], ['Delivery completed', 'Send verified completion event to OMS'], ['Delivery failed', 'Send attempt status and reason']]
function omsMk(ty, o, t, st, err) {
  const id = `OEV-${700000 + Math.floor(h01((o ? o.id : 'x') + ty + t) * 299999)}`
  return { id, ord: o ? o.ref || `OMS-${o.id.slice(-6)}` : '—', ty, t, ms: Math.round(40 + h01(id) * 380), pl: `oms-events/${new Date(t).toISOString().slice(0, 10)}/${id}.json`, st, sh: o ? o.id : '', err, rt: st === 'Processed' ? [] : [{ t: t + MIN, r: 'Failed' }, ...(st === 'Retrying' ? [{ t: t + 5 * MIN, r: 'Scheduled' }] : [])], rev: null, resp: '' }
}
// Built once, from the last 40 shipments in scope when the log is first opened (artifact S.omse).
let OMSE = null
export function omse(orders) {
  if (OMSE) return OMSE
  OMSE = orders.slice(-40).map((o, i) => {
    const ty = OMSET[o.st === 'DEL' ? 7 : o.st === 'NDR' ? 8 : i % 7][0]
    const h = h01(o.id + 'oe')
    const fail = h < 0.12
    return omsMk(ty, o, o.created + MIN * (1 + (i % 9)), fail ? 'Failed' : h < 0.18 ? 'Retrying' : 'Processed', fail ? ['Schema validation failed: pincode missing', 'Shipment locked by active trip', 'Duplicate idempotency key with different payload'][i % 3] : '')
  })
  return OMSE
}
// New orders arriving from OMS and WMS (artifact newOrder), for stations in scope.
function newOrders(n, stations) {
  const pool = NETWORK.orders.filter((o) => stations.includes(o.stn) && o.cust && o.pin)
  const src = pool.length ? pool : NETWORK.orders.filter((o) => o.cust && o.pin)
  return Array.from({ length: n }, () => {
    const b = rnd(src)
    const sku = rnd(SKUS)
    const ch = rnd(CHANNELS)
    return createOrder({
      src: ch === 'E-commerce' ? 'OMS' : 'WMS', name: b.cust, phone: b.phone, addr: b.addr, pin: b.pin, stn: b.stn, sku: sku.sku, qty: 1,
      ch, opt: ch === 'B2B' ? 'Standard' : ['Appointment', 'Dock delivery'].includes(b.opt) ? 'Standard' : b.opt, pay: b.pay, ob: b.opt === 'Open box', via: 'WMS / OMS feed',
    })
  })
}
export function oeSim(ty, orders, stations) {
  const os = orders.filter((o) => !['DEL', 'RTO', 'CXL'].includes(o.st))
  const o = ty === 'Delivery completed' ? orders.find((x) => x.st === 'DEL') : ty === 'Delivery failed' ? orders.find((x) => x.st === 'NDR') || os[0] : os[Math.floor(Math.random() * os.length)]
  let ev = omsMk(ty, o, now(), 'Processed', '')
  let resp = ''
  if (ty === 'Order confirmed') {
    const [n] = newOrders(1, stations)
    ev = omsMk(ty, n, now(), 'Processed', '')
    resp = `Shipment ${n.id} created and queued for delivery planning.`
  } else if (ty === 'Order modified') {
    ev.st = 'Awaiting review'
    ev.rev = { v1: 1, d: [['Quantity', `${o.pcs} pieces`, `${o.pcs + 1} pieces`], ['Declared value', inr(o.val), inr(Math.round(o.val * 1.2))], ['Delivery slot', 'Any time', '18:00–21:00']] }
    resp = 'Amendment needs review because the shipment has already been planned.'
  } else if (ty === 'Order cancelled') {
    resp = ['NEW', 'RTD', 'MAN'].includes(o.st) ? `Cancelled before dispatch; ${o.id} removed from planning.` : o.st === 'OFD' ? `Intercept sent to the rider for ${o.id}.` : `Return initiated for ${o.id}; it will come back to origin.`
    o.icp = o.icp || now()
  } else if (ty === 'Split order') resp = `Linked shipments ${o.id}-A and ${o.id}-B created under OMS order ${ev.ord}.`
  else if (ty === 'Customer address changed') {
    const ok = h01(o.id + 'sv') > 0.15
    resp = ok ? `New address serviceable from ${STATIONS[o.stn].name}; route recalculated.` : 'New address is outside the delivery zone: sent to address review.'
    if (!ok) {
      ev.st = 'Failed'
      ev.err = 'Pincode not serviceable from assigned station'
    }
  } else if (ty === 'Payment confirmed') resp = `Payment reference UTR${1e11 + Math.floor(Math.random() * 8e11)} recorded; COD switched to prepaid.`
  else if (ty === 'Return authorised') resp = `Reverse pickup created for ${o.id}.`
  else if (ty === 'Delivery completed') resp = o ? `Verified POD for ${o.id} sent to OMS (OTP and photo).` : 'No delivered shipment available.'
  else if (ty === 'Delivery failed') resp = `Attempt ${o.att || 1} status and reason “${o.ndr?.r || 'Customer not available'}” sent to OMS.`
  ev.resp = resp
  omse(orders).push(ev)
  IN_UI.oes = ev.id
  oIn(ty, o ? o.id : '', resp, ev.st !== 'Failed')
  bump()
  return { msg: resp, err: ev.st === 'Failed' }
}
export const oeG = (k) => OMSE?.find((e) => e.id === k)
export function oeRetry(ev) {
  ev.rt.push({ t: now(), r: 'Succeeded on manual retry' })
  ev.st = 'Processed'
  ev.err = ''
  bump()
  return { msg: 'Event processed' }
}
export function oeAcc(ev, rn) {
  const o = fo(ev.sh)
  ev.st = 'Processed'
  ev.rev.v1++
  ev.resp = `Accepted by ${rn}; shipment updated to version 2.`
  if (o) o.ev.push({ t: now(), s: o.st, loc: '', note: 'OMS amendment accepted' })
  bump()
}
export function oeRej(ev, rn) {
  ev.st = 'Processed'
  ev.resp = `Rejected by ${rn}; OMS told the shipment is already planned.`
  bump()
}

/* ---------- failed transactions (dead-letter queue) ---------- */
// The artifact's five failed messages, built on first use (artifact DLQ()).
let DLQ = null
export function dlq() {
  if (DLQ) return DLQ
  const O2 = NETWORK.orders.slice(-12)
  const t = now()
  DLQ = [
    { id: 'EV-90121', sys: 'oms', ev: 'order.created', ref: `SO-${400000 + Math.floor(h01('a') * 99999)}`, err: 'Schema validation failed: delivery PIN missing', n: 3, t: t - 50 * MIN, st: 'Failed' },
    { id: 'EV-90122', sys: 'wms', ev: 'shipment.staged', ref: O2[2]?.id ?? '', err: 'Timeout after 30 s calling DMS', n: 5, t: t - 35 * MIN, st: 'Failed' },
    { id: 'EV-90123', sys: 'mer', ev: 'status.delivered webhook', ref: O2[4]?.id ?? '', err: 'Merchant endpoint returned HTTP 503', n: 4, t: t - 20 * MIN, st: 'Failed' },
    { id: 'EV-90124', sys: 'pay', ev: 'upi.settled', ref: `UTR${1e11 + Math.floor(h01('u') * 8e11)}`, err: 'No matching COD collection found', n: 1, t: t - 12 * MIN, st: 'Failed' },
    { id: 'EV-90125', sys: 'hrms', ev: 'attendance.batch', ref: `BATCH-${dK()}`, err: 'HRMS rejected 2 of 41 rows: unknown employee ID', n: 2, t: t - 8 * MIN, st: 'Failed' },
  ]
  return DLQ
}
export function dlqRetry(d, by) {
  d.st = 'Recovered'
  d.n++
  inLog(by, 'Failed transaction retried', `${d.id} · ${d.ev}`)
  bump()
  return { msg: `${d.id} processed` }
}
export function dlqDrop(d, by) {
  const off = offLock(by, 'Discard failed transaction', d.id)
  if (off) return { err: off }
  d.st = 'Discarded'
  inLog(by, 'Failed transaction discarded', `${d.id} · ${d.ev}`)
  bump()
}
export function dlqAll(by) {
  const L = dlq().filter((d) => d.st === 'Failed')
  L.forEach((d) => {
    d.st = 'Recovered'
    d.n++
  })
  inLog(by, 'All failed transactions retried', `${L.length} messages`)
  bump()
  return { msg: `${L.length} recovered` }
}

/* ---------- duplicate prevention ---------- */
let IDEMS = null
export const IDEM = () =>
  (IDEMS ??= [['oms', 'order.created', `SO-${300000 + Math.floor(h01('i1') * 99999)}`, 'Same idempotency key received twice within 4 s · second copy ignored'], ['wms', 'pick.completed', NETWORK.orders[3]?.id, 'Retry after timeout · already processed, acknowledged without re-running'], ['app', 'pod.captured', NETWORK.orders[8]?.id, 'Crew app resent POD after reconnecting · duplicate dropped']].map((x, i) => ({ sys: x[0], ev: x[1], ref: x[2], why: x[3], t: now() - (i + 1) * 47 * MIN })))

/* ---------- offline sync (shared with Offline & Continuity) ---------- */
export const offl = (stations) => phones(stations)
export function offSync(p, by) {
  const r = phoneSync(p)
  inLog(by, 'Offline device synced', p.r)
  return r
}
export { RIDERS }

/* ---------- API monitoring ---------- */
export const EPS = [['oms', 'POST /v1/oms/events'], ['oms', 'POST /v1/shipments'], ['wms', 'POST /v1/wms/handover'], ['wms', 'GET /v1/wms/packages/{id}'], ['app', 'POST /v1/crew/scans'], ['app', 'POST /v1/crew/pod'], ['app', 'POST /v1/crew/location'], ['pay', 'POST /v1/vault/cod'], ['mer', 'POST merchant webhooks'], ['hrms', 'GET /v1/hrms/attendance'], ['gps', 'STREAM telematics'], ['sms', 'POST /v1/notify']]
export function endpoints() {
  return EPS.map(([k, p]) => {
    const m = sysM(k)
    const h = h01(p + Math.floor(now() / 9e5))
    const off = INTST[k] === 'Disconnected'
    return { k, p, p50: Math.round(m.p95 * (0.35 + h * 0.2)), p95: m.p95, err: off ? 100 : +(m.err * (0.6 + h * 0.8)).toFixed(2), av: off ? 0 : +(m.up - h * 0.2).toFixed(2), rpm: Math.round(m.rpm * (0.2 + h)) }
  })
}

/* ---------- credentials ---------- */
export const CREDS = SYS.map(([k, n], i) => ({ k, n, id: `dz_${k}_${(1e5 + Math.floor(h01(k + 'cr') * 9e5)).toString(36)}`, ty: k === 'gps' ? 'mTLS certificate' : k === 'mer' ? 'HMAC signing secret' : 'OAuth client secret', env: 'Production', rot: T0 - (20 + i * 11) * DAY, exp: T0 + (70 - i * 9) * DAY, by: 'Network admin' }))
export function rotate(c, rn) {
  audit(rn, 'Rotate', c.id, 'Credentials')
  c.id = `dz_${c.k}_${Math.random().toString(36).slice(2, 8)}`
  c.rot = now()
  c.exp = now() + 90 * DAY
  c.by = rn
  bump()
  return { msg: 'Rotated; old secret valid for 24 hours' }
}

/* ---------- schema versions ---------- */
export const SCH = [['order.confirmed', 'oms', '3.2', '3.1, 3.2', 'Compatible', 'Complete'], ['order.modified', 'oms', '2.0', '1.4, 2.0', 'Breaking change in 2.0', 'Migrating · 80% of senders on 2.0'], ['shipment.staged', 'wms', '1.6', '1.5, 1.6', 'Compatible', 'Complete'], ['handover.completed', 'wms', '1.1', '1.1', 'Compatible', 'Complete'], ['pod.captured', 'app', '4.0', '3.9, 4.0', 'Compatible', 'Crew app 4.0 on 96% of devices'], ['cod.collected', 'pay', '2.3', '2.3', 'Compatible', 'Complete'], ['status.update (webhook)', 'mer', '1.8', '1.7, 1.8', 'Compatible', '7 merchants still on 1.7'], ['location.ping', 'gps', '1.0', '1.0', 'Compatible', 'Complete']].map((x) => ({ ev: x[0], k: x[1], v: x[2], acc: x[3], cmp: x[4], mig: x[5] }))

/* ---------- reconciliation ---------- */
export const RCFIX = {} // order id → time the DMS value was pushed to OMS
export const RC = { at: null }
const pick2 = (o) => [`Status in OMS still "packed"; DMS has ${ST[o.st][0].toLowerCase()}`, `Weight 0.5 kg in OMS, ${o.wt} kg in DMS after WMS pack`, 'COD amount differs by ₹1 (rounding)'][Math.floor(h01(o.id + 'w') * 3)]
export function recon(orders) {
  return { oms: orders.filter((o) => o.src === 'OMS').length, wms: orders.filter((o) => o.src === 'WMS').length, mm: orders.filter((o) => h01(o.id + 'rc') < 0.03 && !RCFIX[o.id]).map((o) => ({ o, why: pick2(o) })) }
}
export function rcRun(by) {
  RC.at = now()
  inLog(by, 'Reconciliation run', 'OMS, WMS and DMS compared')
  bump()
  return { msg: 'Reconciliation complete' }
}
export function rcFix(o, by) {
  RCFIX[o.id] = now()
  inLog(by, 'Reconciliation fix', `${o.id}: DMS value pushed to OMS`)
  bump()
}

/* ---------- adapters ---------- */
export const INTS = {
  wms: ['Delivez WMS', 'Warehouse orders, pack confirmations, stock transfers and GRNs.', [['POST', '/v1/orders', 'Packed order with dimensions and weight'], ['POST', '/v1/transfers', 'Stock transfer request'], ['POST', '/v1/transfers/{id}/grn', 'Goods receipt at destination FC'], ['WEBHOOK', 'return.received', 'Return handed to the warehouse']], [['order_id', 'WMS shipment no.'], ['packages[].weight_kg', 'Actual weight'], ['packages[].dims_cm', 'L × W × H'], ['origin_fc', 'Warehouse code']]],
  oms: ['Delivez OMS', 'Customer orders, delivery options, cancellations, returns and status callbacks.', [['POST', '/v1/orders', 'New customer order'], ['POST', '/v1/orders/{id}/cancel', 'Cancel before dispatch'], ['POST', '/v1/returns', 'Return, exchange or replacement'], ['WEBHOOK', 'shipment.status_changed', 'Status pushed to OMS']], [['order_id', 'OMS order no.'], ['consignee', 'Name, phone, address, PIN'], ['service', 'Delivery option'], ['payment.cod_amount', 'Amount to collect']]],
  crew: ['Crew & HR system', 'Rider and staff master, attendance punches, shifts and payouts.', [['GET', '/v1/crew', 'Rider and staff master'], ['POST', '/v1/attendance', 'Check-in and check-out punches'], ['POST', '/v1/shifts', 'Published shift roster'], ['WEBHOOK', 'crew.payout_ready', 'Incentives for payroll']], [['employee_id', 'HR employee no.'], ['station_code', 'Base station'], ['role', 'Rider, sorter, supervisor'], ['punch.geo', 'Check-in GPS']]],
  fin: ['Finance & ERP', 'COD deposits, bank credits, merchant settlements and freight invoices.', [['POST', '/v1/deposits', 'Station cash deposit slip'], ['GET', '/v1/bank/credits', 'Bank credits for matching'], ['POST', '/v1/settlements', 'Merchant remittance batch'], ['POST', '/v1/invoices', 'Freight invoice']], [['deposit_id', 'Slip number'], ['utr', 'Bank reference'], ['merchant_id', 'Merchant code'], ['gstin', 'Tax registration']]],
  mer: ['Merchant systems', 'Storefront plugins, marketplace connectors and the merchant API for direct booking.', [['POST', '/v1/merchant/shipments', 'Book a shipment'], ['GET', '/v1/merchant/rates', 'Rate and serviceability check'], ['GET', '/v1/merchant/labels/{awb}', 'Download label'], ['WEBHOOK', 'merchant.status', 'Status to merchant system']], [['merchant_ref', 'Merchant order no.'], ['pickup_location', 'Registered pickup address'], ['service', 'Delivery option'], ['cod_amount', 'COD to collect']]],
}
const INTG = {} // adapter → { on, last } (artifact S.intg)
export const intSt = (k) => INTG[k] || { on: 1, last: now() - Math.round(h01(k) * 50 + 2) * MIN }
export function syncLog(k) {
  const st = intSt(k)
  const E = INTS[k][2]
  return Array.from({ length: 8 }, (_, i) => {
    const h = h01(k + i)
    return [st.last - i * Math.round(5 + h * 20) * MIN, E[i % E.length][1], h < 0.08 ? 'Failed · timeout' : 'OK', Math.round(40 + h * 400)]
  })
}
export function intTest(k) {
  INTG[k] = Object.assign(INTG[k] || { on: 1 }, { last: now() })
  bump()
  return { msg: `${INTS[k][0]}: test call simulated OK (no network call from this page)` }
}
export function intOn(k) {
  const s = (INTG[k] ??= { on: 1, last: now() })
  s.on = s.on ? 0 : 1
  bump()
}

// Sample payloads (artifact V.api), built from the first e-commerce shipment.
export function payloads() {
  const o = NETWORK.orders.find((x) => x.ch === 'E-commerce') || NETWORK.orders[0]
  const last = o.ev[o.ev.length - 1]
  const inb = { source: 'OMS', order_id: o.id, channel: o.ch, client_ref: o.ref, origin_fc: o.fc, service: o.opt, payment: { mode: o.pay, cod_amount: o.cod }, flags: { open_box: !!o.ob, doorstep_qc: !!o.qc, otp_required: true }, consignee: { name: o.cust, phone: o.phone, address: o.addr, city: STATIONS[o.stn].cn, pincode: o.pin }, packages: { count: o.pcs, weight_kg: o.wt, dims_cm: o.dims }, invoice: { number: o.inv, value: o.val }, items: o.items.map((i) => ({ sku: i.sku, name: i.n, qty: i.q, unit_price: i.p, serial: i.sr || null })) }
  const cb = { event: 'shipment.status_changed', awb: o.awb || 'DZ5020001234', order_id: o.id, status: o.st, status_label: ST[o.st][0], location: last.loc, timestamp: new Date(last.t).toISOString(), attempt: o.att }
  return { inb, cb }
}
export const API_EPS = [['POST', '/v1/orders', 'WMS / OMS pushes a packed order; returns AWB, sort code and label (PDF or ZPL)'], ['POST', '/v1/orders/{id}/cancel', 'Cancel before manifest; after manifest raises RTO'], ['POST', '/v1/transfers', 'WMS raises a warehouse-to-warehouse STO'], ['POST', '/v1/transfers/{id}/grn', 'Receiving FC posts GRN quantities'], ['POST', '/v1/returns', 'OMS raises return, exchange or replacement; exchange creates new forward leg'], ['GET', '/v1/shipments/{awb}', 'Tracking with full event timeline'], ['GET', '/v1/labels/{awb}?format=zpl|pdf', 'Re-print shipping label'], ['POST', '/v1/ndr/{awb}/action', 'Customer or OMS decision: reattempt, pickup, address, rto'], ['WEBHOOK', 'shipment.status_changed', 'Pushed to OMS on every status change'], ['WEBHOOK', 'cod.remitted', 'Pushed to finance when DRS cash is deposited']]

/* ---------- WMS adapter ---------- */
export const BLKT = {} // order id → time WMS blocked it
export const hovOk = (t) => !!t?.hov?.ok
export const tripsIn = (orders) => {
  const ids = new Set(orders.map((o) => o.id))
  return NETWORK.trips.filter((t) => tripOrders(t).some((o) => o && ids.has(o.id)))
}
export const tripOf = (o) => (o.trip ? gt(o.trip) : undefined)
const firstEl = (orders, k) => orders.filter((o) => lcStage(o) === 1 && o.rdm === 'WMS' && !o.blk && (o.rd || 0) === k)[0]
// One readiness step from WMS (artifact wmsStep): merchant orders advance their merchant steps instead.
const wmsStep = (o) => {
  if (o.blk || lcStage(o) !== 1) return false
  const merch = o.rdm !== 'WMS'
  readyStep(o)
  if (merch && o.rd === 3) oOut('Pickup completed', o.id, 'Collected from merchant')
  return true
}
function retRecv(orders, returns) {
  let n = 0
  returns.filter((r) => ['Picked up', 'In transit to FC'].includes(r.st)).forEach((r) => {
    r.st = 'Received at FC'
    r.ev.push({ t: now(), note: 'WMS: return received at FC · reverse delivery updated' })
    wLog('Return received', r.id, 'Reverse delivery updated to received')
    n++
  })
  // o.rtoRecv is the artifact's S.ho, shared with Hub returns and Returns & RTO.
  orders.filter((o) => o.st === 'RTO' && !o.rtoRecv).forEach((o) => {
    o.rtoRecv = now()
    wLog('Return received', o.id, 'RTO stock received at warehouse')
    n++
  })
  return n
}
function retQc(orders, returns) {
  let n = 0
  returns.filter((r) => r.st === 'Received at FC').forEach((r) => {
    r.st = 'Return closed'
    r.ev.push({ t: now(), note: 'WMS: return QC completed · warehouse return workflow closed' })
    wLog('Return QC completed', r.id, 'Warehouse return workflow closed')
    oOut('Return completed', r.ord, r.id)
    n++
  })
  orders.filter((o) => o.st === 'RTO' && o.rtoRecv && !o.rqc).forEach((o) => {
    o.rqc = now()
    wLog('Return QC completed', o.id, 'RTO restocked · workflow closed')
    oOut('Return completed', o.id, 'RTO restocked')
    n++
  })
  return n
}
export function wmSync(orders) {
  let n = 0
  orders.filter((o) => lcStage(o) === 1).forEach((o) => {
    if (wmsStep(o)) n++
  })
  bump()
  return { msg: `WMS sync: ${plural(n, 'event')} processed` }
}
export function wmTest(k, orders, returns) {
  let msg = ''
  if (k < 5) {
    const o = firstEl(orders, k)
    if (o) {
      wmsStep(o)
      msg = `${WEV[k][0]} · ${o.id}`
    }
  } else if (k === 5) {
    const t = tripsIn(orders).find((x) => x.st === 'Planned' && !hovOk(x) && !tripOrders(x).some((o) => o.blk))
    if (t) {
      const h = hov(t)
      h.sc = tripOrders(t).flatMap(pkgs)
      h.id = 1
      h.cu = 1
      hovConfirm(t, true) // writes the WMS handover log and the OMS pickup updates
      msg = `Handover completed · ${t.id}`
    }
  } else if (k === 6) {
    const o = orders.find((x) => !x.blk && (lcStage(x) <= 3 || (x.st === 'MAN' && !hovOk(tripOf(x)))))
    if (o) {
      const r = rnd(['Short pick: 1 unit missing at bin', 'Damaged unit found at pack station', 'Serial number mismatch at QC'])
      o.blk = r
      BLKT[o.id] = now()
      wLog('Inventory discrepancy', o.id, `Shipment blocked · ${r}`, 0)
      log(o, 'Delivez WMS', `Blocked: WMS inventory discrepancy · ${r}`)
      msg = `${o.id} blocked`
    }
  } else if (k === 7) {
    const n = retRecv(orders, returns)
    if (n) msg = `${plural(n, 'return')} received`
  } else {
    const n = retQc(orders, returns)
    if (n) msg = `${plural(n, 'return')} closed after QC`
  }
  bump()
  return msg ? { msg } : { err: 'No shipment is waiting for this event' }
}
export function wmRes(o) {
  delete o.blk
  wLog('Inventory discrepancy', o.id, 'Resolved · recount matched, block lifted')
  log(o, 'Delivez WMS', 'WMS discrepancy resolved · block lifted')
  bump()
  return { msg: 'Block lifted' }
}
export const blkSince = (o) => BLKT[o.id] ?? [...o.ev].reverse().find((e) => /block/i.test(e.note || ''))?.t ?? o.ev[o.ev.length - 1].t
export const stageName = (o) => `${lcStage(o) + 1}. ${LC[Math.min(lcStage(o), 8)][0]}`

/* ---------- OMS adapter ---------- */
export const ownerOf = [['Customer name, phone and address', 'OMS'], ['Items, price and invoice', 'OMS'], ['Service selection and promised SLA', 'OMS'], ['Payment method and COD amount', 'OMS'], ['Cancellations, returns and address changes', 'OMS (request) → DMS (execution)'], ['AWB, labels and package barcodes', 'DMS'], ['Hub, route, manifest and trip', 'DMS'], ['Live location, ETA and scans', 'DMS'], ['Attempts, NDR and POD', 'DMS'], ['COD collection and handover', 'DMS']]
export function lcPull(stations) {
  const n = 4 + Math.floor(Math.random() * 4)
  newOrders(n, stations).forEach((o) => ['Order confirmed', 'Customer details', 'Delivery address', 'Service selection', 'Payment information', 'Promised delivery SLA'].forEach((m) => oIn(m, o.id, 'Accepted')))
  bump()
  return { msg: `${n} new orders received from OMS and WMS` }
}
export const PRE_PICK = (o) => ['NEW', 'RTD'].includes(o.st) || (o.st === 'MAN' && !(tripOf(o) && hovOk(tripOf(o))))
const stnName = (k) => `${STATIONS[k].name}, ${STATIONS[k].cn}`
const fcN = (o) => FCS[o.fc]?.name ?? o.fc
function offMf(o) {
  const m = gm(o.mf)
  if (!m) return
  m.ids = m.ids.filter((i) => i !== o.id)
  m.wt = +(m.wt - o.wt).toFixed(1)
}
function omsCancel(o) {
  if (o.st === 'CXL') return ['Already cancelled', 0]
  if (o.st === 'DEL') return ['Rejected · already delivered, raise a return request instead', 0]
  if (o.st === 'RTO') return ['Already returning to origin', 1]
  if (PRE_PICK(o)) {
    if (o.mf) {
      offMf(o)
      o.mf = ''
    }
    const v = o.awb ? ` · AWB ${o.awb} voided` : ''
    setSt(o, 'CXL', 'Delivez OMS', `Cancelled by OMS before pickup${v}`)
    o.cls = now()
    return [`Cancelled before pickup${v}`, 1]
  }
  o.icp = now()
  if (o.st === 'MAN' && o.mf) offMf(o)
  const where = o.st === 'OFD' ? `rider ${o.rider} told not to deliver, bringing it back` : o.st === 'MAN' ? 'offloaded from vehicle at the warehouse' : o.st === 'LH' ? 'intercept raised with destination hub' : `held at ${STATIONS[o.stn].name}`
  setSt(o, 'RTO', o.st === 'MAN' ? fcN(o) : stnName(o.stn), `OMS cancellation after pickup · intercept: ${where} · returning to ${fcN(o)}`)
  return [`Intercept started · ${where}`, 1]
}
function omsReturn(o) {
  if (o.st !== 'DEL') return ['Rejected · only delivered shipments can be returned', 0]
  if (NETWORK.returns.some((r) => r.ord === o.id && r.type === 'Return')) return ['Return already booked', 0]
  const r = createRev(o, 'Return', 'Customer return requested via OMS')
  return [`Reverse pickup ${r.id} scheduled`, 1]
}
const STREETS = ['MG Road', 'Lake View Layout', 'Church Street', '2nd Main Road', 'Station Road', 'Temple Street', 'Park Avenue', 'Market Road']
function omsAddr(o) {
  if (['DEL', 'RTO', 'CXL'].includes(o.st)) return [`Rejected · shipment is ${ST[o.st][0].toLowerCase()}`, 0]
  const a = `${2 + Math.floor(Math.random() * 470)}, ${rnd(STREETS)}, ${STATIONS[o.stn].area}`
  const old = o.addr
  o.addr = a
  log(o, 'Delivez OMS', `Address updated from OMS: ${old} → ${a}${o.st === 'OFD' ? ' · rider notified' : ''}`)
  if (o.st === 'OFD') oOut('Updated ETA', o.id, 'Re-sequenced on run')
  return [`Address updated${o.st === 'OFD' ? ' · rider notified' : ''} · same PIN ${o.pin}, station unchanged`, 1]
}
export function omReq(k, q) {
  const o = q && fo(q.trim().toUpperCase())
  if (!o) return { err: 'Enter a valid order ID or AWB' }
  const [res, ok] = k === 'c' ? omsCancel(o) : k === 'r' ? omsReturn(o) : omsAddr(o)
  oIn(k === 'c' ? 'Cancellation request' : k === 'r' ? 'Return request' : 'Address modification request', o.id, res, ok)
  bump()
  return ok ? { msg: `${o.id}: ${res}` } : { err: `${o.id}: ${res}` }
}
