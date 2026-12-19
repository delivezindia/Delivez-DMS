// Fleet management over every vehicle the artifact's fleet() knows: station vehicles and every
// vehicle on a trip (data/fleet). Records are the shared objects, so a vehicle sent to the workshop
// is unavailable to dispatch and resource assignment at once.
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, NETWORK, VCAP, VCOST } from '@/data/network.js'
import { BREAKDOWNS, FLEET, FLEET_UI } from '@/data/fleet.js'
import { dest, tripWt } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { rangeOK } from '@/hooks/useNetwork.js'
import { fD } from '@/utils/format.js'
import { crew } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { tripKm } from '@/pages/OrderToDelivery/ResourceAssignment/services/resource.js'
import { GPS, gpsOf } from '@/pages/OrderToDelivery/LiveTracking/services/tracking.js'

export { GPS, gpsOf, FLEET_UI }
export const now = () => Date.now()
const DAY = 864e5
// Header date range, set by useFleet on every render (artifact rngOK).
let RNG = '7d'
export const setRng = (r) => (RNG = r || '7d')
export const rOK = (t) => rangeOK(RNG, t)
const tripT = (t) => t.etd ?? t.dep ?? now()
const PLATE = { BLR: 'KA', BOM: 'MH', DEL: 'HR', HYD: 'TS', MAA: 'TN', CCU: 'WB', NAG: 'MH' }
export const day0 = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime()
export const ymd = (t) => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
// Artifact daysTo: whole days from now (not from midnight) to the date.
export const daysTo = (d) => Math.floor((new Date(`${d}T00:00:00`).getTime() - now()) / DAY)
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
const pk = (a, s) => a[Math.floor(h01(s) * a.length)]
const dt = (o) => ymd(now() + o * DAY)

/* ---------- classes ---------- */
export const VCLS = [['2W', 'Two-wheeler', 'Parcels up to 20 kg'], ['ECL', 'Electric cargo loader', 'EV three-wheeler, up to 500 kg'], ['C3W', 'Cargo three-wheeler', 'Up to 600 kg, bulk last mile'], ['MINI', 'Mini-truck', 'Up to 1.2 t, intra-city'], ['T14', '8–14 ft truck', 'Feeder and shuttle, up to 3 t'], ['T32', '17–32 ft truck', 'Line-haul, 3–9 t'], ['REEF', 'Refrigerated vehicle', 'Cold chain, 2–8 °C'], ['SPEC', 'Specialized vehicle', 'Medical, secure and fragile cargo']]
const TCLS = { 'EV scooter': '2W', Motorbike: '2W', 'EV cargo loader': 'ECL', 'Cargo 3W': 'C3W', 'Tata Ace': 'MINI', 'Bolero Pickup': 'MINI', '14 ft': 'T14', '17 ft': 'T32', '20 ft': 'T32', '24 ft': 'T32', '32 ft SXL': 'T32', '32 ft MXL': 'T32', 'Reefer 14 ft': 'REEF', 'Medical van': 'SPEC', 'Secure van': 'SPEC', 'Fragile-cargo van': 'SPEC', 'Refrigerated vehicle': 'REEF' }
export const clsOf = (f) => TCLS[f.t] ?? 'T14'
export const clsName = (k) => VCLS.find((c) => c[0] === k)?.[1] ?? k
export const isEV = (f) => /EV/.test(f.t) || clsOf(f) === 'ECL'
const KMCT = { 'EV cargo loader': 4, 'Cargo 3W': 7, 'Reefer 14 ft': 38, 'Medical van': 26, 'Secure van': 30, 'Fragile-cargo van': 24, 'Refrigerated vehicle': 38 }
export const KMC = (f) => KMCT[f.t] ?? VCOST[f.t] ?? (f.t === 'EV scooter' ? 1.2 : f.t === 'Motorbike' ? 2.6 : 20)
export const KMPL = { '32 ft MXL': 3.5, '32 ft SXL': 3.5, '24 ft': 4.5, '20 ft': 5, '17 ft': 5.5, '14 ft': 7, 'Tata Ace': 14, 'Bolero Pickup': 12, 'Reefer 14 ft': 5.5 }
export const DIESEL = 92

