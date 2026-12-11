// Outbound dispatch rules: lanes and departure schedule, vehicle sizing, the nine readiness checks,
// vehicle documents, trip creation and gate-out.
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, NETWORK, SEED_SEQ, VCAP } from '@/data/network.js'
import { MFS, SEQ, bagOf, createManifests, gm, gt, isHL, loadOk, newTrip, tripOrders, tripWt } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { outChecks } from '@/pages/OrderToDelivery/HubOperations/services/hubOps.js'
import { plural } from '@/utils/format.js'

export const FD_VT = ['Tata Ace', 'Bolero Pickup', '14 ft']
export const LH_VT = ['32 ft MXL', '32 ft SXL', '24 ft', '20 ft', '17 ft']
export const DOCKS = Array.from({ length: 8 }, (_, i) => `DOCK-${i + 1}`)
export const DELAY_REASONS = ['Late cut-off volume', 'Vehicle reported late', 'Driver unavailable', 'Documents pending', 'Waiting for bags']
const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
const day0 = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime()
const hr = (t) => new Date(t).getHours() + new Date(t).getMinutes() / 60

export const OB_UI = { obo: '', obt: '', bf: '', vt: {} }
export const OBX_STORE = {}
export const OBX = (id) => (OBX_STORE[id] ??= {})
export const OBLOG = []
export const VALID_DOCS = {} // replacement vehicles with verified documents

export const hovOkFn = (t) => !!t.hov?.ok
export const obOrigins = (cityOK) => Object.keys(FCS).filter((k) => cityOK(FCS[k].city))
export function obO(cityOK) {
  const L = obOrigins(cityOK)
  if (!L.includes(OB_UI.obo)) OB_UI.obo = L.find((k) => NETWORK.orders.some((o) => o.fc === k && o.st === 'RTD')) || L[0]
  return OB_UI.obo
}
export const obLane = (to) => (STATIONS[to] ? 'Feeder' : 'Line-haul')
export const obDeps = (to) => (STATIONS[to] ? [10, 14, 18] : [21])
export function obNext(to) {
  const h = hr(Date.now())
  const n = obDeps(to).find((x) => x - 1 > h)
  return n !== undefined ? day0() + n * 36e5 : day0() + 864e5 + obDeps(to)[0] * 36e5
}
export function obVt(to, wt) {
  const L = (STATIONS[to] ? FD_VT : LH_VT).slice().sort((a, b) => VCAP[a] - VCAP[b])
  return L.find((v) => VCAP[v] >= wt * 1.1) || L.at(-1)
}
export const laneKey = (m) => (m.direct ?? STATIONS[m.to] ? `F|${m.fc}|${m.to}` : `L|${FCS[m.fc]?.city ?? m.fc}|${m.to}`)
export const obBags = (k) => MFS.filter((m) => m.fc === k && !m.cb && (!m.trip || gt(m.trip)?.st === 'Planned'))
export const obTrips = (k) => NETWORK.trips.filter((t) => t.fc === k && t.st === 'Planned')
export const departedToday = (k) => NETWORK.trips.filter((t) => t.fc === k && t.dep >= day0())

export function obDocs(t) {
  const ov = VALID_DOCS[t.veh]
  const h = h01(`${t.veh}dc`)
  return [['Fitness certificate', ov || h > 0.12], ['Insurance', ov || h < 0.92], ['National permit', ov || t.kind === 'Feeder' || h > 0.05], ['Pollution certificate', ov || h < 0.96 || h > 0.98]]
}

// [label, ok, detail, fix]
export function obReady(t) {
  const ms = (t.mfs || []).map(gm).filter(Boolean)
  const os = tripOrders(t).filter((o) => !['RTO', 'CXL'].includes(o.st))
  const oc = outChecks(t)
  const x = OBX(t.id)
  const d = obDocs(t)
  const ewb = os.filter((o) => o.val > 50000 && !o.ewb)
  const sealed = ms.filter((m) => m.seal && !['Open', 'Ready to seal'].includes(m.st)).length
  return [
    ['Bags assigned', ms.length > 0, ms.length ? `${plural(ms.length, 'bag')} · ${os.length} shipments` : 'No bags on this trip', 'obLoad'],
    ['Bags sealed', sealed === ms.length, `${sealed} of ${ms.length} sealed`, 'obBag'],
    ['Outbound scan', oc[2][1] && oc[3][1], `${oc[2][2]} · ${oc[3][2]}`, 'obScan'],
    ['Load within capacity', loadOk(t) && !os.some((o) => o.blk), oc[4][2], 'obLoad'],
    ['Warehouse handover', hovOkFn(t), hovOkFn(t) ? 'Released by WMS, custody accepted' : 'Waiting for WMS release and custody acceptance', 'obHov'],
    ['Driver custody', oc[5][1], oc[5][2], 'obDrv'],
    ['Vehicle documents', d.every((z) => z[1]), d.filter((z) => !z[1]).map((z) => `${z[0]} expired`).join(', ') || 'Fitness, insurance, permit and pollution certificates valid', 'obVeh'],
    ['E-way bills', !ewb.length, ewb.length ? `${plural(ewb.length, 'shipment')} over ₹50,000 without an e-way bill` : 'Generated for every shipment over ₹50,000', 'obEwb'],
    ['Vehicle sealed', !!x.vs, x.vs ? `Seal ${t.seal} applied by ${x.vs.by}` : `Apply seal ${t.seal} after loading`, 'obVs'],
  ]
}
export const obOk = (t) => obReady(t).every((c) => c[1])

