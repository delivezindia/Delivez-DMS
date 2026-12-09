// Integrations: message logs, failed transactions, replay, reconciliation, credentials and the
// OMS, WMS, HRMS, ERP and merchant adapters.
// Outbound messages (DMS → OMS and merchants) are derived from each order's status history, so any
// module that moves a shipment shows up here. Inbound OMS events act on orders through Delivery
// Management (create, cancel, edit) and Returns; WMS events advance readiness through readyStep.
// A failed message stays in the failed-transactions queue until its system is connected and it is retried.
import { STATIONS } from '@/config/scope.js'
import { NETWORK, ST } from '@/data/network.js'
import { fo } from '@/data/hub.js'
import { INTST, SYS, inLog, isUp, stOf, sysM, sysN } from '@/data/integrations.js'
import { offLock } from '@/data/security.js'
import { bump } from '@/data/store.js'
import { RDS, cancelDelivery, createOrder, editFields, lcStage, log, readyStep } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { createRev } from '@/pages/OrderToDelivery/ReturnsRto/services/returns.js'
import { DEP } from '@/pages/FinanceCustomers/CodFinance/services/finance.js'
import { MER, merOf } from '@/data/pickups.js'
import { inr } from '@/utils/format.js'

const now = () => Date.now()
const MIN = 6e4
const HOUR = 36e5
const DAY = 864e5
const T0 = now()
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
export const day0 = () => new Date().setHours(0, 0, 0, 0)
export { SYS, INTST, stOf, sysM, sysN, isUp }
export const IN_UI = { evf: '', oef: '', oes: '', oeT: 'Order confirmed', auq: '' }
const ref = (o) => o.awb || o.id

/* ---------- outbound: DMS → OMS and merchant webhooks, from order history ---------- */
const OMAP = { RTD: 'Shipment created', MAN: 'Shipment manifested', LH: 'Shipment dispatched', INB: 'In-transit status', DS: 'In-transit status', OFD: 'Out for delivery', HOLD: 'In-transit status', NDR: 'Delivery failed', DEL: 'Delivered with POD', RTO: 'Return to origin', CXL: 'Shipment cancelled' }
const MERW = ['OFD', 'NDR', 'DEL', 'RTO']
export const isMerchant = (o) => o.ch === 'D2C'
export function outEvents(orders) {
  const L = []
  orders.forEach((o) => o.ev.forEach((e, i) => {
    const p = o.ev[i - 1]
    if (!p || p.s === e.s || !OMAP[e.s]) return
    L.push({ t: e.t, sys: 'oms', dir: 'Out', ev: OMAP[e.s], ref: ref(o), o, s: e.s, key: `oms:${o.id}:${e.s}` })
    if (isMerchant(o) && MERW.includes(e.s)) L.push({ t: e.t + 2000, sys: 'mer', dir: 'Out', ev: `status.${e.s === 'DEL' ? 'delivered' : e.s === 'NDR' ? 'failed' : e.s === 'RTO' ? 'returning' : 'out_for_delivery'} webhook`, ref: ref(o), o, s: e.s, key: `mer:${o.id}:${e.s}`, mer: merOf(o) })
  }))
  return L
}
const WMSSET = new Set(RDS.WMS)
export const wmsEvents = (orders) => orders.flatMap((o) => (o.rdm === 'WMS' ? o.ev.filter((e) => WMSSET.has(e.note)).map((e) => ({ t: e.t, sys: 'wms', dir: 'In', ev: e.note, ref: ref(o), o, key: `wms:${o.id}:${e.note}` })) : []))