/* ---------- the vehicle list ---------- */
// Fill fields that station vehicles do not carry, on the shared object itself.
function ensure(f) {
  if (f.odo != null && f.ins && f.fit && f.own) return f
  const h = h01(`${f.id}fl`)
  const two = clsOf(f) === '2W'
  f.odo ??= Math.round((two ? 4000 : 20000) + h * (two ? 30000 : 70000))
  f.next ??= f.odo + Math.round(200 + h01(`${f.id}nx`) * (two ? 2800 : 6000))
  f.ins ??= dt(Math.round(-5 + h * 360))
  f.fit ??= dt(Math.round(-3 + h01(`${f.id}ft`) * 600))
  f.own ??= f.who ? 'Company (Delivez)' : 'Dedicated'
  return f
}
const TRIPV = {}
export function allV() {
  const known = new Set(FLEET.map((f) => f.id))
  NETWORK.trips.forEach((t) => {
    if (known.has(t.veh) || TRIPV[t.veh]) return
    const h = h01(t.veh)
    TRIPV[t.veh] = { id: t.veh, t: t.vt, cap: VCAP[t.vt] || 5000, own: h < 0.5 ? 'Dedicated' : 'Market (spot)', base: t.from, who: t.drv, odo: Math.round(80000 + h * 300000), next: Math.round(80000 + h * 300000 + h01(`${t.veh}n`) * 9000), ins: dt(Math.round(10 + h * 300)), fit: dt(Math.round(15 + h * 500)), st: 'Active' }
  })
  return [...FLEET, ...Object.values(TRIPV)].map(ensure)
}
export const fv = (id) => allV().find((f) => f.id === id)
const hubOfBase = (b) => (STATIONS[b] ? STATIONS[b].city : FCS[b]?.city ?? b)
// Artifact fScope: a station vehicle is in scope when its station is; any other by its city.
export const scopeV = (cityOK, cls = FLEET_UI.cls, stns) => allV().filter((f) => (STATIONS[f.base] && stns ? stns.includes(f.base) : cityOK(hubOfBase(f.base))) && (!cls || clsOf(f) === cls))
export const baseName = (b) => STATIONS[b]?.name ?? HUBS[b]?.name ?? FCS[b]?.name ?? b

/* ---------- live info ---------- */
export const fTrips = (f) => NETWORK.trips.filter((t) => t.veh === f.id)
export function fUse(f) {
  const t = NETWORK.trips.find((x) => x.veh === f.id && x.st !== 'Arrived')
  if (t) return `Trip ${t.id} (${t.st})`
  if (f.who && NETWORK.orders.some((o) => o.st === 'OFD' && o.rider === f.who)) return `${f.who} on run`
  return ''
}
export const HUBN = (k) => HUBS[k]?.name ?? dest(k)
export function fInfo(f) {
  const tr = fTrips(f)
  const cur = tr.find((t) => t.st !== 'Arrived')
  const last = tr.filter((t) => t.st === 'Arrived').slice(-1)[0]
  const run = !!f.who && NETWORK.orders.some((o) => o.st === 'OFD' && o.rider === f.who)
  const bike = clsOf(f) === '2W'
  const av = f.st === 'Maintenance' ? ['In workshop', 'r'] : cur || run ? ['In use', 'y'] : ['Available', 'g']
  const hub = cur?.st === 'Departed' ? 'In transit' : cur ? HUBN(cur.from) : last ? dest(last.to) : baseName(f.base)
  const gps = cur?.st === 'Departed' ? `En route ${HUBN(cur.from)} → ${dest(cur.to)} · ${Math.max(1, Math.min(99, Math.round(((now() - cur.dep) / Math.max(1, cur.eta - cur.dep)) * 100)))}%` : run ? `${STATIONS[f.base]?.area ?? hub} · on delivery run` : `${hub} · parked`
  const loads = bike ? [NETWORK.orders.filter((o) => o.st === 'OFD' && o.rider === f.who).length / 20] : tr.map((t) => tripWt(t) / (VCAP[t.vt] || 5000))
  const pay = loads.length ? Math.round((loads.reduce((a, b) => a + b, 0) / loads.length) * 100) : 0
  const km = bike ? NETWORK.orders.filter((o) => o.pod && (o.pod.rider ?? o.rider) === f.who && rOK(o.pod.t)).length * 4 : tr.filter((t) => rOK(tripT(t))).reduce((a, t) => a + tripKm(t), 0)
  const lvl = Math.round(18 + h01(f.id + Math.floor(now() / 36e5)) * 80)
  const ping = 1 + Math.floor(h01(f.id + Math.floor(now() / 6e5)) * 9)
  return { tr, cur, last, run, av, hub, drv: cur ? cur.drv : f.who || '—', gps, ping, pay, lvl, km, cost: km * KMC(f), insp: INSPDONE[f.id] === ymd(now()) || h01(f.id + ymd(now())) < 0.55 }
}
// Artifact flInsp: record today's inspection from the dashboard.
export function inspQuick(f) {
  INSPDONE[f.id] = ymd(now())
  bump()
  return 'Inspection recorded: tyres, brakes, lights, documents OK'
}

