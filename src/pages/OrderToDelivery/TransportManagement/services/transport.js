// Transport management rules: movement chain, trip creation, monitoring and incidents, load planning
// and the load simulator, backhaul, milk runs, documents, closure, expenses, schedules, relay,
// consolidation, empty km and multi-modal. Works on the shared trip and bag model in data/hub.js.
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, LANES, NETWORK, RIDERS, VCAP, VCOST, hubDist } from '@/data/network.js'
import { MFS, bagOf, fo, gm, gt, isHL, newBag, newTrip, tripOrders, tripWt } from '@/data/hub.js'
import { FLEET } from '@/data/fleet.js'
import { MERCHANT, PICKUPS } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { DRVS, HUB_FLEET, hubOf, tripKm } from '@/pages/OrderToDelivery/ResourceAssignment/services/resource.js'
import { FD_VT, LH_VT } from '@/pages/OrderToDelivery/OutboundDispatch/services/outbound.js'
import { assignRider, bestRider, recordPod } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { dkm, oxy, routeKm } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { fmtN, plural } from '@/utils/format.js'

export { FD_VT, LH_VT, tripKm, hubOf }
export const now = () => Date.now()
export const H = 36e5
const MIN = 60e3
export const day0 = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime()
const at = (d, h) => d + h * H
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000

/* ---------- shared ---------- */
export const TM_UI = {
  lhTab: '', // tab to open on Line-haul & feeder trips (set by header search)
  chO: '',
  tmn: { fc: '', ids: [], veh: '', drv: '', dep: '', xs: [] },
  tp: { type: 'Single', ids: [] },
  lsim: { src: 'type', vt: 2, trip: '', wt: 420, vol: 2.5, pos: 50, len: 120, ht: 90, lay: 2, ck: { fragile: 1 } },
}
export const hubLabel = (k) => (HUBS[k] ? HUBS[k].name.replace(' Gateway', '') : FCS[k] ? FCS[k].name : STATIONS[k]?.name ?? k)
export const dist = (a, b) => hubDist(hubOf(a), hubOf(b))
export const lh = (a, b) => +(2 + dist(a, b) * 0.045).toFixed(1)
export const KMPL = { '32 ft MXL': 3.5, '32 ft SXL': 3.5, '24 ft': 4.5, '20 ft': 5, '17 ft': 5.5, '14 ft': 7, 'Tata Ace': 14, 'Bolero Pickup': 12, 'Reefer 14 ft': 5.5 }
export const DIESEL = 92
export const VVOL = { '32 ft MXL': 60, '32 ft SXL': 60, '24 ft': 40, '20 ft': 32, '17 ft': 26, 'Tata Ace': 6, 'Bolero Pickup': 7, '14 ft': 18, 'Reefer 14 ft': 16, 'EV cargo loader': 3, 'Cargo 3W': 3.5, 'Air cargo ULD': 10, 'Rail parcel van': 90 }
Object.assign(VCAP, { 'Air cargo ULD': 1500, 'Rail parcel van': 20000, Drone: 5 })
Object.assign(VCOST, { 'Air cargo ULD': 180, 'Rail parcel van': 26, Drone: 8 })
export const tCost = (t) => tripKm(t) * (VCOST[t.vt] || 40)
export const oVol = (o) => {
  const d = String(o.dims).split('×').map(Number)
  return d.length === 3 ? (d[0] * d[1] * d[2]) / 1e6 * o.pcs : 0.02 * o.pcs
}
export const mVol = (m) => (m ? m.ids.map(fo).filter(Boolean).reduce((a, o) => a + oVol(o), 0) * 1.15 : 0)
export const tVol = (t) => +(t.mfs || []).reduce((a, i) => a + mVol(gm(i)), 0).toFixed(1)
export const vSug = (wt, feeder) => {
  const L = (feeder ? FD_VT : LH_VT).slice().sort((a, b) => VCAP[a] - VCAP[b])
  return L.find((v) => VCAP[v] >= wt * 1.15) || L.at(-1)
}
export const tType = (t) => t.type || (t.kind === 'Line-haul' ? 'Intercity' : 'Round')
export const waitBags = (cityOK = () => true) => MFS.filter((m) => m.st === 'Closed' && !m.trip && !m.cb && FCS[m.fc] && cityOK(FCS[m.fc].city))
export const activeTrips = () => NETWORK.trips.filter((t) => t.st !== 'Arrived')
export const bagWt = (L) => +L.reduce((a, m) => a + m.wt, 0).toFixed(1)
export const isLate = (t) => t.dep && t.etd && t.dep > t.etd + 30 * MIN
export const tripOs = (t) => tripOrders(t).filter((o) => !['RTO', 'CXL'].includes(o.st))