/* ---------- OMS inbound event log ---------- */
export const OMSET = [
  ['Order confirmed', 'Create a shipment and plan delivery'],
  ['Order modified', 'Review the amendment and compare versions'],
  ['Order cancelled', 'Cancel before pickup, or intercept and return'],
  ['Customer address changed', 'Revalidate serviceability and update the route'],
  ['Payment confirmed', 'Convert COD to prepaid'],
  ['Return authorised', 'Create a reverse pickup'],
]
let oeSeq = 700100
const mkEv = (ty, o, t, st, extra = {}) => ({ id: `OEV-${++oeSeq}`, ty, o: o?.id ?? '', ord: o?.ref ?? '—', t, ms: Math.round(40 + h01(`${o?.id}${ty}`) * 380), st, err: '', resp: '', rt: [], ...extra })
let OMSE = null
export function omse() {
  if (OMSE) return OMSE
  const os = NETWORK.orders.filter((o) => o.src === 'OMS').sort((a, b) => a.created - b.created).slice(-40)
  OMSE = os.map((o) => mkEv('Order confirmed', o, o.created + MIN, 'Processed', { resp: `Shipment ${o.id} created and queued for planning.` }))
  // One confirmed order failed schema validation and waits in the failed-transactions queue.
  const bad = os.find((o) => o.st === 'NEW')
  if (bad) {
    const e = mkEv('Order modified', bad, T0 - 50 * MIN, 'Failed', { err: 'Schema validation failed: delivery PIN missing in v1.4 payload', rt: [{ t: T0 - 49 * MIN, r: 'Failed' }, { t: T0 - 44 * MIN, r: 'Failed' }, { t: T0 - 30 * MIN, r: 'Failed' }] })
    OMSE.push(e)
  }
  return OMSE
}
const pickFirst = (orders, f, used) => orders.find((o) => f(o) && !used.has(o.id))
const DUSED = new Set()
// Receives one OMS event of the chosen type for the first eligible shipment in scope and applies it.
export function oeSim(ty, orders, stations, by) {
  if (!isUp('oms')) return { err: 'OMS is disconnected · reconnect it in the Integration control centre' }
  const elig = {
    'Order modified': (o) => ['NEW', 'RTD'].includes(o.st),
    'Order cancelled': (o) => ['NEW', 'RTD', 'MAN', 'DS', 'OFD'].includes(o.st) && !o.icp,
    'Customer address changed': (o) => ['NEW', 'RTD', 'MAN', 'LH', 'INB', 'DS'].includes(o.st),
    'Payment confirmed': (o) => o.pay === 'COD' && !['DEL', 'RTO', 'CXL'].includes(o.st),
    'Return authorised': (o) => o.st === 'DEL' && !NETWORK.returns.some((r) => r.ord === o.id),
  }
  let o
  let ev
  if (ty === 'Order confirmed') {
    const k = stations[0]
    const base = orders.find((x) => x.stn === k && x.ch !== 'B2B') ?? orders.find((x) => x.ch !== 'B2B')
    if (!base) return { err: 'No station in this scope' }
    o = createOrder({ stn: base.stn, pin: base.pin, name: base.cust, phone: base.phone, addr: base.addr, sku: base.items[0].sku, qty: 1, pay: 'Prepaid', ch: base.ch, via: 'OMS event' })
    o.rd = 0
    o.ev[0].note = 'Order received from Delivez OMS'
    ev = mkEv(ty, o, now(), 'Processed', { resp: `Shipment ${o.id} created and sent to WMS for picking.` })
  } else {
    o = pickFirst(orders, elig[ty], DUSED)
    if (!o) return { err: `No shipment in this scope can take "${ty}"` }
    DUSED.add(o.id)
    if (ty === 'Order modified') {
      const slot = o.slot === '18:00–21:00' ? '10:00–13:00' : '18:00–21:00'
      ev = mkEv(ty, o, now(), 'Awaiting review', { rev: [['Declared value', o.val, Math.round(o.val * 1.2)], ['Delivery slot', o.slot || 'Any time', slot]], resp: 'Amendment waiting for review: the shipment is already in fulfilment.' })
    } else if (ty === 'Order cancelled') {
      const r = cancelDelivery(o)
      ev = mkEv(ty, o, now(), 'Processed', { resp: `${r}.` })
    } else if (ty === 'Customer address changed') {
      const na = `${2 + Math.floor(h01(o.id + 'na') * 470)}, Lake View Layout, ${STATIONS[o.stn].area}`
      editFields(o, { addr: na }, 'Delivez OMS')
      ev = mkEv(ty, o, now(), 'Processed', { resp: `Address updated to ${na}; PIN ${o.pin} still served by ${STATIONS[o.stn].name}.` })
    } else if (ty === 'Payment confirmed') {
      const amt = o.cod
      o.pay = 'Prepaid'
      o.cod = 0
      log(o, 'Delivez OMS', `Customer paid ${inr(amt)} online · COD removed`)
      ev = mkEv(ty, o, now(), 'Processed', { resp: `${inr(amt)} paid online; the rider no longer collects cash.` })
    } else if (ty === 'Return authorised') {
      const r = createRev(o, 'Return', 'Return authorised in OMS')
      ev = mkEv(ty, o, now(), 'Processed', { resp: `Reverse pickup ${r.id} scheduled.` })
    }
  }
  omse().push(ev)
  IN_UI.oes = ev.id
  inLog(by, `OMS event received: ${ty}`, `${ev.id} · ${ref(o)}`)
  bump()
  return { msg: ev.resp, id: ev.id }
}
export function oeAccept(e, by) {
  if (e.st !== 'Awaiting review') return { err: 'Already decided' }
  const o = fo(e.o)
  if (!o || !['NEW', 'RTD'].includes(o.st)) return { err: 'The shipment has moved on · reject and tell OMS' }
  editFields(o, { val: e.rev[0][2], slot: e.rev[1][2] === 'Any time' ? '' : e.rev[1][2] }, by)
  e.st = 'Processed'
  e.resp = `Accepted by ${by}; shipment updated to version 2.`
  inLog(by, 'OMS amendment accepted', `${e.id} · ${ref(o)}`)
  bump()
  return { msg: e.resp }
}
export function oeReject(e, by) {
  if (e.st !== 'Awaiting review') return { err: 'Already decided' }
  e.st = 'Rejected'
  e.resp = `Rejected by ${by}; OMS told the shipment is already in fulfilment.`
  inLog(by, 'OMS amendment rejected', e.id)
  bump()
  return { msg: e.resp }
}