/* ---------- specifications ---------- */
const MAKE = { 'EV scooter': ['Ather 450S', 'EV', 145000, '125 kg'], Motorbike: ['Honda Shine 100', 'Petrol', 72000, '120 kg'], 'EV cargo loader': ['Euler HiLoad EV', 'EV', 395000, '1.2 t'], 'Cargo 3W': ['Bajaj Maxima Cargo', 'CNG', 305000, '1.0 t'], 'Tata Ace': ['Tata Ace Gold', 'Diesel', 560000, '1.6 t'], 'Bolero Pickup': ['Mahindra Bolero Pik-Up', 'Diesel', 890000, '2.9 t'], '14 ft': ['Eicher Pro 2049', 'Diesel', 1650000, '4.9 t'], '17 ft': ['Tata LPT 1109', 'Diesel', 1950000, '11 t'], '20 ft': ['Ashok Leyland Ecomet 1215', 'Diesel', 2300000, '12 t'], '24 ft': ['Tata LPT 1618', 'Diesel', 2900000, '16 t'], '32 ft SXL': ['Tata Prima 4028', 'Diesel', 3900000, '25 t'], '32 ft MXL': ['BharatBenz 2823R', 'Diesel', 4300000, '28 t'], 'Reefer 14 ft': ['Eicher Pro 2059 Reefer', 'Diesel', 2600000, '6 t'], 'Medical van': ['Force Traveller (medical fit-out)', 'Diesel', 2200000, '3.5 t'], 'Secure van': ['Tata Winger (armoured)', 'Diesel', 2800000, '3.5 t'], 'Fragile-cargo van': ['Force Traveller (air suspension)', 'Diesel', 2100000, '3.5 t'], 'Refrigerated vehicle': ['Eicher Pro 2059 Reefer', 'Diesel', 2600000, '6 t'] }
export function spec(f) {
  const m = MAKE[f.t] ?? ['Market vehicle', 'Diesel', 1500000, '—']
  const h = h01(`${f.id}sp`)
  return { make: m[0], fuel: m[1], cost: m[2], gvw: m[3], yr: 2019 + Math.floor(h * 7), chassis: `MA1•••••${10000 + Math.floor(h * 89999)}`, rc: `RC valid till ${fD(day0() + Math.round(300 + h * 3000) * DAY)}` }
}
export const vhId = (f) => `VH-${10000 + Math.floor(h01(`${f.id}vid`) * 89999)}`
export const DIMS = { '2W': 'Box 45 × 40 × 40 cm', ECL: 'Deck 180 × 120 × 120 cm', C3W: 'Deck 200 × 130 × 130 cm', MINI: 'Deck 250 × 145 × 160 cm', T14: 'Body 430 × 200 × 210 cm', T32: 'Body 975 × 240 × 260 cm', REEF: 'Body 430 × 200 × 190 cm', SPEC: 'Body 300 × 170 × 170 cm' }