export function loadSeq(t) {
  const ms = (t.mfs || []).map(gm).filter(Boolean)
  const st = t.stops || [t.to]
  return ms
    .slice()
    .sort((a, b) => st.indexOf(b.to) - st.indexOf(a.to) || b.wt - a.wt)
    .map((m, i, A) => [m, i < A.length / 3 ? 'Front (loaded first)' : i < (2 * A.length) / 3 ? 'Middle' : 'Rear (door)'])
}

// New planned trip from sealed bags.
export function createTrip(bags, extra = {}) {
  const t = newTrip(bags, 'Planned', { handover: false, ...extra })
  t.etd = extra.etd ?? now() + H
  t.eta = t.etd + t.hrs * H
  bump()
  return t
}

/* ---------- demo freight (runs once) ---------- */
// The sample network has few sealed bags waiting, so seed two bags on a long intercity lane
// (consolidation and rail/air), and return freight for one recently arrived line-haul trip (backhaul).
function seedFreight() {
  if (NETWORK.tmSeed) return
  NETWORK.tmSeed = 1
  let n = 0
  const clone = (o, fc) => {
    n++
    const c = {
      ...o, id: `${o.src}-${249100 + n}`, ref: `${o.ref.slice(0, 3)}${870000 + n}`, awb: `DZ5099${String(100 + n)}${n % 7}`, fc, st: 'MAN', created: now() - 5 * H, items: o.items.map((i) => ({ ...i })),
      notes: [], rider: '', trip: '', mf: '', drs: undefined, pod: undefined, ndr: undefined, cls: undefined, hold: undefined,
    }
    c.ev = [{ t: now() - 5 * H, s: 'RTD', loc: FCS[fc].name, note: 'Packed and ready to dispatch' }, { t: now() - 2 * H, s: 'MAN', loc: FCS[fc].name, note: 'Bagged for line-haul' }]
    NETWORK.orders.push(c)
    return c
  }
  const lane = (fc, city, bags) => {
    const base = NETWORK.orders.filter((o) => o.awb && STATIONS[o.stn].city === city && o.ch !== 'B2B' && o.val <= 50000).slice(0, bags * 2)
    for (let b = 0; b < bags && base.length >= (b + 1) * 2; b++) newBag(fc, city, base.slice(b * 2, b * 2 + 2).map((o) => clone(o, fc)), 'Closed', now() - 2 * H)
  }
  lane('DEL-FC1', 'BLR', 2)
  const t = bhCands(NETWORK.trips).find((c) => !c.bags.length && FCK.some((f) => FCS[f].city === hubOf(c.t.to)))?.t
  if (t) lane(FCK.find((f) => FCS[f].city === hubOf(t.to)), t.from, 1)
}

/* ---------- movement chain ---------- */
export const CHAIN = [
  ['Pickup', 'Merchant or warehouse collection', '/pickup-management/pickup-dashboard'],
  ['Origin hub', 'Sorted, bagged and manifested', '/transport-management/first-mile-operations'],
  ['Line-haul', 'Hub to hub between cities', '/transport-management/line-haul-operations'],
  ['Destination hub', 'Received and sorted to stations', '/transport-management/middle-mile-operations'],
  ['Last mile', 'Station to the customer', '/transport-management/last-mile-operations'],
  ['Final delivery', 'Proof of delivery captured', '/pod-compliance/otp'],
]
export const chStep = (o) => ({ NEW: 0, RTD: 1, MAN: 1, LH: 2, INB: 3, DS: 4, OFD: 4, NDR: 4, HOLD: 4, DEL: 5 })[o.st] ?? -1
export const pkScope = (stations) => PICKUPS.filter((p) => stations.includes(p.stn))
export function chainLive({ orders, trips, stations }) {
  const P = pkScope(stations).filter((p) => ['Requested', 'Assigned'].includes(p.st))
  const n = (f) => orders.filter(f).length
  const lhT = trips.filter((t) => t.kind === 'Line-haul' && t.st === 'Departed').length
  const today = n((o) => o.st === 'DEL' && o.pod && o.pod.t > day0())
  return [
    { v: P.length, sub: `${P.reduce((a, p) => a + p.pk, 0)} packages to collect` },
    { v: n((o) => ['RTD', 'MAN'].includes(o.st)), sub: 'Shipments at origin, bagged or waiting' },
    { v: n((o) => o.st === 'LH'), sub: `${plural(lhT, 'truck')} on the road` },
    { v: n((o) => o.st === 'INB'), sub: 'Arrived, waiting to be sorted' },
    { v: n((o) => ['DS', 'OFD'].includes(o.st)), sub: `${n((o) => o.st === 'OFD')} out for delivery` },
    { v: today, sub: `Delivered today · ${n((o) => o.st === 'NDR')} failed` },
  ]
}
export const WAVES = [9.5, 14.5, 19]
export function cutAfter(t) {
  const d0 = new Date(t).setHours(0, 0, 0, 0)
  for (const h of WAVES) {
    const c = d0 + (h - 1) * H
    if (c >= t) return c
  }
  return d0 + 864e5 + (WAVES[0] - 1) * H
}
export const onTime = (L) => {
  const A = L.filter((t) => t.st === 'Arrived' && t.arr && t.eta)
  return A.length ? Math.round((A.filter((t) => t.arr <= t.eta + 15 * MIN).length / A.length) * 100) : null
}