/* ---------- failed transactions (dead-letter queue) ---------- */
// { id, sys, dir, ev, ref, o, err, n, t, st, kind, key, why }
let DLQ = null
let dlqSeq = 90120
export function dlq() {
  if (DLQ) return DLQ
  DLQ = []
  const add = (x) => DLQ.push({ id: `EV-${++dlqSeq}`, n: 1, st: 'Failed', ...x })
  const bad = omse().find((e) => e.st === 'Failed')
  if (bad) add({ sys: 'oms', dir: 'In', ev: 'order.modified', ref: bad.ord, o: bad.o, err: bad.err, n: 3, t: bad.t, kind: 'oms-in', oe: bad.id })
  const stg = NETWORK.orders.find((o) => o.st === 'NEW' && o.rdm === 'WMS' && o.vld && (o.rd ?? 9) < RDS.WMS.length)
  if (stg) add({ sys: 'wms', dir: 'In', ev: RDS.WMS[stg.rd ?? 0], ref: stg.id, o: stg.id, err: 'Timeout after 30 s calling DMS', n: 5, t: T0 - 35 * MIN, kind: 'wms-stage', rd: stg.rd ?? 0 })
  const outs = outEvents(NETWORK.orders).filter((e) => e.t < T0 - 10 * MIN).sort((a, b) => b.t - a.t)
  const w = outs.find((e) => e.sys === 'mer' && e.s === 'DEL')
  if (w) add({ sys: 'mer', dir: 'Out', ev: w.ev, ref: w.ref, o: w.o.id, err: `${w.mer} endpoint returned HTTP 503`, n: 4, t: w.t, kind: 'out', key: w.key })
  const s = outs.find((e) => e.sys === 'oms' && e.s === 'DEL')
  if (s) add({ sys: 'oms', dir: 'Out', ev: s.ev, ref: s.ref, o: s.o.id, err: 'OMS returned HTTP 504 gateway timeout', n: 4, t: s.t, kind: 'out', key: s.key })
  add({ sys: 'pay', dir: 'In', ev: 'upi.settled', ref: `UTR${400000000000 + Math.floor(h01('utr') * 99999999)}`, o: '', err: 'No matching COD collection found', n: 1, t: T0 - 12 * MIN, kind: 'pay' })
  add({ sys: 'hrms', dir: 'Out', ev: 'attendance.batch', ref: `BATCH-${new Date(T0).toISOString().slice(0, 10)}`, o: '', err: 'HRMS rejected 2 of 41 rows: unknown employee ID', n: 2, t: T0 - 8 * MIN, kind: 'hrms' })
  return DLQ
}
export const failedKeys = () => new Set(dlq().filter((d) => d.st === 'Failed' && d.key).map((d) => d.key))
export const queuedFor = (k) => dlq().filter((d) => d.st === 'Failed' && d.sys === k).length
export function dlqRetry(d, by) {
  if (d.st !== 'Failed') return { err: 'Already resolved' }
  if (!isUp(d.sys)) {
    d.n++
    return { err: `${sysN(d.sys)} is disconnected · still failing (attempt ${d.n})` }
  }
  d.n++
  let res = 'Processed'
  if (d.kind === 'oms-in') {
    const e = omse().find((x) => x.id === d.oe)
    if (e) {
      e.rt.push({ t: now(), r: `Succeeded on manual retry by ${by}` })
      e.st = 'Processed'
      e.err = ''
      e.resp = 'Corrected payload accepted (v2.0).'
    }
  } else if (d.kind === 'wms-stage') {
    const o = fo(d.o)
    if (o && o.st === 'NEW' && (o.rd ?? 9) === d.rd) {
      readyStep(o)
      res = `${d.ev} applied to ${o.id}`
    } else res = 'Already applied by a later WMS sync · acknowledged'
  } else if (d.kind === 'pay') {
    return { err: `Still no matching COD collection for ${d.ref} (attempt ${d.n}) · check the UTR with the bank or discard` }
  } else if (d.kind === 'hrms') {
    res = '39 of 41 rows accepted; 2 crew IDs corrected in HRMS'
  } else res = 'Delivered · acknowledged by the receiver'
  d.st = 'Recovered'
  d.res = res
  d.by = by
  inLog(by, 'Failed transaction retried', `${d.id} · ${d.ev} → ${res}`)
  bump()
  return { msg: `${d.id}: ${res}` }
}
export function dlqDrop(d, why, by) {
  if (d.st !== 'Failed') return { err: 'Already resolved' }
  if (!why?.trim()) return { err: 'Give a reason for discarding' }
  const off = offLock(by, 'Discard failed transaction', d.id)
  if (off) return { err: off }
  d.st = 'Discarded'
  d.res = why.trim()
  d.by = by
  inLog(by, 'Failed transaction discarded', `${d.id} · ${d.ev}: ${why.trim()}`)
  bump()
  return { msg: `${d.id} discarded` }
}
export function dlqAll(by) {
  const L = dlq().filter((d) => d.st === 'Failed')
  const R = L.map((d) => dlqRetry(d, by))
  const ok = R.filter((r) => r.msg).length
  return ok ? { msg: `${ok} of ${L.length} recovered${ok < L.length ? ' · the rest still fail' : ''}` } : { err: 'None could be recovered' }
}