/* ---------- workshop ---------- */
export const SVCKM = { '2W': 3000, ECL: 5000, C3W: 5000, MINI: 10000, T14: 15000, T32: 20000, REEF: 10000, SPEC: 10000 }
export const mntDue = (f) => f.next - f.odo < 500 || daysTo(f.ins) < 30 || daysTo(f.fit) < 30
export const svcDate = (f) => day0() + Math.round(-10 + h01(`${f.id}sd`) * 100) * DAY
export const SVCB = {}
export const WKS = ['Delivez workshop', 'Authorised dealer', 'Roadside partner']
export function toWorkshop(f) {
  f.st = 'Maintenance'
  f.ms = now()
  bump()
  return `${f.id} sent to workshop`
}
export function serviceDone(f) {
  f.st = 'Active'
  f.next = f.odo + (f.cap > 50 ? 10000 : 3000)
  if (daysTo(f.ins) < 30) f.ins = dt(365)
  if (daysTo(f.fit) < 30) f.fit = dt(365)
  bump()
  return `${f.id} back in service`
}
export function svBook(f) {
  SVCB[f.id] = { d: day0() + (1 + Math.floor(Math.random() * 3)) * DAY, g: 'Authorised workshop' }
  bump()
  return 'Service booked'
}
// Artifact svcHist: the last four periodic services worked back from the next one.
export function svcHist(f) {
  const iv = SVCKM[clsOf(f)]
  return Array.from({ length: 4 }, (_, i) => {
    const km = f.next - iv * (i + 1)
    return km > 0 ? { km, t: day0() - Math.round(((i + 1) * iv) / Math.max(30, util(f).km || 40)) * DAY, wk: ['Delivez workshop', 'Authorised dealer', 'Delivez workshop', 'Roadside partner'][i], cost: Math.round((clsOf(f) === '2W' ? 1200 : 6500) * (1 + h01(f.id + i) * 0.8)), items: ['Oil and filter', 'Brake pads', 'Chain and sprocket', 'Battery check', 'Wheel alignment'][Math.floor(h01(`${f.id + i}it`) * 5)] } : null
  }).filter(Boolean)
}
export const JOBS = []
export const PARTS = { 'Brake pads': 900, 'Engine oil': 650, 'Air filter': 350, 'Clutch plate': 2400, Battery: 5200, Tyre: 2800, Headlamp: 1100, 'Chain set': 1450 }
export const jobCost = (j) => j.parts.reduce((a, p) => a + p.q * p.c, 0) + j.lab * 450
export function jobNew(v, fault, wk) {
  if (!fault.trim()) return { err: 'Describe the fault or work' }
  const f = fv(v)
  const id = `JC${5001 + JOBS.length}`
  JOBS.push({ id, v, fault: fault.trim(), wk, t: now(), odo: f.odo, parts: [], lab: 1, qc: [], st: 'Open', prev: f.st })
  f.st = 'Maintenance'
  f.ms = now()
  FLEET_UI.job = id
  bump()
  return { msg: `${id} opened · ${v} in workshop`, id }
}
export function jobClose(j) {
  const f = fv(j.v)
  j.st = 'Closed'
  j.ct = now()
  if (f) {
    f.st = 'Active'
    if (/service/i.test(j.fault)) f.next = f.odo + SVCKM[clsOf(f)]
  }
  bump()
  return `${j.id} closed · ${j.v} back in service`
}

/* ---------- inspections ---------- */
export const INSP = ['Tyres and pressure', 'Brakes', 'Lights and indicators', 'Horn and mirrors', 'Fluid levels', 'Documents in vehicle', 'Body damage check', 'Cleanliness', 'Load area secure']
export const inspItems = (f) => [...INSP, ...(isEV(f) ? ['Battery above 30%', 'Charging port and cable'] : [])]
const VIN = {}
const INSPDONE = {}
const vinDay = () => (VIN[ymd(now())] ??= {})
export function inspOf(f, k) {
  const s = vinDay()[f.id]?.[k]
  if (s) return s
  if (k === 'pre' && h01(`${f.id + ymd(now())}pi`) < 0.55) return { t: day0() + (6 + h01(f.id) * 2) * 36e5, ok: inspItems(f).map(() => 1), by: f.who || 'Driver' }
  return null
}
export function inspSave(f, k, ok) {
  ;(vinDay()[f.id] ??= {})[k] = { t: now(), ok, by: f.who || 'Driver' }
  if (k === 'pre') INSPDONE[f.id] = ymd(now())
  const bad = ok.includes(0)
  if (bad) {
    f.st = 'Maintenance'
    f.ms = now()
  }
  bump()
  return bad ? { err: `${f.id} grounded · defect sent to workshop` } : { msg: `${f.id} passed` }
}

