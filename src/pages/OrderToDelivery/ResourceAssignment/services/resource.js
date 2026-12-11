// Resource assignment: vehicle matching (own + market), driver assignment (licence, DG, 11 h rule,
// co-driver over 10 h) and partner carrier booking with AWB stock and carrier manifests.
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, NETWORK, VCAP, VCOST, hubDist } from '@/data/network.js'
import { MFS, gt, tripOrders, tripWt } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { fmtN } from '@/utils/format.js'
import { vehNo } from '@/pages/OrderToDelivery/OutboundDispatch/services/outbound.js'
import { cgOf } from '@/pages/OrderToDelivery/Planning/services/planning.js'

const NOW = () => Date.now()
const DAY = 864e5
const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
const day0 = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime()
const ymd = (t) => new Date(t).toISOString().slice(0, 10)
// Local calendar date, and whole days from now to the start of that date (negative once it has passed).
const ymd2 = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const dt = (o) => ymd2(NOW() + o * DAY)
export const daysTo = (d) => Math.floor((new Date(`${d}T00:00:00`).getTime() - NOW()) / DAY)
export const LH_VT = ['32 ft MXL', '32 ft SXL', '24 ft', '20 ft', '17 ft']
export const FD_VT = ['Tata Ace', 'Bolero Pickup', '14 ft']
export const tripKm = (t) => (t.kind === 'Feeder' ? 35 : Math.round(hubDist(t.from, STATIONS[t.to] ? STATIONS[t.to].city : t.to) * 7))
export const hubOf = (k) => (STATIONS[k] ? STATIONS[k].city : FCS[k] ? FCS[k].city : k)
export const RA_UI = { rat: '', cbt: 'book', cbs: [] }

/* ---------- hub fleet (trucks and specials based at each gateway city) ---------- */
const PLATE = { BLR: 'KA', BOM: 'MH', DEL: 'HR', HYD: 'TS', MAA: 'TN', CCU: 'WB', NAG: 'MH' }
const TYPES = [['32 ft MXL', 'HCV'], ['24 ft', 'HCV'], ['17 ft', 'LCV'], ['14 ft', 'LCV'], ['Tata Ace', 'MINI'], ['Bolero Pickup', 'MINI'], ['Refrigerated vehicle', 'REEF'], ['Secure van', 'SPEC']]
const VCAPX = { 'Refrigerated vehicle': 2500, 'Secure van': 1000 }
export const HUB_FLEET = Object.keys(HUBS).flatMap((c, ci) =>
  TYPES.map(([t, cls], i) => {
    const h = h01(c + t)
    const odo = 40000 + Math.round(h * 160000)
    return {
      id: `${PLATE[c]} ${String(10 + ((ci * 7 + i) % 80)).padStart(2, '0')} ${['TR', 'HV', 'LC', 'GT'][i % 4]} ${2000 + Math.round(h * 7000)}`, t, cls, cap: VCAP[t] ?? VCAPX[t], base: c,
      own: h > 0.25 ? 'Delivez owned' : 'Leased', st: h < 0.08 ? 'Maintenance' : 'Active',
      ins: ymd(day0() + Math.round(-10 + h * 400) * DAY), fit: ymd(day0() + Math.round(-5 + h01(c + t + 'f') * 500) * DAY), odo, next: odo + Math.round(-800 + h01(c + t + 'n') * 9000),
    }
  }),
)

/* ---------- vehicle matching ---------- */
const RAVEND = [['VRL Logistics', 4.4], ['TCI Freight', 4.2], ['Safexpress', 4.5], ['Gati', 3.9], ['Local transporter (spot)', 3.6]]
export const RAX_STORE = {}
export const RAX = (id) => (RAX_STORE[id] ??= {})
export const raNeedCo = (t) => t.hrs > 10
export const raTrips = (cityOK) => NETWORK.trips.filter((t) => t.st === 'Planned' && cityOK(t.from)).sort((a, b) => a.etd - b.etd)

