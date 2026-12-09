// Outbound dispatch rules: lanes and departure schedule, vehicle sizing, the nine readiness checks,
// vehicle documents, trip creation and gate-out.
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { NETWORK, VCAP } from '@/data/network.js'
import { MFS, SEQ, bagOf, gm, gt, loadOk, newTrip, tripOrders } from '@/data/hub.js'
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

export const OB_UI = { obo: '', obt: '', bf: 'all', vt: {} }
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
export const laneKey = (m) => (STATIONS[m.to] ? `F|${m.fc}|${m.to}` : `L|${m.fc}|${m.to}`)
export const obBags = (k) => MFS.filter((m) => m.fc === k && !m.cb && (!m.trip || gt(m.trip)?.st === 'Planned') && m.st !== 'Received')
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

export function createTripForBags(bags, vt) {
  const t = newTrip(bags, 'Planned', { vt })
  t.etd = Math.max(Date.now() + 20 * 60e3, obNext(t.to))
  t.eta = t.etd + t.hrs * 36e5
  bags.forEach((m) => (m.st = 'Closed'))
  bump()
  return t
}
export function splitBag(m) {
  const half = m.ids.splice(Math.ceil(m.ids.length / 2))
  const os = (ids) => ids.map((id) => NETWORK.orders.find((o) => o.id === id))
  const n = { ...m, id: `MF${++SEQ.mf}`, ids: half, seal: `BS${400000 + Math.floor(Math.random() * 599999)}`, t: Date.now(), ct: Date.now() }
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
export const newVehicleNo = (t) => `${{ BLR: 'KA', BOM: 'MH', DEL: 'HR', HYD: 'TS', MAA: 'TN', CCU: 'WB', NAG: 'MH' }[t.from] ?? 'KA'} ${String(10 + Math.floor(Math.random() * 40))} ${['AB', 'GT', 'HM', 'KL'][Math.floor(Math.random() * 4)]} ${1000 + Math.floor(Math.random() * 8999)}`