/* ---------- vendor collections (first mile into the FC) ---------- */
export const VEND = ['Havells warehouse · Noida', 'Philips Lighting DC · Bhiwandi', 'Godrej Interio plant · Shirwal', 'Asian Paints depot · Hoskote', 'Prestige cookware · Hyderabad', 'Bajaj Electricals · Chakan']
export const VST = ['Scheduled', 'Vehicle assigned', 'Collected', 'Received at FC']
const FCK = Object.keys(FCS)
export const VCOL = VEND.map((v, i) => {
  const h = h01(v)
  return {
    id: `VC${610 + i}`, vendor: v, fc: FCK[i % 4], po: `PO-7${String(Math.floor(h * 9999)).padStart(4, '0')}`, ctn: 20 + Math.floor(h * 180), kg: 200 + Math.floor(h01(v + 'k') * 1800),
    slot: ['09:00', '11:30', '14:00', '16:30'][i % 4], st: VST[Math.floor(h01(v + 's') * 4)], vt: h > 0.5 ? '14 ft' : 'Tata Ace', grn: '',
  }
})
export function vcNext(c) {
  const i = VST.indexOf(c.st)
  if (i < 0 || i >= VST.length - 1) return
  c.st = VST[i + 1]
  if (c.st === 'Received at FC') c.grn = `Vendor stock received · GRN for ${c.po}`
  bump()
}

/* ---------- trip creation ---------- */
export const DRIVERS = () => DRVS()
const ymd = (t) => new Date(t).toISOString().slice(0, 10)
export const vBusy = (id) => activeTrips().find((t) => t.veh === id)
export const dBusy = (n) => activeTrips().find((t) => t.drv === n || t.drv2 === n)
export const truckPool = (fc) => {
  const c = FCS[fc]?.city
  return HUB_FLEET.slice().sort((a, b) => (b.base === c) - (a.base === c) || a.cap - b.cap)
}
// Stops: bag destinations sorted by distance from the origin, then the extra stops.
export function tmnStops(fc, bags, xs) {
  const c = FCS[fc]?.city
  const D = [...new Set(bags.map((m) => m.to))].sort((a, b) => dist(c, a) - dist(c, b))
  return [...D, ...xs.filter((x) => !D.includes(x))]
}
export function tmnChecks(s) {
  const bags = s.ids.map(gm).filter(Boolean)
  const wt = bagWt(bags)
  const v = HUB_FLEET.find((f) => f.id === s.veh)
  const d = DRIVERS().find((x) => x.n === s.drv)
  const vb = v && vBusy(v.id)
  const db = d && dBusy(d.n)
  const os = bags.flatMap((m) => m.ids).map(fo).filter(Boolean)
  const ewb = os.filter((o) => o.val > 50000 && !o.ewb)
  return [
    ['Bags selected', bags.length > 0, bags.length ? `${plural(bags.length, 'bag')} · ${fmtN(wt)} kg` : 'Pick at least one sealed bag'],
    ['Vehicle capacity', !!v && wt <= v.cap, v ? `${fmtN(wt)} of ${fmtN(v.cap)} kg` : 'Choose a vehicle'],
    ['Vehicle available', !!v && v.st === 'Active' && !vb, !v ? 'Choose a vehicle' : vb ? `On ${vb.id}` : v.st],
    ['Driver available', !!d && !db && d.exp >= ymd(now()), !d ? 'Choose a driver' : db ? `On ${db.id}` : d.exp < ymd(now()) ? 'Licence expired' : 'Free, licence valid'],
    ['Cargo compatibility', true, 'No cold-chain or dangerous goods in the selection'],
    ['E-way bills', !ewb.length, ewb.length ? `${plural(ewb.length, 'shipment')} over ₹50,000 without an e-way bill` : 'Needed for goods over ₹50,000; checked against each shipment', ewb],
  ]
}
let ewbN = 300
export function genEwb(os) {
  os.forEach((o) => (o.ewb = `EWB ${181200450 + ++ewbN}`))
  bump()
}
export function tmnGo(s) {
  const bags = s.ids.map(gm).filter(Boolean)
  const v = HUB_FLEET.find((f) => f.id === s.veh)
  const [hh, mm] = (s.dep || '00:00').split(':').map(Number)
  let etd = at(day0(), hh + mm / 60)
  if (etd < now()) etd += 864e5
  const stops = tmnStops(s.fc, bags, s.xs)
  const t = createTrip(bags, { veh: v.id, vt: v.t, drv: s.drv, etd })
  const c = FCS[s.fc].city
  t.stops = stops
  t.type = stops.length > 1 ? 'Multi-stop' : stops.some((x) => hubOf(x) !== c) ? 'Intercity' : 'Single'
  const last = stops.at(-1)
  if (!!STATIONS[last] === !!STATIONS[t.to]) t.to = last
  bump()
  return t
}