/* ---------- duplicate prevention ---------- */
export const IDEM = [
  { sys: 'oms', ev: 'order.confirmed', ref: 'SO-311842', why: 'Same idempotency key received twice within 4 s · second copy ignored', t: T0 - 47 * MIN },
  { sys: 'wms', ev: 'picking.completed', ref: NETWORK.orders[3]?.id ?? '', why: 'Retry after timeout · already processed, acknowledged without re-running', t: T0 - 94 * MIN },
  { sys: 'app', ev: 'pod.captured', ref: NETWORK.orders[8]?.id ?? '', why: 'Crew app resent POD after reconnecting · duplicate dropped', t: T0 - 141 * MIN },
]

/* ---------- message history and replay ---------- */
export function history(orders) {
  const bad = failedKeys()
  const out = outEvents(orders).map((e) => ({ ...e, code: bad.has(e.key) ? (e.sys === 'mer' ? 503 : 504) : 200, ms: Math.round(80 + h01(e.key) * 400) }))
  const ids = new Set(orders.map((o) => o.id))
  const oin = omse().filter((e) => !e.o || ids.has(e.o)).map((e) => ({ t: e.t, sys: 'oms', dir: 'In', ev: e.ty, ref: e.o ? ref(fo(e.o) ?? { id: e.o }) : e.ord, key: `oe:${e.id}`, code: e.st === 'Failed' ? 422 : 200, ms: e.ms }))
  const win = wmsEvents(orders).map((e) => ({ ...e, code: 200, ms: Math.round(40 + h01(e.key) * 90) }))
  return [...out, ...oin, ...win].sort((a, b) => b.t - a.t)
}
export function replay(e, by) {
  if (!isUp(e.sys)) return { err: `${sysN(e.sys)} is disconnected · replay once it is back` }
  const d = dlq().find((x) => x.st === 'Failed' && x.key === e.key)
  if (d) return dlqRetry(d, by)
  IDEM.unshift({ sys: e.sys, ev: e.ev, ref: e.ref, why: `Replayed by ${by} · receiver already had it, acknowledged without re-running`, t: now() })
  inLog(by, 'Event replayed', `${e.ev} · ${e.ref} → ${sysN(e.sys)}`)
  bump()
  return { msg: `${e.ev} replayed · acknowledged (idempotent, nothing ran twice)` }
}