/* ---------- breakdowns ---------- */
export const BD = () => {
  if (BREAKDOWNS.length) return BREAKDOWNS
  const F = allV().filter((f) => ['T32', 'MINI'].includes(clsOf(f)))
  BREAKDOWNS.push({ id: 'BD201', veh: F[0].id, loc: 'NH 44, near Krishnagiri toll', iss: 'Clutch failure', t: now() - 95 * 6e4, rsa: '', rep: '', st: 'Reported' }, { id: 'BD202', veh: F[3].id, loc: 'Hosur Road, Electronic City', iss: 'Flat tyre', t: now() - 26 * 36e5, rsa: 'Delivez RSA · Hosur', rep: '', st: 'Resolved' })
  return BREAKDOWNS
}
export const BD_ISSUES = ['Flat tyre', 'Engine overheating', 'Battery dead', 'Clutch failure', 'Accident damage', 'Fuel empty']
export const bd = {
  rsa(b) {
    b.rsa = 'Delivez RSA · ETA 35 min'
    b.st = 'Help on the way'
    bump()
    return { msg: 'Roadside assistance dispatched' }
  },
  replace(b) {
    const f = fv(b.veh)
    const r = allV().find((x) => x.t === f?.t && x.id !== f?.id && x.st === 'Active' && !fUse(x)) ?? allV().find((x) => f && clsOf(x) === clsOf(f) && x.id !== f.id && x.st === 'Active')
    if (!r) return { err: 'No free vehicle of this type' }
    b.rep = r.id
    const t = NETWORK.trips.find((x) => x.veh === b.veh && x.st !== 'Arrived')
    if (t) {
      t.veh = r.id
      t.vt = r.t
    }
    if (f) f.st = 'Maintenance'
    bump()
    return { msg: `${r.id} sent${t ? ` · ${t.id} moved to it` : ''}` }
  },
  resolve(b) {
    b.st = 'Resolved'
    bump()
  },
  report(veh, iss, loc) {
    if (!veh) return { err: 'Choose the vehicle' }
    BD().push({ id: `BD${201 + BD().length}`, veh, loc, iss, t: now(), rsa: '', rep: '', st: 'Reported' })
    bump()
    return { msg: 'Breakdown reported · control room alerted' }
  },
}

/* ---------- EV charging and batteries ---------- */
export const CHG = {} // vehicle → { p, t }
export const CHS = {} // vehicle → { ch, st, end }
export const chargers = (k) => [`${k}-AC1`, `${k}-AC2`, `${k}-DC1`]
export function evLevel(f) {
  const base = fInfo(f).lvl
  const c = CHG[f.id]
  return c ? Math.min(100, Math.round(base + ((now() - c.t) / 6e4) * (c.p.includes('DC') ? 1.2 : 0.35))) : base
}
export function evGo(f) {
  const P = chargers(f.base).filter((p) => !Object.values(CHG).some((c) => c.p === p))
  const lv = evLevel(f)
  const p = lv < 30 ? P.find((x) => x.includes('DC')) ?? P[0] : P.find((x) => x.includes('AC')) ?? P[0]
  if (!p) return { err: 'All charge points busy · queued' }
  CHG[f.id] = { p, t: now() }
  bump()
  return { msg: `${f.id} charging on ${p}` }
}
export function evStop(f) {
  delete CHG[f.id]
  bump()
}
export function chsBook(f, dur) {
  let best = null
  chargers(f.base).forEach((ch) => {
    const busy = Object.values(CHS).filter((x) => x.ch === ch).map((x) => x.end)
    const st = Math.max(now(), ...busy, 0)
    if (!best || st < best.st) best = { ch, st }
  })
  CHS[f.id] = { ch: best.ch, st: best.st, end: best.st + dur * 6e4 }
  bump()
  return `${f.id} booked on ${best.ch} at ${new Date(best.st).toTimeString().slice(0, 5)}`
}
const BSW = {}
export const soh = (f) => (BSW[f.id] ? 99 : Math.round(76 + h01(`${f.id}soh`) * 23))
export const cyclesOf = (f) => (BSW[f.id] ? 3 : Math.round(200 + h01(`${f.id}cy`) * 900))
export const batId = (f) => BSW[f.id] ?? `BT-${40000 + Math.floor(h01(`${f.id}bt`) * 59999)}`
export function batSwap(f) {
  BSW[f.id] = `BT-${90000 + Math.floor(Math.random() * 9999)}`
  bump()
  return 'Battery replaced · old pack sent for second-life testing'
}