/* ---------- trip types ---------- */
export const TYPES = [
  ['Single', 'One origin to one destination, one way.'],
  ['Round', 'Out to a destination and back to origin, carrying returns on the way back.'],
  ['Multi-stop', 'One origin, several destinations in order.'],
  ['Intercity', 'Gateway to gateway in another city.'],
]
export function tpGo(type, bags) {
  const fcs = new Set(bags.map((m) => m.fc))
  if (!bags.length) return { err: 'Pick at least one bag' }
  if (fcs.size > 1) return { err: 'Pick bags from one warehouse' }
  const c = FCS[bags[0].fc].city
  const D = [...new Set(bags.map((m) => m.to))].sort((a, b) => dist(c, a) - dist(c, b))
  if (type === 'Single' && D.length > 1) return { err: 'A single trip has one destination' }
  if (type === 'Multi-stop' && D.length < 2) return { err: 'Pick bags for at least two destinations' }
  if (type === 'Intercity' && D.every((x) => hubOf(x) === c)) return { err: 'Intercity needs a destination in another city' }
  const t = createTrip(bags, { vt: vSug(bagWt(bags), D.every((x) => STATIONS[x])) })
  t.type = type
  t.stops = D
  t.to = D.at(-1)
  bump()
  return { t }
}

/* ---------- monitoring ---------- */
export const TINC = []
export const INCT = ['Breakdown', 'Traffic jam', 'Route deviation', 'Unscheduled stop', 'Seal or cargo concern', 'Driver hours near limit', 'Weather or road closure']
export function tPos(t) {
  const a = HUBS[t.from]
  const bh = hubOf(t.to)
  const b = HUBS[bh] || a
  const p = t.st === 'Departed' ? Math.max(0, Math.min(1, (now() - t.dep) / Math.max(1, t.eta - t.dep))) : t.st === 'Arrived' ? 1 : 0
  const x = a.x + (b.x - a.x) * p
  const y = a.y + (b.y - a.y) * p
  const tot = Math.round(hubDist(t.from, bh) * 7)
  const near = Object.keys(HUBS).sort((h1, h2) => Math.hypot(HUBS[h1].x - x, HUBS[h1].y - y) - Math.hypot(HUBS[h2].x - x, HUBS[h2].y - y))[0]
  const nk = Math.round(Math.hypot(HUBS[near].x - x, HUBS[near].y - y) * 7)
  const nm = (k) => HUBS[k].name.replace(' Gateway', '')
  return {
    x, y, p,
    txt: t.kind === 'Feeder' ? `Inside ${nm(t.from)} · ${Math.round(p * 100)}% of route` : t.st === 'Planned' ? `At ${HUBS[t.from].name}` : `${fmtN(tot * p)} of ${fmtN(tot)} km · ${nk < 25 ? 'near' : `${nk} km from`} ${nm(near)}`,
  }
}
export function tincSeed() {
  activeTrips().forEach((t) => {
    if (t.incS || t.st !== 'Departed') return
    t.incS = 1
    const h = h01(t.id + 'inc')
    if (h < 0.35)
      TINC.unshift({ id: `TI${301 + TINC.length}`, trip: t.id, t: t.dep + (0.2 + h) * Math.max(H, t.eta - t.dep) * 0.5, ty: INCT[Math.floor(h * INCT.length * 2.8) % INCT.length], note: 'Reported by driver from the crew app', st: 'Open', dl: Math.round(20 + h * 120) })
  })
}
export const tDelay = (t) => TINC.filter((i) => i.trip === t.id && i.st === 'Open').reduce((a, i) => a + (i.dl || 0), 0)
export function logIncident(t, ty, dl, note) {
  const i = { id: `TI${301 + TINC.length}`, trip: t.id, t: now(), ty, note, st: 'Open', dl: +dl || 0 }
  TINC.unshift(i)
  bump()
  return i
}
export function resolveInc(i) {
  i.st = 'Resolved'
  i.rt = now()
  bump()
}

/* ---------- load planning ---------- */
export function ldFit(t) {
  const w = tripWt(t)
  const v = tVol(t)
  const L = t.kind === 'Feeder' ? FD_VT : LH_VT
  return L.filter((x) => VCAP[x] >= w * 1.1 && (VVOL[x] || 20) >= v * 1.1 && VCAP[x] < (VCAP[t.vt] || 0)).sort((a, b) => VCAP[a] - VCAP[b])[0]
}