/* ---------- connection control ---------- */
export function setConn(k, st, by) {
  const b = stOf(k)
  if (st === 'Connected') delete INTST[k]
  else INTST[k] = st
  inLog(by, st === 'Connected' ? 'Reconnected' : st === 'Degraded' ? 'Degradation simulated' : 'Outage simulated', `${sysN(k)}: ${b} → ${st}`)
  bump()
  return { msg: `${sysN(k)}: ${st.toLowerCase()}` }
}
export const LASTTEST = {}
export function testConn(k, by) {
  if (!isUp(k)) return { err: `${sysN(k)} is disconnected · test call failed` }
  LASTTEST[k] = now()
  inLog(by, 'Connection tested', `${sysN(k)}: ${sysM(k).p95} ms`)
  bump()
  return { msg: `${sysN(k)}: test call OK in ${sysM(k).p95} ms` }
}

/* ---------- API monitoring ---------- */
export const EPS = [['oms', 'POST /v1/oms/events'], ['oms', 'POST /v1/shipments/status'], ['wms', 'POST /v1/wms/events'], ['wms', 'GET /v1/wms/packages/{id}'], ['app', 'POST /v1/crew/scans'], ['app', 'POST /v1/crew/pod'], ['app', 'POST /v1/crew/location'], ['pay', 'POST /v1/vault/cod'], ['erp', 'POST /v1/erp/deposits'], ['mer', 'POST merchant webhooks'], ['hrms', 'POST /v1/hrms/attendance'], ['gps', 'STREAM telematics'], ['sms', 'POST /v1/notify']]
export function endpoints() {
  return EPS.map(([k, p]) => {
    const m = sysM(k, queuedFor(k))
    const h = h01(p)
    const off = m.st === 'Disconnected'
    return { k, p, p50: off ? 0 : Math.round(m.p95 * (0.35 + h * 0.2)), p95: m.p95, err: off ? 100 : +(m.err * (0.6 + h * 0.8)).toFixed(2), av: off ? 0 : +(m.up - h * 0.2).toFixed(2), rpm: Math.round(m.rpm * (0.2 + h)) }
  })
}