/* ---------- fuel ---------- */
let FUEL = null
export const fuelLog = () => {
  if (FUEL) return FUEL
  FUEL = []
  allV().filter((f) => !isEV(f) && clsOf(f) !== '2W').slice(0, 25).forEach((f) => {
    for (let j = 0; j < 3; j++) {
      const h = h01(`${f.id + j}fu`)
      const km = Math.round(250 + h * 700)
      const bench = KMPL[f.t] || 10
      const eff = bench * (j === 2 && h < 0.25 ? 0.65 : 0.92 + h * 0.12)
      FUEL.push({ id: `FT${8000 + FUEL.length}`, veh: f.id, t: now() - (j * 3 + h * 2) * DAY, l: +(km / eff).toFixed(1), amt: Math.round((km / eff) * (spec(f).fuel === 'CNG' ? 78 : DIESEL)), km, pump: pk(['IOCL Hoskote', 'BPCL Sarjapur', 'HPCL Bhiwandi', 'IOCL Shamshabad', 'Shell Gurugram'], f.id + j), card: `FC-•••${1000 + Math.floor(h * 8999)}` })
    }
  })
  return FUEL
}
// Artifact fuNew: a 400 km fill for the first fuelled vehicle in scope.
export function fuelNew(V) {
  const f = V.find((x) => !isEV(x) && clsOf(x) !== '2W')
  if (!f) return null
  const km = 400
  const l = +(km / ((KMPL[f.t] || 10) * 0.95)).toFixed(1)
  fuelLog().push({ id: `FT${8000 + fuelLog().length}`, veh: f.id, t: now(), l, amt: Math.round(l * DIESEL), km, pump: 'IOCL Hoskote', card: 'FC-•••4471' })
  bump()
  return `Fuel entry added for ${f.id}`
}

/* ---------- tyres ---------- */
const TYR = {}
export const tyreN = (f) => ({ '2W': 2, ECL: 3, C3W: 3, MINI: 4, T14: 6, T32: 10, REEF: 6, SPEC: 4 })[clsOf(f)] ?? 4
export const TLIFE = { '2W': 25000, ECL: 30000, C3W: 30000, MINI: 45000, T14: 60000, T32: 80000, REEF: 60000, SPEC: 50000 }
export function tyres(f) {
  const n = tyreN(f)
  const life = TLIFE[clsOf(f)]
  return Array.from({ length: n }, (_, i) => {
    const s = TYR[`${f.id}|${i}`]
    const inst = s ? s.km : Math.max(0, f.odo - Math.round(h01(`${f.id + i}ty`) * life * 1.05))
    const used = f.odo - inst
    const tread = Math.max(1, +(8 - (used / life) * 6.4).toFixed(1))
    const pos = n <= 4 ? ['Front left', 'Front right', 'Rear left', 'Rear right'][i] ?? 'Rear' : i < 2 ? ['Front left', 'Front right'][i] : `Rear ${i - 1}`
    return { i, pos, id: s ? s.id : `TY-${30000 + Math.floor(h01(f.id + i) * 69999)}`, used, tread, due: tread <= 2.5 || used > life }
  })
}
export function tyreReplace(f, i) {
  TYR[`${f.id}|${i}`] = { km: f.odo, id: `TY-${70000 + Math.floor(Math.random() * 29999)}` }
  bump()
  return 'Tyre replaced'
}