/* ---------- load simulator ---------- */
export const VLS = [
  ['Two-wheeler', 'EV scooter', 20, 0.12, 180], ['Electric cargo loader', 'EV cargo loader', 500, 3, 210], ['Cargo 3-wheeler', 'Cargo 3W', 600, 3.5, 230],
  ['Mini-truck (Tata Ace)', 'Tata Ace', 750, 6, 250], ['14 ft truck', '14 ft', 2000, 18, 430], ['17 ft truck', '17 ft', 3000, 26, 520], ['24 ft truck', '24 ft', 5000, 40, 730],
  ['32 ft MXL truck', '32 ft MXL', 7000, 60, 975], ['Refrigerated 14 ft', 'Reefer 14 ft', 2500, 16, 430],
]
export const CARGOK = [['food', 'Food and FMCG'], ['chem', 'Chemicals and cleaning'], ['dg', 'Dangerous goods (batteries, aerosols)'], ['pharma', 'Pharma cold chain'], ['fragile', 'Fragile goods']]
export const BADMIX = [['food', 'chem', 'Food cannot travel with chemicals'], ['food', 'dg', 'Food cannot travel with dangerous goods'], ['pharma', 'chem', 'Pharma cannot travel with chemicals'], ['pharma', 'dg', 'Pharma cannot travel with dangerous goods']]
export function lsimCalc(s) {
  let v = VLS[s.vt]
  let os = []
  let seq = null
  let t = null
  if (s.src === 'trip') {
    t = gt(s.trip)
    if (t) {
      os = tripOs(t)
      const cap = VCAP[t.vt] || 5000
      const vol = VVOL[t.vt] || 30
      v = [t.vt, t.vt, cap, vol, Math.round(Math.cbrt(vol) * 160)]
      seq = loadSeq(t)
    }
  }
  const wt = t ? tripWt(t) : s.wt
  const vol = t ? tVol(t) : s.vol
  const dims = t ? os.map((o) => String(o.dims).split('×').map(Number)).filter((d) => d.length === 3) : []
  const len = t ? Math.max(0, ...dims.map((d) => Math.max(...d))) : s.len
  const ht = t ? Math.max(0, ...dims.map((d) => d[2])) : s.ht
  const ck = t
    ? { fragile: os.some((o) => o.items.some((i) => /glass|lamp|monitor|TV|laptop|phone|watch/i.test(i.n))), food: os.some((o) => o.items.some((i) => /kitchen|food|snack|tea|rice/i.test(i.n))) }
    : s.ck
  const wu = (wt / v[2]) * 100
  const vu = (vol / v[3]) * 100
  const front = Math.round(wt * (1 - s.pos / 100) * 0.9 + wt * 0.1)
  const rear = Math.round(wt - front)
  const fl = v[2] * 0.45
  const rl = v[2] * 0.75
  const bed = v[4]
  const bh = v[1] === 'EV scooter' ? 45 : Math.round(bed * 0.55)
  const bad = BADMIX.filter(([a, b]) => ck[a] && ck[b]).map((x) => x[2]).concat(ck.pharma && !/Reefer/.test(v[1]) ? ['Pharma cold chain needs a refrigerated vehicle'] : [])
  const checks = [
    ['Payload weight', wu <= 100, `${fmtN(wt)} of ${fmtN(v[2])} kg`],
    ['Cubic volume', vu <= 100, `${vol} of ${v[3]} m³`],
    ['Axle loads', front <= fl && rear <= rl, `Front ${fmtN(front)} kg (limit ${fmtN(fl)}) · rear ${fmtN(rear)} kg (limit ${fmtN(rl)})`],
    ['Cargo dimensions', len <= bed && ht <= bh, `Longest item ${len} cm in a ${bed} cm bed · tallest ${ht} of ${bh} cm`],
    ['Stacking restrictions', !(ck.fragile && s.lay > 2 && !t), ck.fragile ? (t ? 'Fragile items flagged for the top layer' : `Fragile goods in ${s.lay} layers: ${s.lay > 2 ? 'more than 2 layers not allowed' : 'top layer only'}`) : 'No stacking limits for this cargo'],
    ['Unloading sequence', true, seq ? `${seq.length} bags placed so the first stop is nearest the door` : 'Choose a planned trip to check the loading order'],
    ['Incompatible cargo', !bad.length, bad.join('; ') || 'No incompatible combinations'],
  ]
  return { v, t, wt, vol, wu, vu, checks, seq, front, rear }
}