/* ---------- credentials ---------- */
const sfx = (s) => (1e5 + Math.floor(h01(s) * 9e5)).toString(36)
export const CREDS = SYS.map(([k, n], i) => ({ k, n, id: `dz_${k}_${sfx(k + 'cr')}`, sec: sfx(k + 'sec').slice(-4), ty: k === 'gps' ? 'mTLS certificate' : k === 'mer' ? 'HMAC signing secret' : 'OAuth client secret', env: 'Production', rot: T0 - (20 + i * 11) * DAY, exp: T0 + (70 - i * 9) * DAY, by: 'Aarav Mehta', prev: null }))
let rotN = 0
export function rotate(c, by, role) {
  if (role !== 'super_admin') return { err: 'Only a super administrator can rotate credentials' }
  c.prev = { id: c.id, until: now() + DAY }
  rotN++
  c.id = `dz_${c.k}_${sfx(c.k + 'cr' + rotN)}`
  c.sec = sfx(c.k + 'sec' + rotN).slice(-4)
  c.rot = now()
  c.exp = now() + 90 * DAY
  c.by = by
  inLog(by, 'Credential rotated', `${c.n}: ${c.prev.id} → ${c.id} (old key valid 24 h)`)
  bump()
  return { msg: `${c.n}: new key issued · old key valid for 24 hours` }
}

/* ---------- schema versions ---------- */
export const SCH = [['order.confirmed', 'oms', '3.2', '3.1, 3.2', 'Compatible', 'Complete'], ['order.modified', 'oms', '2.0', '1.4, 2.0', 'Breaking change in 2.0', 'Migrating · 80% of senders on 2.0'], ['shipment.staged', 'wms', '1.6', '1.5, 1.6', 'Compatible', 'Complete'], ['handover.completed', 'wms', '1.1', '1.1', 'Compatible', 'Complete'], ['pod.captured', 'app', '4.0', '3.9, 4.0', 'Compatible', 'Crew app 4.0 on 96% of devices'], ['cod.collected', 'pay', '2.3', '2.3', 'Compatible', 'Complete'], ['attendance.batch', 'hrms', '1.2', '1.2', 'Compatible', 'Complete'], ['status webhook', 'mer', '1.8', '1.7, 1.8', 'Compatible', '7 merchants still on 1.7'], ['location.ping', 'gps', '1.0', '1.0', 'Compatible', 'Complete']].map((x) => ({ ev: x[0], k: x[1], v: x[2], acc: x[3], cmp: x[4], mig: x[5] }))
export const schemaFails = (s) => dlq().filter((d) => d.ev === s.ev && /schema/i.test(d.err)).length