/* ---------- accidents, claims and insurance ---------- */
let ACC = null
export const accidents = () => {
  if (ACC) return ACC
  const F = allV()
  ACC = [{ id: 'AC71', veh: F[5].id, t: now() - 3 * DAY, loc: 'Outer Ring Road, Marathahalli', desc: 'Rear-ended by a car at a signal', inj: 'None', tp: 'Car KA 03 MN 4471', fir: '', ph: 3, est: 18500, claim: 'CL501', st: 'Claim filed' }, { id: 'AC72', veh: (F[40] ?? F[1]).id, t: now() - 12 * DAY, loc: 'Western Express Highway', desc: 'Scraped divider avoiding a cyclist', inj: 'Minor, first aid', tp: 'None', fir: 'NC 233/2026', ph: 5, est: 42000, claim: 'CL502', st: 'Settled' }]
  return ACC
}
export const CS = ['Claim filed', 'Surveyor visited', 'Approved', 'Settled']
const CLM = {}
export const clmSt = (a) => CLM[a.claim] ?? a.st
export function clmNext(a) {
  CLM[a.claim] = CS[CS.indexOf(clmSt(a)) + 1] ?? 'Settled'
  bump()
}
// The vehicle check only guards a scope with no vehicles.
export function accNew(veh, loc, desc, est) {
  if (!veh) return { err: 'Choose the vehicle' }
  if (!String(loc ?? '').trim()) return { err: 'Enter where it happened' }
  if (!String(desc ?? '').trim()) return { err: 'Enter what happened' }
  const e = Number(est)
  if (!Number.isFinite(e) || e < 0) return { err: 'Damage estimate must be 0 or more' }
  const id = `AC${71 + accidents().length}`
  accidents().push({ id, veh, t: now(), loc: loc.trim(), desc: desc.trim(), inj: 'None', tp: 'Under review', fir: '', ph: 0, est: Math.round(e), claim: `CL${501 + accidents().length}`, st: 'Claim filed' })
  bump()
  return { msg: `${id} recorded · claim filed` }
}
const INSR = ['ICICI Lombard', 'HDFC ERGO', 'Bajaj Allianz', 'New India Assurance', 'Tata AIG']
export function pol(f) {
  const h = h01(`${f.id}pol`)
  const s = spec(f)
  return { ins: INSR[Math.floor(h * 5)], no: `POL-•••${10000 + Math.floor(h * 89999)}`, ty: clsOf(f) === '2W' && h < 0.3 ? 'Third party' : 'Comprehensive', idv: Math.round(s.cost * (1 - (2026 - s.yr) * 0.1)), prem: Math.round(s.cost * (0.018 + h * 0.012)) }
}
export function insRenew(f) {
  f.ins = ymd(Math.max(now(), new Date(`${f.ins}T00:00:00`).getTime()) + 365 * DAY)
  bump()
  return `Renewed till ${fD(f.ins)}`
}

/* ---------- GPS ---------- */
export function gpsFix(f) {
  GPS[f.id] = { imei: String(900000 + Math.floor(Math.random() * 99999)), st: 'Online', t: now(), fw: fwOf(f) }
  bump()
  return 'Spare device installed and online'
}
export function gpsFw(f) {
  GPS[f.id] = { ...GPS[f.id], t: now(), st: 'Online', fw: '2.4.0' }
  bump()
  return 'Firmware 2.4.0 pushed'
}
export const fwOf = (f) => GPS[f.id]?.fw ?? gpsOf(f).fw