/* ---------- schedules ---------- */
export const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const SCHED = LANES.slice(0, 10).flatMap(([a, b], i) =>
  [[a, b], [b, a]].map(([x, y], j) => ({ id: `SCH-${x}-${y}`, from: x, to: y, days: i % 3 === 2 ? [1, 3, 5] : [0, 1, 2, 3, 4, 5, 6], dep: j ? '20:30' : '21:00', vt: hubDist(x, y) * 7 > 200 ? '32 ft MXL' : '24 ft', on: 1 })),
)
export const SGEN = {}
const depH = (s) => +s.dep.slice(0, 2) + +s.dep.slice(3) / 60
export function nextDep(s) {
  for (let i = 0; i < 8; i++) {
    const d = day0() + i * 864e5
    const dt = at(d, depH(s))
    if (s.days.includes(new Date(d).getDay()) && dt > now()) return dt
  }
  return 0
}
export const runsToday = (s) => s.on && s.days.includes(new Date().getDay())
export const schedOf = (a, b) => SCHED.find((s) => s.on && s.from === a && s.to === b)
export function schNew(f, t, dep, vt) {
  if (!f || !t || f === t) return { err: 'Pick two different hubs' }
  SCHED.push({ id: `SCH-${f}-${t}-${SCHED.length + 1}`, from: f, to: t, days: [0, 1, 2, 3, 4, 5, 6], dep, vt, on: 1 })
  bump()
  return {}
}
export function schGen(cityOK) {
  let n = 0
  let skip = 0
  SCHED.filter((s) => runsToday(s) && (cityOK(s.from) || cityOK(s.to)) && !SGEN[s.id + day0()]).forEach((s) => {
    SGEN[s.id + day0()] = 1
    const W = waitBags().filter((m) => FCS[m.fc].city === s.from && m.to === s.to && !STATIONS[m.to])
    if (!W.length) return skip++
    const bags = W.filter((m) => m.fc === W[0].fc)
    const t = createTrip(bags, { vt: s.vt, sched: s.id, etd: at(day0(), depH(s)) })
    t.eta = t.etd + t.hrs * H
    n++
  })
  bump()
  return { n, skip }
}

/* ---------- driver relay ---------- */
export function relayHub(t) {
  const a = HUBS[t.from]
  const b = HUBS[hubOf(t.to)]
  if (!a || !b) return null
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  return Object.keys(HUBS)
    .filter((h) => h !== t.from && h !== hubOf(t.to))
    .sort((x, y) => Math.hypot(HUBS[x].x - mx, HUBS[x].y - my) - Math.hypot(HUBS[y].x - mx, HUBS[y].y - my))[0]
}
export const needRelay = (t) => t.kind === 'Line-haul' && (t.hrs || 0) > 10 && !/Air|Rail/.test(t.vt)
const otherDrv = (t) => {
  const L = DRIVERS().map((d) => d.n).filter((n) => n !== t.drv && !dBusy(n))
  return L[Math.floor(Math.random() * L.length)] || DRIVERS()[0].n
}
export function rlPlan(t) {
  t.relayPlan = { at: relayHub(t), drv: otherDrv(t) }
  bump()
  return t.relayPlan
}
export function rlDo(t) {
  const p = t.relayPlan || { at: relayHub(t), drv: otherDrv(t) }
  t.relay = { at: p.at, drv: p.drv, from: t.drv, t: now() }
  bump()
  return t.relay
}

/* ---------- expenses ---------- */
export const TEXP = {}
export function expEst(t) {
  const km = tripKm(t) * (tType(t) === 'Round' ? 2 : 1)
  const air = t.vt === 'Air cargo ULD'
  const rail = t.vt === 'Rail parcel van'
  const fuel = air || rail ? 0 : (km / (KMPL[t.vt] || 5)) * DIESEL
  const toll = t.kind === 'Line-haul' && !air && !rail ? km * (/32|24/.test(t.vt) ? 3.1 : 2.2) : 0
  const park = 150 * ((t.stops || [1]).length + 1)
  const allow = Math.max(1, Math.ceil((t.hrs || 2) / 24)) * 650 * (t.relay || t.relayPlan ? 2 : 1)
  const frt = air || rail ? tripWt(t) * (air ? 38 : 6) : 0
  return { fuel, toll, park, allow, frt, tot: fuel + toll + park + allow + frt }
}
export const expOf = (t) => TEXP[t.id]
export const expTot = (x) => x.fuel + x.toll + x.park + x.allow + x.frt
export function exSub(t) {
  const e = expEst(t)
  const f = 0.88 + Math.random() * 0.3
  TEXP[t.id] = { fuel: Math.round(e.fuel * f), toll: Math.round(e.toll), park: Math.round(e.park * f), allow: e.allow, frt: Math.round(e.frt), st: 'Submitted', rc: 4 }
  bump()
}
export function exOk(t) {
  TEXP[t.id].st = 'Approved'
  bump()
}

