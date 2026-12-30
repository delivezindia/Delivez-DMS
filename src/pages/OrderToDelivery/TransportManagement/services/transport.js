// Transport management rules: movement chain, trip creation, monitoring and incidents, load planning
// and the load simulator, backhaul, milk runs, documents, closure, expenses, schedules, relay,
// consolidation, empty km and multi-modal. Works on the shared trip and bag model in data/hub.js.
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, LANES, NETWORK, VCAP, VCOST, hubDist } from '@/data/network.js'
import { MFS, bagOf, fo, gm, gt, isHL, newTrip, pkgs, tripOrders, tripWt } from '@/data/hub.js'
import { FLEET } from '@/data/fleet.js'
import { PICKUPS } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { hubOf, tripKm } from '@/pages/OrderToDelivery/ResourceAssignment/services/resource.js'
import { FD_VT, LH_VT, vehNo } from '@/pages/OrderToDelivery/OutboundDispatch/services/outbound.js'
import { recordPod } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { dkm, oxy, routeKm } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { fmtN, plural } from '@/utils/format.js'
// integrations.js reads lifecycle.js at load time and lifecycle reaches this module: load it lazily to avoid an init-order cycle.
let wLog = () => {}
import('@/pages/System/Integrations/services/integrations.js').then((m) => { wLog = m.wLog })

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
  tmn: null, // Trip creation draft; TripCreation fills it on first use (a nested literal here was dropped by the production minifier)
  tp: { type: 'Multi-stop', ids: [] },
  lsim: { src: 'type', vt: 2, trip: '', wt: 350, vol: 1.8, pos: 50, len: 120, ht: 90, lay: 2, ck: { fragile: 1 } },
}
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
// Sealed bags waiting for a vehicle (artifact waitBags = MF() filtered). Pass the bags in scope (useTM().bags);
// a cityOK function (older callers) filters every bag by its FC city instead.
export const waitBags = (src = () => true) =>
  Array.isArray(src)
    ? src.filter((m) => m.st === 'Closed' && !m.trip && !m.cb && FCS[m.fc])
    : MFS.filter((m) => m.st === 'Closed' && !m.trip && !m.cb && FCS[m.fc] && src(FCS[m.fc].city))
export const activeTrips = () => NETWORK.trips.filter((t) => t.st !== 'Arrived')
export const bagWt = (L) => +L.reduce((a, m) => a + m.wt, 0).toFixed(1)
export const tripOs = (t) => tripOrders(t).filter((o) => !['RTO', 'CXL'].includes(o.st))

export function loadSeq(t) {
  const ms = (t.mfs || []).map(gm).filter(Boolean)
  const st = t.stops || [t.to]
  return ms
    .slice()
    .sort((a, b) => st.indexOf(b.to) - st.indexOf(a.to) || b.wt - a.wt)
    .map((m, i, A) => [m, i < A.length / 3 ? 'Front (loaded first)' : i < (2 * A.length) / 3 ? 'Middle' : 'Rear (door)'])
}