/* ---------- asset recovery ---------- */
let REC = null
export const recoveries = () => {
  if (REC) return REC
  const R = crew().filter((c) => c.r === 'Rider')
  REC = [
    { id: 'AR31', who: R[6].n, why: `Resignation · last day ${fD(day0() + 2 * DAY)}`, items: [[`Motorbike ${FLEET.find((f) => f.who === R[6].n)?.id ?? 'KA 01 HK 1234'}`, 0], ['Helmet', 0], ['Handheld device', 1], ['Delivery bag', 0], ['Fuel card', 0], ['Uniform (2 sets)', 0]], st: 'Open' },
    { id: 'AR32', who: R[11].n, why: 'Absconding · no contact 5 days', items: [['Handheld device', 0], ['Delivery bag', 0], ['Power bank', 0]], st: 'Escalated to HR' },
    { id: 'AR33', who: 'Vehicle off-fleet', why: 'Lease ended · Tata Ace returned to lessor', items: [['GPS device', 1], ['Fuel card', 1], ['RC and keys', 1]], st: 'Closed' },
  ]
  return REC
}

/* ---------- utilisation, reservations, ownership cost ---------- */
export function util(f) {
  const i = fInfo(f)
  const bike = clsOf(f) === '2W'
  const hb = Math.floor(now() / 36e5)
  const op = +(bike ? (i.av[0] === 'In use' ? 6 + h01(f.id + hb) * 4 : 2 + h01(f.id) * 3) : i.tr.filter((t) => rOK(tripT(t))).reduce((a, t) => a + (t.hrs || 2), 0) / 7 + h01(f.id) * 2).toFixed(1)
  const idle = +(op * (0.12 + h01(`${f.id}id`) * 0.25)).toFixed(1)
  return { op, idle, km: Math.round(i.km / 7 || op * 18), u: Math.min(100, Math.round((op / 12) * 100)) }
}
export const VRES = []
let vrSeq = 300
export const PURPOSES = ['Line-haul trip', 'Specialised service job', 'Event or exhibition', 'Milk run', 'Training', 'Backup vehicle']
export function reserve(v, a, h, p) {
  if (!v) return { err: 'Choose the vehicle' }
  if (!(a > 0)) return { err: 'Pick a start time' }
  const hrs = Number(h)
  if (!Number.isInteger(hrs) || hrs < 1 || hrs > 72) return { err: 'Hours must be 1 to 72' }
  const b = a + hrs * 36e5
  const c = VRES.find((r) => r.v === v && r.a < b && r.b > a)
  if (c) return { err: `Clashes with ${c.id} (${c.p})` }
  VRES.push({ id: `VR${vrSeq++}`, v, a, b, p })
  bump()
  return { msg: 'Reserved' }
}
export function unreserve(id) {
  const i = VRES.findIndex((r) => r.id === id)
  if (i < 0) return
  VRES.splice(i, 1)
  bump()
}
export function tco(f) {
  const s = spec(f)
  const age = Math.max(1, 2026 - s.yr)
  const two = clsOf(f) === '2W'
  const life = two ? 5 : 8
  const dep = s.cost / life
  const u = util(f)
  const kmy = Math.max(two ? 12000 : 30000, u.km * 300)
  const eng = kmy * (isEV(f) ? (two ? 0.25 : 1.2) : s.fuel === 'CNG' ? 2.2 : DIESEL / (KMPL[f.t] || 40))
  const rep = s.cost * (0.02 + age * 0.012)
  const tyr = (tyreN(f) * (two ? 1800 : clsOf(f) === 'T32' ? 18000 : 6500) * kmy) / TLIFE[clsOf(f)]
  const ins = pol(f).prem
  const tot = dep + eng + rep + tyr + ins
  return { dep, eng, rep, tyr, ins, tot, kmy, perKm: tot / kmy, book: Math.max(s.cost * 0.1, s.cost - dep * age) }
}

/* ---------- add a vehicle ---------- */
export function addVehicle(stn = 'BLR-KRM') {
  const id = `${PLATE[STATIONS[stn]?.city] ?? 'KA'} ${10 + Math.floor(Math.random() * 80)} EV ${1000 + Math.floor(Math.random() * 8999)}`
  FLEET.push({ id, t: 'EV cargo loader', cap: 500, own: 'Leased (3 yrs)', base: stn, who: '', odo: 12, next: 5000, ins: dt(365), fit: dt(730), st: 'Active' })
  bump()
  return `${id} added to the vehicle master`
}