/* ---------- trip closure ---------- */
export const POU = [['seal', 'Seal checked at destination'], ['bags', 'All bags counted off the vehicle'], ['photo', 'Unloading photo uploaded'], ['sign', 'Receiving supervisor signed']]
export const planKm = (t) => tripKm(t) * (tType(t) === 'Round' ? 2 : 1)
export const allBagsIn = (t) => (t.mfs || []).every((i) => ['Received', 'Reconciled'].includes(gm(i)?.st) || gm(i)?.rec)
export function tcForm(t) {
  const e = expEst(t)
  const km = Math.round(planKm(t) * (1 + h01(t.id + 'km') * 0.08))
  return { id: t.id, km, fuel: Math.round(e.fuel), toll: Math.round(e.toll), oth: Math.round(e.park + e.allow + e.frt), pou: { seal: t.sealOk === true, bags: allBagsIn(t), photo: false, sign: false } }
}
export function tcGo(t, f, by) {
  if (!POU.every(([k]) => f.pou[k]) || !(+f.km > 0)) return { err: 'Proof of unloading is incomplete' }
  t.cls = { t: now(), km: +f.km, fuel: +f.fuel, toll: +f.toll, oth: +f.oth, by, pou: { ...f.pou } }
  if (!TEXP[t.id]) {
    const e = expEst(t)
    TEXP[t.id] = { fuel: +f.fuel, toll: +f.toll, park: Math.round(e.park), allow: Math.round(e.allow), frt: Math.round(e.frt), st: 'Submitted', rc: 3 }
  }
  bump()
  return {}
}

/* ---------- documents ---------- */
const SEQX = { lr: 55000 }
export function lrGen(t) {
  t.lr = `LR/${FCS[t.fc]?.city ?? t.from}/${++SEQX.lr}`
  bump()
  return t.lr
}
export function ewbB(t) {
  t.ewbB = now()
  bump()
}
export const ewbsOf = (t) => tripOs(t).filter((o) => o.ewb)
export const hovOk = (t) => t.hov?.ok || (t.handover && typeof t.handover === 'number' ? t.handover : 0)

/* ---------- backhaul and empty km ---------- */
export function bhCands(trips) {
  return trips
    .filter((t) => t.kind === 'Line-haul' && t.st === 'Arrived' && t.arr && now() - t.arr < 72 * H && !t.bh && !NETWORK.trips.some((x) => x !== t && x.veh === t.veh && (x.etd || 0) > t.arr))
    .map((t) => ({
      t,
      bags: waitBags().filter((m) => FCS[m.fc].city === hubOf(t.to) && hubOf(m.to) === t.from && !STATIONS[m.to]),
      rto: NETWORK.orders.filter((o) => o.st === 'RTO' && FCS[o.fc].city === t.from && STATIONS[o.stn].city === hubOf(t.to)).length,
    }))
}
export function bhGo(c) {
  const { t, bags, rto } = c
  if (bags.length) {
    const L = bags.filter((m) => m.fc === bags[0].fc)
    const n = createTrip(L, { veh: t.veh, vt: t.vt, drv: t.drv, bhOf: t.id })
    t.bh = n.id
    bump()
    return `${n.id}: ${t.veh} carries ${plural(L.length, 'bag')} back`
  }
  if (rto) {
    t.bh = 'RTO load'
    bump()
    return `${t.veh} carries ${plural(rto, 'return')} back`
  }
  return ''
}

/* ---------- freight consolidation ---------- */
export function cargoCls(m) {
  const os = m.ids.map(fo).filter(Boolean)
  return os.some((o) => o.val > 50000) ? 'High value' : os.some((o) => o.ch === 'B2B') ? 'B2B palletised' : os.some((o) => o.items.some((i) => /EL-/.test(i.sku))) ? 'Fragile' : 'General'
}
export const COMPAT = { 'High value': ['High value', 'Fragile'], 'B2B palletised': ['B2B palletised', 'General'], Fragile: ['Fragile', 'General', 'High value'], General: ['General', 'Fragile', 'B2B palletised'] }
export function consLanes(cityOK) {
  const g = {}
  waitBags(cityOK).forEach((m) => (g[`${FCS[m.fc].city}>${hubOf(m.to)}`] ??= []).push(m))
  return Object.entries(g)
    .filter(([, L]) => L.length >= 2)
    .map(([k, L]) => {
      const [a, b] = k.split('>')
      const cls = [...new Set(L.map(cargoCls))]
      const ok = cls.every((x) => cls.every((y) => COMPAT[x].includes(y)))
      const km = a === b ? 35 : Math.round(hubDist(a, b) * 7)
      return { k, a, b, L, cls, ok, wt: bagWt(L), saved: L.length - 1, saving: (L.length - 1) * km * 30 }
    })
}
export function consT(r) {
  const L = r.L.filter((m) => m.fc === r.L[0].fc)
  const D = [...new Set(L.map((m) => m.to))]
  const t = createTrip(L, { vt: vSug(bagWt(L), D.every((x) => STATIONS[x])) })
  if (D.length > 1) {
    t.type = 'Multi-stop'
    t.stops = D
  }
  bump()
  return { t, n: L.length }
}