/* ---------- reconciliation ---------- */
export const RCFIX = {} // order id → time DMS weight was pushed to OMS
export const RC = { at: day0() + 2 * HOUR, by: 'Scheduled job', n: null }
const prevSt = (o) => {
  const L = o.ev.filter((e, i) => i && o.ev[i - 1].s !== e.s)
  return L.length > 1 ? L.at(-2).s : o.ev[0].s
}
export function recon(orders) {
  const bad = dlq().filter((d) => d.st === 'Failed' && d.kind === 'out' && d.sys === 'oms')
  const ids = new Set(orders.map((o) => o.id))
  const M = []
  bad.filter((d) => ids.has(d.o)).forEach((d) => {
    const o = fo(d.o)
    M.push({ k: `st:${o.id}`, kind: 'Status', o, why: `OMS still shows ${(ST[prevSt(o)]?.[0] ?? prevSt(o)).toLowerCase()}; DMS has ${(ST[o.st]?.[0] ?? o.st).toLowerCase()}`, d })
  })
  orders.filter((o) => o.rdm === 'WMS' && (o.rd ?? 9) >= 3 && h01(o.id + 'rc') < 0.03 && !RCFIX[o.id]).forEach((o) => M.push({ k: `wt:${o.id}`, kind: 'Weight', o, why: `OMS weight 0.5 kg (default); WMS packed ${o.wt} kg` }))
  orders.filter((o) => o.st === 'DEL' && o.pay === 'COD' && o.pod?.amt != null && o.pod.amt !== o.cod).forEach((o) => M.push({ k: `cod:${o.id}`, kind: 'COD', o, why: `Collected ${inr(o.pod.amt)} against order COD ${inr(o.cod)}` }))
  const del = orders.filter((o) => o.st === 'DEL')
  const codO = del.filter((o) => o.pay === 'COD')
  const stM = M.filter((x) => x.kind === 'Status')
  const rows = [
    ['Delivered shipments', del.length - stM.filter((x) => x.o.st === 'DEL').length, del.length],
    ['Status in step with OMS', orders.length - stM.length, orders.length],
    ['Packed weight (WMS orders)', orders.filter((o) => o.rdm === 'WMS' && (o.rd ?? 9) >= 3).length - M.filter((x) => x.kind === 'Weight').length, orders.filter((o) => o.rdm === 'WMS' && (o.rd ?? 9) >= 3).length],
    ['COD collected (₹)', codO.reduce((a, o) => a + (o.pod?.amt ?? o.cod), 0), codO.reduce((a, o) => a + o.cod, 0)],
  ]
  return { M, rows }
}
export function rcRun(orders, by) {
  const r = recon(orders)
  RC.at = now()
  RC.by = by
  RC.n = r.M.length
  inLog(by, 'Reconciliation run', `OMS, WMS, finance and DMS compared · ${r.M.length} differences`)
  bump()
  return { msg: `Reconciliation complete · ${r.M.length} difference${r.M.length === 1 ? '' : 's'}` }
}
export function rcFix(x, by) {
  if (x.kind === 'Status') return dlqRetry(x.d, by)
  if (x.kind === 'Weight') {
    if (!isUp('oms')) return { err: 'OMS is disconnected' }
    RCFIX[x.o.id] = now()
    log(x.o, 'Delivez DMS', `Packed weight ${x.o.wt} kg pushed to OMS`)
    inLog(by, 'Reconciliation fix', `${ref(x.o)}: DMS weight pushed to OMS`)
    bump()
    return { msg: `${ref(x.o)}: OMS updated to ${x.o.wt} kg` }
  }
  return { err: 'COD differences are settled in COD & Finance › Reconciliation' }
}