/* ---------- vehicles a hub can match: station vans, specialised FC vehicles and trip vehicles ---------- */
const RA_VCAP = { ...VCAP, 'EV cargo loader': 500, 'Cargo 3W': 600, 'Reefer 14 ft': 2500, 'Medical van': 800, 'Secure van': 1000, 'Fragile-cargo van': 1200 }
const RA_VCOST = { ...VCOST, 'EV cargo loader': 4, 'Cargo 3W': 7, 'Reefer 14 ft': 38, 'Medical van': 26, 'Secure van': 30, 'Fragile-cargo van': 24 }
const TCLS = { 'EV scooter': '2W', Motorbike: '2W', 'EV cargo loader': 'ECL', 'Cargo 3W': 'C3W', 'Tata Ace': 'MINI', 'Bolero Pickup': 'MINI', '14 ft': 'T14', '17 ft': 'T32', '20 ft': 'T32', '24 ft': 'T32', '32 ft SXL': 'T32', '32 ft MXL': 'T32', 'Reefer 14 ft': 'REEF', 'Medical van': 'SPEC', 'Secure van': 'SPEC', 'Fragile-cargo van': 'SPEC' }
const clsOf = (f) => TCLS[f.t] || 'T14'
const kmc = (f) => RA_VCOST[f.t] || (f.t === 'EV scooter' ? 1.2 : f.t === 'Motorbike' ? 2.6 : 20)
const fl = (x) => Math.floor(x)
export function raFleet() {
  const F = []
  Object.keys(STATIONS).forEach((k) => {
    const sc = PLATE[STATIONS[k].city]
    F.push({ id: `${sc} ${10 + fl(h01(k) * 40)} TA ${2000 + fl(h01(`${k}v`) * 7000)}`, t: 'Tata Ace', cap: 750, own: 'Dedicated', base: k, odo: Math.round(30000 + h01(k) * 60000), next: Math.round(30000 + h01(k) * 60000 + h01(`${k}n`) * 4000), ins: dt(Math.round(20 + h01(`${k}i`) * 300)), fit: dt(Math.round(-3 + h01(`${k}f`) * 400)), st: 'Active' })
    ;[['EV cargo loader', 'EL'], ['Cargo 3W', 'CL']].forEach(([t, c]) => {
      const h = h01(k + t)
      F.push({ id: `${sc} ${String(10 + fl(h * 80))} ${c} ${1000 + fl(h * 8999)}`, t, cap: RA_VCAP[t], own: 'Company (Delivez)', base: k, odo: Math.round(5000 + h * 40000), next: Math.round(5000 + h * 40000 + 300 + h01(`${k + t}n`) * 3000), ins: dt(Math.round(15 + h * 340)), fit: dt(Math.round(40 + h * 600)), st: 'Active' })
    })
  })
  Object.keys(FCS).forEach((k, i) => {
    const h0 = FCS[k].city
    ;['Reefer 14 ft', ['Medical van', 'Secure van', 'Fragile-cargo van'][i % 3]].forEach((t) => {
      const h = h01(k + t)
      F.push({ id: `${PLATE[h0]} ${String(10 + fl(h * 80))} ${t[0]}V ${1000 + fl(h * 8999)}`, t, cap: RA_VCAP[t], own: 'Dedicated', base: h0, odo: Math.round(20000 + h * 90000), next: Math.round(20000 + h * 90000 + h01(`${k + t}n`) * 6000), ins: dt(Math.round(-4 + h * 300)), fit: dt(Math.round(20 + h * 500)), st: 'Active' })
    })
  })
  const ids = new Set(F.map((f) => f.id))
  NETWORK.trips.forEach((t) => {
    if (!t.veh || ids.has(t.veh)) return
    ids.add(t.veh)
    const h = h01(t.veh)
    F.push({ id: t.veh, t: t.vt, cap: VCAP[t.vt] || 5000, own: h < 0.5 ? 'Dedicated' : 'Market (spot)', base: t.from, odo: Math.round(80000 + h * 300000), next: Math.round(80000 + h * 300000 + h01(`${t.veh}n`) * 9000), ins: dt(Math.round(10 + h * 300)), fit: dt(Math.round(15 + h * 500)), st: 'Active' })
  })
  return F
}
export function vehCands(t) {
  const wt = tripWt(t)
  const lh = t.kind !== 'Feeder'
  const os = tripOrders(t)
  const cold = os.some((o) => ['Cold chain', 'Pharma'].includes(cgOf(o)))
  const hv = os.some((o) => o.val > 200000)
  const km = tripKm(t)
  const own = raFleet().filter((f) => hubOf(f.base) === t.from && clsOf(f) !== '2W').map((f) => {
    const busy = NETWORK.trips.find((x) => x !== t && x.veh === f.id && x.st !== 'Arrived')
    const cap = f.cap || VCAP[f.t] || 0
    const hard = []
    const soft = []
    if (busy) hard.push(`On ${busy.id}`)
    if (f.st === 'Maintenance') hard.push('In workshop')
    if (cap < wt) hard.push(`Capacity ${fmtN(cap)} kg is below ${fmtN(wt)} kg`)
    if (daysTo(f.ins) < 0) hard.push('Insurance expired')
    if (daysTo(f.fit) < 0) hard.push('Fitness expired')
    if (lh && ['ECL', 'C3W', 'MINI'].includes(clsOf(f))) hard.push('Not cleared for line-haul')
    if (cold && clsOf(f) !== 'REEF') hard.push('Load needs a refrigerated vehicle')
    if (f.next - f.odo < 0) hard.push('Service overdue')
    else if (f.next - f.odo < 500) soft.push('Service due within 500 km')
    if (daysTo(f.ins) < 30 && daysTo(f.ins) >= 0) soft.push('Insurance renews within 30 days')
    if (hv && f.t !== 'Secure van') soft.push('High-value load: secure van preferred')
    const special = ['SPEC', 'REEF'].includes(clsOf(f)) && !cold && !(hv && f.t === 'Secure van')
    if (special) soft.push('Specialised vehicle: keep it for special cargo')
    return { k: 'own', id: f.id, t: f.t, own: f.own, cap, cost: Math.round(km * kmc(f)), ready: busy ? null : NOW() + 15 * 60e3, hard, soft, special, fill: Math.round((wt / Math.max(1, cap)) * 100), rating: 4.5 }
  })
  const vts = (lh ? LH_VT : FD_VT).filter((v) => VCAP[v] >= wt).sort((a, b) => VCAP[a] - VCAP[b])
  const spot = vts.slice(0, 2).flatMap((v, i) =>
    RAVEND.slice(i * 2, i * 2 + 3).map(([n, r]) => {
      const h = h01(t.id + n + v)
      return { k: 'spot', id: `${n} · ${v}`, vend: n, t: v, own: 'Market (spot)', cap: VCAP[v], cost: Math.round(km * (VCOST[v] || 30) * (1.18 + h * 0.25)), ready: NOW() + (1 + h * 4) * 36e5, hard: cold ? ['Load needs a refrigerated vehicle'] : [], soft: ['Vehicle and driver documents checked at the gate'], fill: Math.round((wt / VCAP[v]) * 100), rating: r }
    }),
  )
  const L = [...own, ...spot]
  const maxCost = Math.max(1, ...L.map((x) => x.cost))
  L.forEach((c) => {
    c.late = !!c.ready && c.ready > t.etd
    c.score = c.hard.length ? -1 : Math.round(100 - (c.cost / maxCost) * 50 - (c.late ? 25 : 0) - c.soft.length * 4 - (c.special ? 20 : 0) + (c.k === 'own' ? 8 : 0) + Math.min(20, c.fill / 5))
  })
  return L.sort((a, b) => b.score - a.score)
}
export function matchVehicle(t, c, by) {
  const x = RAX(t.id)
  if (c.k === 'spot') {
    t.veh = vehNo(t.from)
    x.vend = c.vend
  } else {
    t.veh = c.id
    delete x.vend
  }
  t.vt = c.t
  Object.assign(x, { veh: t.veh, vby: by, vcost: c.cost, vt: NOW() })
  if (t.drv && (VCAP[t.vt] || 0) >= 2000 && DRVS().find((d) => d.n === t.drv)?.lic === 'LMV') delete x.drv
  bump()
}