// New planned trip from sealed bags (artifact createTrip): vehicle, driver, phone and seal default
// to a fresh draw; leaves in 40 minutes; the bags are loaded.
const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1))
const pick = (L) => L[Math.floor(Math.random() * L.length)]
export const DRV8 = ['Baldev Singh', 'Murugan S', 'Rajesh Yadav', 'Sukhwinder Gill', 'Anil Pawar', 'Venkatesh R', 'Shaikh Javed', 'Ramesh Bhat']
export const newPh = () => `+91 9${ri(100000000, 999999999)}`
export const newSeal = () => `TS${ri(1000000, 9999999)}`
export function createTrip(bags, extra = {}) {
  const from = FCS[bags[0].fc]?.city ?? bags[0].fc
  const feeder = !!STATIONS[bags[0].to]
  const t = newTrip(bags, 'Planned', {
    handover: false, veh: vehNo(from), vt: pick(feeder ? FD_VT : LH_VT), drv: pick(DRV8), ph: newPh(), seal: newSeal(), eta: 0, dep: 0, arr: 0, sealOk: null, ...extra,
  })
  t.etd = extra.etd ?? now() + 40 * MIN
  t.eta = t.etd + t.hrs * H
  bags.forEach((m) => (m.st = 'Loaded'))
  bump()
  return t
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
    id: `VC${610 + i}`, v, fc: FCK[i % 4], po: `PO-${70000 + Math.floor(h * 9999)}`, pk: Math.round(20 + h * 180), wt: Math.round(200 + h * 1800),
    slot: ['09:00', '11:30', '14:00', '16:30'][i % 4], st: VST[Math.floor(h * 4)], veh: h < 0.5 ? 'Tata Ace' : '14 ft',
  }
})
export function vcNext(c) {
  const i = VST.indexOf(c.st)
  if (i < 0 || i >= VST.length - 1) return
  c.st = VST[i + 1]
  if (c.st === 'Received at FC') wLog('Return received', c.id, `Vendor stock received · GRN for ${c.po}`)
  bump()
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
    txt: t.kind === 'Feeder' ? `Inside ${nm(t.from)} · ${Math.round(p * 100)}% of route` : t.st === 'Planned' ? `At ${HUBS[t.from].name}` : `${Math.round(tot * p)} of ${fmtN(tot)} km · ${nk < 25 ? 'near' : `${nk} km from`} ${nm(near)}`,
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
    ? { fragile: os.some((o) => o.items.some((i) => /glass|lamp|monitor|TV|laptop/i.test(i.n))), food: os.some((o) => o.items.some((i) => /kitchen|food|snack|tea/i.test(i.n))) }
    : s.ck
  return lsimCheck(s, { v, t, wt, vol, len, ht, ck, seq })
}
// The checks on one load (artifact lsimCalc body); live trips pass their own vehicle, load and bag order.
export function lsimCheck(s, { v, t, wt, vol, len, ht, ck, seq }) {
  const wu = (wt / v[2]) * 100
  const vu = (vol / v[3]) * 100
  const front = Math.round(wt * (1 - s.pos / 100) * 0.9 + wt * 0.1)
  const rear = wt - front
  const fl = v[2] * 0.45
  const rl = v[2] * 0.75
  const bed = v[4]
  const bh = v[1] === 'EV scooter' ? 45 : Math.round(bed * 0.55)
  const bad = BADMIX.filter(([a, b]) => ck[a] && ck[b]).map((x) => x[2]).concat(ck.pharma && !/Reefer/.test(v[1]) ? ['Pharma cold chain needs a refrigerated vehicle'] : [])
  const checks = [
    ['Payload weight', wu <= 100, `${fmtN(Math.round(wt))} of ${fmtN(v[2])} kg`],
    ['Cubic volume', vu <= 100, `${vol} of ${v[3]} m³`],
    ['Axle loads', front <= fl && rear <= rl, `Front ${fmtN(front)} kg (limit ${fmtN(Math.round(fl))}) · rear ${fmtN(rear)} kg (limit ${fmtN(Math.round(rl))})`],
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
  [[a, b], [b, a]].map(([x, y], j) => ({ id: `SCH-${x}-${y}`, from: x, to: y, days: i % 3 === 2 ? [1, 3, 5] : [0, 1, 2, 3, 4, 5, 6], dep: j ? '20:30' : '21:00', vt: hubDist(x, y) > 200 ? '32 ft MXL' : '24 ft', on: 1 })),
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
export function schNew(f, t, dep, vt) {
  if (!f || !t || f === t) return { err: 'Pick two different hubs' }
  SCHED.push({ id: `SCH-${f}-${t}-${SCHED.length}`, from: f, to: t, days: [0, 1, 2, 3, 4, 5, 6], dep: dep || '22:00', vt, on: 1 })
  bump()
  return {}
}
export function schGen(bags) {
  let n = 0
  let skip = 0
  SCHED.filter((s) => runsToday(s) && !SGEN[s.id + day0()]).forEach((s) => {
    SGEN[s.id + day0()] = 1
    const W = waitBags(bags).filter((m) => FCS[m.fc].city === s.from && hubOf(m.to) === s.to && !STATIONS[m.to])
    if (!W.length) return skip++
    const use = W.filter((m) => m.fc === W[0].fc)
    createTrip(use, { vt: s.vt, sched: s.id, etd: at(day0(), depH(s)) })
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
const otherDrv = (t) => pick(DRV8.filter((d) => d !== t.drv))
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
export function exSub(t) {
  const e = expEst(t)
  const f = () => 0.88 + Math.random() * 0.3
  TEXP[t.id] = { fuel: Math.round(e.fuel * f()), toll: Math.round(e.toll), park: Math.round(e.park * f()), allow: e.allow, frt: e.frt, st: 'Submitted', rc: 4 }
  bump()
}
export function exOk(t) {
  TEXP[t.id].st = 'Approved'
  bump()
}

/* ---------- trip closure ---------- */
export const POU = [['seal', 'Seal checked at destination'], ['bags', 'All bags counted off the vehicle'], ['photo', 'Unloading photo uploaded'], ['sign', 'Receiving supervisor signed']]
export const planKm = (t) => tripKm(t) * (tType(t) === 'Round' ? 2 : 1)
export function tcForm(t) {
  const e = expEst(t)
  const km = Math.round(planKm(t) * (1 + h01(t.id + 'km') * 0.08))
  return { id: t.id, km, fuel: Math.round(e.fuel), toll: Math.round(e.toll), oth: Math.round(e.park + e.allow + e.frt), pou: { seal: t.sealOk !== false && (t.sealIn || t.sealRead) ? 1 : 0, bags: (t.mfs || []).every((i) => gm(i)?.st === 'Received') ? 1 : 0 } }
}
export function tcGo(t, f, by) {
  if (!POU.every(([k]) => f.pou[k])) return { err: 'Proof of unloading is incomplete' }
  t.cls = { t: now(), km: +f.km, fuel: +f.fuel, toll: +f.toll, oth: +f.oth, by, pou: { ...f.pou } }
  if (!TEXP[t.id]) {
    const e = expEst(t)
    TEXP[t.id] = { fuel: +f.fuel, toll: +f.toll, park: Math.round(e.park), allow: e.allow, frt: e.frt, st: 'Submitted', rc: 3 }
  }
  bump()
  return {}
}

/* ---------- documents ---------- */
const SEQX = { lr: 55000 }
export function lrGen(t) {
  t.lr = `LR/${String(t.fc || t.from).split('-')[0]}/${++SEQX.lr}`
  bump()
  return t.lr
}
export function ewbB(t) {
  t.ewbB = now()
  bump()
}

/* ---------- backhaul and empty km ---------- */
export function bhCands(trips, bags) {
  return trips
    .filter((t) => t.kind === 'Line-haul' && t.st === 'Arrived' && t.arr && now() - t.arr < 72 * H && !t.bh && !NETWORK.trips.some((x) => x !== t && x.veh === t.veh && (x.etd || 0) > t.arr))
    .map((t) => ({
      t,
      bags: waitBags(bags).filter((m) => FCS[m.fc].city === hubOf(t.to) && hubOf(m.to) === t.from && !STATIONS[m.to]),
      rto: NETWORK.orders.filter((o) => o.st === 'RTO' && FCS[o.fc].city === t.from && STATIONS[o.stn].city === hubOf(t.to)).length,
    }))
}
export function bhGo(c) {
  const { t, bags, rto } = c
  if (bags.length) {
    const n = createTrip(bags, { veh: t.veh, vt: t.vt, drv: t.drv, bhOf: t.id })
    t.bh = n.id
    bump()
    return `${n.id}: ${t.veh} carries ${plural(bags.length, 'bag')} back`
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
export function consLanes(bags) {
  const g = {}
  waitBags(bags).forEach((m) => (g[`${FCS[m.fc].city}>${hubOf(m.to)}`] ??= []).push(m))
  return Object.entries(g)
    .filter(([, L]) => L.length >= 2)
    .map(([k, L]) => {
      const [a, b] = k.split('>')
      const cls = [...new Set(L.map(cargoCls))]
      const ok = cls.every((x) => cls.every((y) => COMPAT[x].includes(y)))
      const km = a === b ? 35 : hubDist(a, b) * 7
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
export const droneOK = (o) => o.st === 'DS' && o.wt <= 5 && o.ch !== 'B2B' && DRONEC.some((c) => c.st === 'Approved' && c.n.includes(STATIONS[o.stn].name))
export function modeGo(m, opt) {
  const air = opt[0] === 'Air'
  const t = createTrip([m], { vt: air ? 'Air cargo ULD' : 'Rail parcel van', veh: air ? `AI-${100 + Math.floor(Math.random() * 800)} ULD` : `Train ${12000 + Math.floor(Math.random() * 7000)}`, drv: air ? 'Air India Cargo' : 'Indian Railways parcel', mode: opt[0] })
  t.hrs = opt[1]
  t.eta = t.etd + t.hrs * H
  t.hov = { sc: tripOrders(t).flatMap(pkgs), id: 1, cu: 1, ok: now() }
  t.handover = now()
  bump()
  return t
}
// allocate1 / sugR (LastMileDispatch) are passed in by the screen to keep this module out of an import cycle.
export function droneGo(o, allocate1) {
  allocate1(o, `Drone UAV-0${1 + Math.floor(Math.random() * 3)}`)
  o.ev.push({ t: now(), s: o.st, loc: 'Drone corridor', note: 'Dispatched by drone on an approved corridor · ETA 18 min' })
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
  const P = PICKUPS.filter((p) => p.stn === k && ['Requested', 'Assigned'].includes(p.st) && !p.milk)
  const D = orders.filter((o) => o.st === 'DS' && o.stn === k && !o.hold).slice(0, 10)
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
export function mkGo(k, plan, sugR, allocate1) {
  const r = sugR(k)
  const veh = FLEET.find((f) => f.base === k && f.t === 'EV cargo loader')?.id ?? 'Station van' // artifact clsOf(f) === 'ECL'
  const run = { id: `MR${800 + MILK.length}`, stn: k, r, veh, stops: plan.stops.map(({ k: kk, id }) => ({ k: kk, id })), done: 0, t: now() }
  MILK.push(run)
  plan.P.forEach((p) => Object.assign(p, { st: 'Assigned', r, milk: run.id }))
  plan.D.forEach((o) => allocate1(o, r))
  bump()
  return run
}
export function mkStop(run) {
  const s = run.stops[run.done]
  if (!s) return
  if (s.k === 'P') {
    const p = PICKUPS.find((x) => x.id === s.id)
    if (p) Object.assign(p, { st: 'Picked', got: p.pk })
  } else {
    const o = fo(s.id)
    if (o && o.st === 'OFD') recordPod(o)
  }
  run.done++
  bump()
}

export { isHL, gm, gt, fo, tripWt, tripOrders, bagOf }