const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1))
const pick = (a) => a[Math.floor(Math.random() * a.length)]
const DRIVERS = ['Baldev Singh', 'Murugan S', 'Rajesh Yadav', 'Sukhwinder Gill', 'Anil Pawar', 'Venkatesh R', 'Shaikh Javed', 'Ramesh Bhat']
const PLATE = { BLR: 'KA', BOM: 'MH', DEL: 'HR', HYD: 'TS', MAA: 'TN', CCU: 'WB', NAG: 'MH' }
// A new vehicle registration at a gateway city (artifact veh()).
export const vehNo = (h) => `${PLATE[h] ?? 'KA'} ${String(ri(1, 52)).padStart(2, '0')} ${pick(['AB', 'CD', 'EF', 'GT', 'HM', 'KL'])} ${ri(1000, 9999)}`
export const nextEwb = () => `EWB ${(SEQ.ewb = (SEQ.ewb ?? SEED_SEQ.ewb) + 1)}${ri(100, 999)}`
export const hubN = (h) => HUBS[h]?.name ?? h

// Bag the ready shipments of a lane; same-city hyperlocal orders skip the bag and go straight to the rider queue.
export function obManifests(orders) {
  const ok = orders.filter((o) => o.st === 'RTD' && !o.blk && !o.bagO)
  ok.filter(isHL).forEach((o) => {
    o.hl = 1
    o.st = 'DS'
    o.ev.push({ t: Date.now(), s: 'DS', loc: FCS[o.fc].name, note: `Hyperlocal: hub transfer bypassed · direct rider dispatch from ${FCS[o.fc].name}` })
  })
  const ms = createManifests(ok.filter((o) => !isHL(o)))
  ms.forEach((m) => (m.ct = Date.now()))
  bump()
  return ms
}

// Trip for sealed bags (artifact createTrip): new vehicle and driver, leaves at the next departure.
export function createTripForBags(bags, vt) {
  const from = FCS[bags[0].fc]?.city ?? bags[0].fc
  const t = newTrip(bags, 'Planned', { vt, veh: vehNo(from), drv: pick(DRIVERS), ph: `+91 9${ri(100000000, 999999999)}`, seal: `TS${ri(1000000, 9999999)}`, eta: 0, dep: 0, arr: 0, sealOk: null })
  t.etd = Math.max(Date.now() + 20 * 60e3, obNext(t.to))
  t.eta = t.etd + t.hrs * 36e5
  bags.forEach((m) => (m.st = 'Loaded'))
  bump()
  return t
}
export function splitBag(m) {
  const half = m.ids.splice(Math.ceil(m.ids.length / 2))
  const os = (ids) => ids.map((id) => NETWORK.orders.find((o) => o.id === id))
  const n = { ...m, id: `MF${++SEQ.mf}`, ids: half, seal: `BS${ri(400000, 999999)}`, t: Date.now(), ct: Date.now() }
  m.wt = +os(m.ids).reduce((a, o) => a + o.wt, 0).toFixed(1)
  n.wt = +os(half).reduce((a, o) => a + o.wt, 0).toFixed(1)
  MFS.push(n)
  os(half).forEach((o) => {
    o.mf = n.id
    o.ev.push({ t: Date.now(), s: o.st, loc: FCS[m.fc].name, note: `Moved from ${bagOf(m)} to ${bagOf(n)}: bag split for weight` })
  })
  bump()
  return n
}

// Seal an open outbound bag (keeps a seal already printed on it).
export function sealObBag(m) {
  m.st = 'Closed'
  m.seal ||= `BS${ri(400000, 999999)}`
  m.t = Date.now()
  bump()
}
const setTrip = (m, id) => m.ids.forEach((x) => { const o = NETWORK.orders.find((y) => y.id === x); if (!o) return; if (id) o.trip = id; else delete o.trip })
// Take a bag off its planned trip; a trip left with no bags is cancelled. Returns true when the trip went.
export function unloadBag(m) {
  const t = gt(m.trip)
  t.mfs = t.mfs.filter((x) => x !== m.id)
  m.trip = ''
  m.st = 'Closed'
  setTrip(m, '')
  const gone = !t.mfs.length
  if (gone) NETWORK.trips.splice(NETWORK.trips.indexOf(t), 1)
  bump()
  return gone
}
// Put the sealed waiting bags for the trip's destination on it, up to vehicle capacity. Returns [added, offered].
export function addWaitingBags(t) {
  const ms = obBags(t.fc).filter((m) => !m.trip && !['Open', 'Ready to seal'].includes(m.st) && m.to === t.to)
  let n = 0
  ms.forEach((m) => {
    if (tripWt(t) + m.wt > (VCAP[t.vt] || 5000)) return
    t.mfs.push(m.id)
    m.trip = t.id
    m.st = 'Loaded'
    setTrip(m, t.id)
    n++
  })
  bump()
  return [n, ms.length]
}