/* ---------- drivers ---------- */
// The line-haul and feeder drivers (the same eight drive the sample trips).
const DRIVERS = ['Baldev Singh', 'Murugan S', 'Rajesh Yadav', 'Sukhwinder Gill', 'Anil Pawar', 'Venkatesh R', 'Shaikh Javed', 'Ramesh Bhat']
export const DRVS = () =>
  DRIVERS.map((n, i) => {
    const hubs = Object.keys(HUBS)
    const h = h01(n + 'dv')
    return { n, id: `DRV-${1001 + i}`, lic: i % 4 === 3 ? 'LMV' : 'HMV', exp: dt(Math.round(-8 + h * 900)), home: hubs[i % hubs.length], sk: [h > 0.7 ? 'Dangerous goods' : '', h < 0.25 ? 'Reefer' : '', i % 3 === 0 ? 'Secure cargo' : ''].filter(Boolean), rating: +(3.9 + h).toFixed(1), ph: `+91 9${String(800000000 + Math.floor(h * 99999999))}` }
  })
export const drvHrs = (n) => +NETWORK.trips.filter((x) => x.drv === n && x.dep && NOW() - x.dep < DAY).reduce((a, x) => a + Math.min(x.hrs, (Math.min(NOW(), x.arr || NOW()) - x.dep) / 36e5), 0).toFixed(1)
export function drvCands(t) {
  const os = tripOrders(t)
  const dg = os.some((o) => cgOf(o) === 'Dangerous goods')
  const cold = os.some((o) => ['Cold chain', 'Pharma'].includes(cgOf(o)))
  const big = (VCAP[t.vt] || 0) >= 2000
  return DRVS().map((d) => {
    const on = NETWORK.trips.find((x) => x !== t && (x.drv === d.n || x.drv2 === d.n) && x.st === 'Departed')
    const pl = NETWORK.trips.find((x) => x !== t && (x.drv === d.n || x.drv2 === d.n) && x.st === 'Planned')
    const hrs = drvHrs(d.n)
    const hard = []
    const soft = []
    if (on) hard.push(`Driving ${on.id}`)
    if (daysTo(d.exp) < 0) hard.push('Licence expired')
    if (big && d.lic !== 'HMV') hard.push(`${t.vt} needs a heavy-vehicle licence`)
    if (dg && !d.sk.includes('Dangerous goods')) hard.push('Load has dangerous goods: DG certification needed')
    const drive = raNeedCo(t) ? t.hrs / 2 : t.hrs
    if (hrs + Math.min(drive, 10) > 11) hard.push(`${hrs} h driven in 24 h; would exceed 11 h`)
    if (pl) soft.push(`Also planned on ${pl.id}`)
    if (d.home !== t.from) soft.push(`Based at ${HUBS[d.home].name}`)
    if (cold && !d.sk.includes('Reefer')) soft.push('No reefer training')
    if (daysTo(d.exp) >= 0 && daysTo(d.exp) < 30) soft.push('Licence renews within 30 days')
    return { ...d, hrs, hard, soft, score: hard.length ? -1 : Math.round(100 - soft.length * 12 - hrs * 2 + (d.rating - 4) * 10) }
  }).sort((a, b) => b.score - a.score)
}
export const raVehOk = (t) => !!RAX(t.id).veh
export const raDrvOk = (t) => !!RAX(t.id).drv && (!raNeedCo(t) || !!t.drv2)