/* ---------- multi-modal ---------- */
export const MODES = [['Road', 'Truck, door to door'], ['Rail', 'Parcel van on scheduled trains, lanes over 700 km'], ['Air', 'Cargo ULD on scheduled flights, lanes over 900 km'], ['Drone', 'Approved corridors only, under 5 kg, under 15 km']]
export function modeOpts(m) {
  const a = FCS[m.fc].city
  const b = hubOf(m.to)
  const d = hubDist(a, b) * 7
  const w = m.wt
  const L = [['Road', lh(a, b), w * 4.2]]
  if (d > 700) L.push(['Rail', +(d / 55 + 8).toFixed(1), w * 6 + 800])
  if (d > 900) L.push(['Air', 8, w * 38])
  return L
}
export const DRONEC = [
  { id: 'DC-BLR-01', n: 'Bengaluru FC → Whitefield DS', km: 12, ref: 'DGCA/BVLOS/2026/114', st: 'Approved' },
  { id: 'DC-HYD-01', n: 'Hyderabad FC → Madhapur DS', km: 14, ref: 'DGCA/BVLOS/2026/131', st: 'Approved' },
  { id: 'DC-BOM-01', n: 'Mumbai FC → Powai DS', km: 21, ref: 'Application filed', st: 'Pending' },
]
export const droneOK = (o) => o.st === 'DS' && o.wt <= 5 && o.ch !== 'B2B' && !o.rider && DRONEC.some((c) => c.st === 'Approved' && c.n.includes(STATIONS[o.stn].name))
export function modeGo(m, opt) {
  const air = opt[0] === 'Air'
  const r = Math.floor(Math.random() * 9000)
  const t = createTrip([m], { vt: air ? 'Air cargo ULD' : 'Rail parcel van', veh: air ? `AI-${100 + (r % 900)} ULD` : `Train 1${String(r).padStart(4, '0')}`, drv: air ? 'Air India Cargo' : 'Indian Railways parcel', mode: opt[0] })
  t.hrs = opt[1]
  t.eta = t.etd + t.hrs * H
  const pk = tripOs(t).reduce((a, o) => a + o.pcs, 0)
  t.hov = { sc: pk, id: true, cu: true, ok: now() }
  t.handover = now()
  bump()
  return t
}
export function droneGo(o) {
  const d = `Drone UAV-0${1 + Math.floor(Math.random() * 3)}`
  assignRider(o, d)
  o.ev.push({ t: now(), s: o.st, loc: STATIONS[o.stn].name, note: 'Dispatched by drone on an approved corridor · ETA 18 min' })
  bump()
}

/* ---------- milk runs ---------- */
export const MILK = []
const pxy = (p) => {
  const a = h01(p.id) * 6.28
  const r = 1 + h01(p.id + 'r') * 6
  return [Math.cos(a) * r, Math.sin(a) * r]
}
export function milkPlan(k, orders) {
  const P = PICKUPS.filter((p) => p.stn === k && ['Requested', 'Assigned'].includes(p.st) && !p.milk && !MERCHANT.hold[p.mer])
  const D = orders.filter((o) => o.st === 'DS' && o.stn === k && !o.hold && !o.rider).slice(0, 10)
  const L = [...P.map((p) => ({ k: 'P', id: p.id, xy: pxy(p) })), ...D.map((o) => ({ k: 'D', id: o.id, xy: oxy(o) }))]
  const stops = []
  let c = [0, 0]
  while (L.length) {
    L.sort((a, b) => dkm(c, a.xy) - dkm(c, b.xy))
    const n = L.shift()
    stops.push(n)
    c = n.xy
  }
  return { P, D, stops, km: routeKm(stops.map((s) => s.xy)) }
}
export function mkGo(k, plan) {
  const r = bestRider(plan.D[0] ?? { stn: k })[0] ?? RIDERS[k][0]
  const veh = FLEET.find((f) => f.base === k && f.t === 'Electric cargo loader')?.id ?? 'Station van'
  const run = { id: `MR${800 + MILK.length + 1}`, stn: k, r, veh, stops: plan.stops.map(({ k: kk, id }) => ({ k: kk, id })), done: 0, t: now() }
  MILK.push(run)
  plan.P.forEach((p) => Object.assign(p, { st: 'Assigned', r, milk: run.id }))
  plan.D.forEach((o) => assignRider(o, r))
  bump()
  return run
}
export function mkStop(run) {
  const s = run.stops[run.done]
  if (!s) return
  if (s.k === 'P') {
    const p = PICKUPS.find((x) => x.id === s.id)
    if (p) Object.assign(p, { st: 'Picked', got: p.pk, sc: Array.from({ length: p.pk }, (_, i) => `${p.id}-${i + 1}`) })
  } else {
    const o = fo(s.id)
    if (o && o.st === 'OFD') recordPod(o)
  }
  run.done++
  bump()
}

/* ---------- line-haul & feeder trips ---------- */
export const bagsOf = (t) => (t.mfs || []).map(gm).filter(Boolean)
export const manifestIds = (t) => bagsOf(t).map(bagOf)
export { isHL, gm, gt, fo, tripWt, tripOrders, bagOf }

seedFreight()