/* ---------- adapters ---------- */
export const ADAPTERS = {
  wms: { k: 'wms', n: 'Delivez WMS', ep: [['POST', '/v1/wms/events', 'Picking, packing, QC and staging events'], ['GET', '/v1/wms/packages/{id}', 'Package dimensions and weight'], ['POST', '/v1/wms/handover', 'Handover confirmation at the dock'], ['POST', '/v1/wms/returns', 'Return received and QC result']], map: [['order_id', 'DMS shipment ID'], ['pack.weight_kg', 'wt'], ['pack.dims_cm', 'dims'], ['staging.lane', 'zone']] },
  oms: { k: 'oms', n: 'Delivez OMS', ep: [['POST', '/v1/oms/events', 'Order confirmed, modified, cancelled, address and payment events'], ['POST', '/v1/shipments/status', 'Milestones back to OMS'], ['GET', '/v1/orders/{ref}', 'Order lookup'], ['POST', '/v1/returns', 'Return authorisation']], map: [['order_ref', 'ref'], ['customer.phone', 'phone'], ['payment.mode', 'pay'], ['delivery.slot', 'slot']] },
  hrms: { k: 'hrms', n: 'HRMS', ep: [['GET', '/v1/hrms/employees', 'Crew master'], ['POST', '/v1/hrms/attendance', 'Daily attendance batch'], ['POST', '/v1/hrms/shifts', 'Rosters'], ['WEBHOOK', 'payroll.ready', 'Payroll run finished']], map: [['employee_id', 'crew ID'], ['station_code', 'station'], ['role', 'Rider, Sorter or Supervisor'], ['punch.geo', 'check-in location']] },
  erp: { k: 'erp', n: 'Finance ERP', ep: [['POST', '/v1/erp/deposits', 'Bank deposits'], ['GET', '/v1/bank/credits', 'Bank credit confirmations'], ['POST', '/v1/erp/settlements', 'Merchant COD settlements'], ['POST', '/v1/erp/invoices', 'Customer invoices']], map: [['deposit_id', 'DEP number'], ['utr', 'bank reference'], ['merchant_id', 'merchant'], ['gstin', 'customer GSTIN']] },
  mer: { k: 'mer', n: 'Merchant systems', ep: [['POST', '/v1/merchant/shipments', 'Merchants book shipments'], ['GET', '/v1/merchant/rates', 'Rate lookup'], ['GET', '/v1/merchant/labels/{awb}', 'Label download'], ['WEBHOOK', 'merchant.status', 'Status updates to the merchant']], map: [['merchant_ref', 'ref'], ['pickup_location', 'merchant address'], ['service', 'opt'], ['cod_amount', 'cod']] },
}
export const syncLog = (k, orders) => history(orders).filter((e) => e.sys === k).slice(0, 8)

// WMS: one readiness step for each WMS order in fulfilment.
export const inFulfil = (orders) => orders.filter((o) => o.st === 'NEW' && o.rdm === 'WMS' && lcStage(o) === 1)
export function wmsSync(orders, by) {
  if (!isUp('wms')) return { err: 'WMS is disconnected' }
  const L = inFulfil(orders)
  L.forEach((o) => readyStep(o))
  inLog(by, 'WMS sync run', `${L.length} events applied`)
  bump()
  return L.length ? { msg: `WMS sync: ${L.length} event${L.length > 1 ? 's' : ''} applied` } : { err: 'No shipment is waiting for a WMS event' }
}
export function wmsTest(i, orders, by) {
  if (!isUp('wms')) return { err: 'WMS is disconnected' }
  const o = inFulfil(orders).find((x) => (x.rd ?? 0) === i)
  if (!o) return { err: 'No shipment is waiting for this event' }
  const n = readyStep(o)
  inLog(by, 'WMS test event', `${n} · ${o.id}`)
  return { msg: `${o.id}: ${n}` }
}

// HRMS: today's attendance batch from Crew Management.
export const HRSYNC = { t: T0 - 8 * MIN, n: 41, by: 'Scheduled job' }
export function hrPush(crewL, by) {
  if (!isUp('hrms')) return { err: 'HRMS is disconnected' }
  HRSYNC.t = now()
  HRSYNC.n = crewL.length
  HRSYNC.by = by
  inLog(by, 'Attendance pushed to HRMS', `${crewL.length} rows`)
  bump()
  return { msg: `${crewL.length} attendance rows sent to HRMS` }
}

// ERP: credited bank deposits are posted to the ledger.
export const ERP = {} // deposit id → posted time
export function erpPost(stations, by) {
  if (!isUp('erp')) return { err: 'Finance ERP is disconnected' }
  const L = DEP.filter((x) => stations.includes(x.stn) && x.st === 'Credited' && !ERP[x.id])
  if (!L.length) return { err: 'No credited deposit waiting to be posted' }
  L.forEach((x) => (ERP[x.id] = now()))
  inLog(by, 'Deposits posted to ERP', L.map((x) => x.id).join(', '))
  bump()
  return { msg: `${L.length} deposit${L.length > 1 ? 's' : ''} posted to the ledger` }
}
export { DEP, MER, merOf }