/* ---------- carrier booking ---------- */
export const CARR = [
  { k: 'DZA', n: 'Delivez Air Express', m: 'Air', r: 38, min: 900, tat: 1, cut: 17, px: 'DZA', air: 1 },
  { k: '6E', n: 'IndiGo CarGo', m: 'Air', r: 32, min: 1500, tat: 1, cut: 16, px: '312', air: 1 },
  { k: 'BD', n: 'Blue Dart', m: 'Air', r: 45, min: 600, tat: 1, cut: 18, px: 'BD', air: 1 },
  { k: 'DLV', n: 'Delhivery Surface', m: 'Surface', r: 12, min: 400, tat: 3, cut: 19, px: 'DLV' },
  { k: 'DTDC', n: 'DTDC', m: 'Surface', r: 10, min: 350, tat: 4, cut: 19, px: 'DT' },
  { k: 'IR', n: 'Indian Railways Parcel', m: 'Rail', r: 6, min: 500, tat: 3, cut: 14, px: 'IR' },
]
export const CBK = []
export const CSTK = Object.fromEntries(CARR.map((c, i) => [c.k, { from: 1000000 + i * 50000, used: Math.floor(h01(c.k) * 400), size: 500 }]))
export const mawb = (c) => {
  const s = CSTK[c.k]
  const n = s.from + s.used
  s.used++
  return c.px === '312' ? `312-${String(n).padStart(7, '0')}${n % 7}` : `${c.px}${n}${n % 7}`
}
export const volWt = (o) => {
  const d = String(o.dims || '30×20×15').split(/[×x]/).map(Number)
  return d.length === 3 ? +(((d[0] * d[1] * d[2]) / 5000) * o.pcs).toFixed(1) : o.wt
}
export function quote(c, ms) {
  const os = ms.flatMap((m) => m.ids).map((id) => NETWORK.orders.find((o) => o.id === id)).filter(Boolean)
  const act = +os.reduce((a, o) => a + o.wt, 0).toFixed(1)
  const vol = +os.reduce((a, o) => a + volWt(o), 0).toFixed(1)
  const ch = c.air ? Math.max(act, vol) : act
  const hard = []
  if (c.air && os.some((o) => cgOf(o) === 'Dangerous goods')) hard.push('Dangerous goods cannot fly without a DG declaration')
  if (c.m === 'Rail' && os.some((o) => ['Cold chain', 'Pharma'].includes(cgOf(o)))) hard.push('No temperature control on rail parcel')
  const cutT = day0() + c.cut * 36e5
  const late = NOW() > cutT - 30 * 60e3
  return { c, act, vol, ch, cost: Math.round(Math.max(c.min, ch * c.r)), eta: day0() + (late ? c.tat + 1 : c.tat) * DAY + 18 * 36e5, late, hard, cutT: late ? cutT + DAY : cutT }
}
export const cbBags = (cityOK) => MFS.filter((m) => m.st === 'Closed' && !m.trip && !m.cb && FCS[m.fc] && cityOK(FCS[m.fc].city) && !STNS(m.to))
const STNS = (k) => STATIONS[k]
export function book(c, ms, by) {
  const q = quote(c, ms)
  const b = { id: `CB-${501 + CBK.length}`, ck: c.k, cn: c.n, m: c.m, mawb: mawb(c), bags: ms.map((m) => m.id), hawb: ms.flatMap((m) => m.ids), to: ms[0].to, ch: q.ch, cost: q.cost, eta: q.eta, cut: q.cutT, st: 'Booked', t: NOW(), by }
  CBK.push(b)
  ms.forEach((m) => {
    m.cb = b.id
    m.st = 'Booked'
  })
  bump()
  return b
}
export const tripOf = gt
