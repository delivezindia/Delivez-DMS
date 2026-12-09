// Live tracking: vehicle positions interpolated along run sheets and trips (no stored GPS pings),
// GPS device state, playback of the last four hours, alerts, shipment lookup and geofences.
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, NETWORK, RIDERS } from '@/data/network.js'
import { BREAKDOWNS, FLEET } from '@/data/fleet.js'
import { fo } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { dkm, nnSeq, oxy } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { RULE, rVeh, onRun, trafAt } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { TINC } from '@/pages/OrderToDelivery/TransportManagement/services/transport.js'
import { SJ, SVX, ccOf, excursions } from '@/pages/BusinessServices/SpecializedServices/services/specialized.js'

export const now = () => Date.now()
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000

export const LT_UI = { mode: 'city', ago: 0, lay: { route: 1, plan: 1, stops: 1, geo: 1, traf: 1 }, v: '', q: '' }
export const tAt = () => now() - LT_UI.ago * 6e4
export const GF = {} // station → zone radius km (default 8)
export const gfOf = (k) => GF[k] || 8
export const GEO = { BLR: [12.97, 77.59], BOM: [19.08, 72.88], DEL: [28.61, 77.21], HYD: [17.39, 78.49], MAA: [13.08, 80.27], CCU: [22.57, 88.36], NAG: [21.15, 79.09] }
export const CITY = { BLR: 'Bengaluru', BOM: 'Mumbai', DEL: 'Delhi NCR', HYD: 'Hyderabad', MAA: 'Chennai', CCU: 'Kolkata', NAG: 'Nagpur' }
export const LSC = 13 // px per km on the city map
export const FP = [110, 400] // FC position on the city map

export const stnPos = (h) => {
  const sts = Object.keys(STATIONS).filter((k) => STATIONS[k].city === h)
  return Object.fromEntries(sts.map((k, i) => {
    const a = (i / sts.length) * 6.283 + 0.6
    return [k, [330 + Math.cos(a) * 165, 240 + Math.sin(a) * 120]]
  }))
}
const hdg = (a, b) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI + 90
export const compass = (deg) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round((((deg % 360) + 360) % 360) / 45) % 8]

// Where a rider is at time T along their run sheet, from POD and failed-attempt times.
export function riderTrack(d, T, sp) {
  const os = nnSeq(d.ids.map(fo).filter(Boolean))
  const pts = os.map((o) => {
    const [x, y] = oxy(o)
    return [sp[0] + x * LSC, sp[1] + y * LSC]
  })
  const dt = os.map((o) => (o.pod && o.pod.drs === d.id ? o.pod.t : o.st === 'NDR' && o.drs === d.id ? o.ev.at(-1)?.t ?? 0 : 0))
  let i = 0
  while (i < os.length && dt[i] && dt[i] <= T) i++
  const prev = i ? pts[i - 1] : sp
  const next = i < pts.length ? pts[i] : sp
  const t0 = i ? dt[i - 1] : d.t
  const leg = Math.max(6e5, (dkm(i ? oxy(os[i - 1]) : [0, 0], i < os.length ? oxy(os[i]) : [0, 0]) / 18) * 36e5)
  const f = Math.max(0, Math.min(1, (T - t0) / leg))
  const stop = f >= 1
  const pos = [prev[0] + (next[0] - prev[0]) * f, prev[1] + (next[1] - prev[1]) * f]
  const h = h01(d.id + Math.floor(T / 6e4))
  const moving = !stop && T >= d.t
  return { os, pts, i, pos, hd: hdg(prev, next), spd: moving ? Math.round(14 + h * 18) : 0, next: os[i], done: i, st: T < d.t ? 'Not started' : moving ? 'Moving' : 'At stop' }
}

// Every vehicle in a city at time T: riders on runs, parked rider vehicles, feeder trucks.
export function cityVeh(h, T) {
  const sp = stnPos(h)
  const V = []
  NETWORK.drs.filter((d) => d.ids.length && STATIONS[d.stn].city === h && d.t <= T && (d.st === 'Open' || (d.ct || 0) > T)).forEach((d) => {
    if (V.some((v) => v.who === d.rider)) return
    const tr = riderTrack(d, T, sp[d.stn])
    const f = rVeh(d.rider, d.stn) || { id: `—${d.rider}`, t: 'Two-wheeler' }
    V.push({ k: 'r', id: f.id, f, who: d.rider, stn: d.stn, run: d, tr, pos: tr.pos, hd: tr.hd, spd: tr.spd })
  })
  Object.keys(sp).forEach((k) => RIDERS[k].forEach((r, i) => {
    if (V.some((v) => v.who === r)) return
    const f = rVeh(r, k)
    if (!f) return
    V.push({ k: 'p', id: f.id, f, who: r, stn: k, pos: [sp[k][0] - 22 + i * 16, sp[k][1] + 24], hd: 0, spd: 0 })
  }))
  NETWORK.trips.filter((t) => t.kind === 'Feeder' && FCS[t.fc]?.city === h && t.dep && t.dep <= T && (!t.arr || t.arr > T)).forEach((t) => {
    const to = sp[t.to] || [330, 240]
    const p = Math.max(0, Math.min(1, (T - t.dep) / Math.max(1, t.eta - t.dep)))
    V.push({ k: 't', id: t.veh, who: t.drv, trip: t, pos: [FP[0] + (to[0] - FP[0]) * p, FP[1] + (to[1] - FP[1]) * p], hd: hdg(FP, to), spd: Math.round(22 + h01(t.id + Math.floor(T / 6e4)) * 18), path: [FP, to] })
  })
  return V
}

// Line-haul trucks on the road at time T (network map coordinates: hub x+30, y+20).
export const NP = (k) => [HUBS[k].x + 30, HUBS[k].y + 20]
export function netVeh(trips, T) {
  return trips.filter((t) => t.kind === 'Line-haul' && t.dep && t.dep <= T && (!t.arr || t.arr > T) && HUBS[t.from] && HUBS[t.to]).map((t) => {
    const a = NP(t.from)
    const b = NP(t.to)
    const p = Math.max(0, Math.min(1, (T - t.dep) / Math.max(1, (t.eta || t.dep + t.hrs * 36e5) - t.dep)))
    const inc = TINC.some((i) => i.trip === t.id && i.t <= T && (i.st === 'Open' || (i.rt || 0) > T))
    return { k: 'n', id: t.veh, who: t.drv, trip: t, pos: [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p], hd: hdg(a, b), spd: inc ? 0 : Math.round(42 + h01(t.id + Math.floor(T / 6e4)) * 30), inc, a, b, p }
  })
}
export const llOf = (h, p) => {
  const g = GEO[h] || GEO.BLR
  return `${(g[0] - (p[1] - 240) / LSC / 111).toFixed(4)}, ${(g[1] + (p[0] - 330) / LSC / 108).toFixed(4)}`
}

/* ---------- GPS devices ---------- */
export const GPS = {} // vehicle id → { imei, st, t } overrides
export function gpsOf(f) {
  const s = GPS[f.id]
  const h = h01(f.id + 'gp')
  const ping = s?.t ? Math.round((now() - s.t) / 6e4) : Math.round(1 + h * (h < 0.08 ? 400 : 9))
  return { imei: `IMEI •••${s?.imei || String(100000 + Math.floor(h * 899999))}`, sim: ['Airtel IoT', 'Jio IoT', 'Vi IoT'][Math.floor(h * 3)], fw: h < 0.15 ? '2.3.1' : '2.4.0', ping, st: s?.st || (h < 0.04 ? 'Tampered' : ping > 60 ? 'Offline' : 'Online'), sig: Math.round(2 + h * 3) }
}
export const levelOf = (id) => Math.round(30 + h01(id + new Date().getHours()) * 60)
export const isEV = (f) => /EV|Electric|Two-wheeler/.test(`${f?.id ?? ''} ${f?.t ?? ''}`)

export function vehAlerts(stations) {
  const A = []
  TINC.filter((i) => i.st === 'Open' && /Breakdown/.test(i.ty)).forEach((i) => A.push(['Breakdown', 'r', `${i.trip}: ${i.note}`, 'Line-haul', i.t]))
  BREAKDOWNS.filter((b) => b.st !== 'Resolved').forEach((b) => A.push(['Breakdown', 'r', `${b.veh}: ${b.iss}`, b.loc, b.t]))
  // Cold-chain jobs with an excursion nobody has acknowledged yet.
  SJ.filter((j) => SVX[j.svc].caps.sensor && j.st !== 'Done').forEach((j) => {
    const x = excursions(j).filter((e) => !j.d.ack[e.i]).at(-1)
    if (x) A.push(['Temperature', 'r', `${j.id}: ${x.mx} °C, outside ${ccOf(j).lo}–${ccOf(j).hi} °C`, SVX[j.svc].n, x.t])
  })
  FLEET.filter((f) => stations.includes(f.base) && gpsOf(f).st !== 'Online' && (f.who ? onRun(f.who, f.base) : true)).slice(0, 6).forEach((f) => {
    const g = gpsOf(f)
    A.push([`GPS ${g.st.toLowerCase()}`, 'y', `${f.id}: last ping ${g.ping} min ago`, f.who || 'Station pool', now() - g.ping * 6e4])
  })
  FLEET.filter((f) => stations.includes(f.base) && f.st === 'Maintenance').forEach((f) => A.push(['Breakdown', 'r', `${f.id}: in maintenance`, STATIONS[f.base].name, now() - (1 + h01(f.id) * 5) * 36e5]))
  return A.sort((a, b) => b[4] - a[4])
}
export const trafNear = (k) => trafAt(k)

/* ---------- shipment tracking ---------- */
export const STEPS = [['Booked', ['NEW', 'RTD']], ['Shipped', ['MAN', 'LH']], ['At hub', ['INB', 'DS', 'HOLD']], ['Out for delivery', ['OFD', 'NDR']], ['Delivered', ['DEL']]]
export const stepOf = (o) => STEPS.findIndex(([, L]) => L.includes(o.st))
export const findShipment = (q) => (q ? fo(q.trim().toUpperCase()) ?? fo(q.trim()) : null)

/* ---------- geofences ---------- */
export function podBreaches(orders) {
  return orders
    .filter((o) => o.st === 'DEL' && o.pod)
    .map((o) => ({ o, km: +(h01(o.id + 'g') < 0.12 ? 0.6 + h01(o.id + 'h') * 1.8 : h01(o.id + 'h') * 0.35).toFixed(2) }))
    .filter((x) => x.km > RULE.gpsTol)
}
RULE.gpsTol ??= 0.5
export function setZone(k, v) {
  GF[k] = Math.max(1, Math.min(30, +v || 8))
  bump()
}
export function setTol(v) {
  RULE.gpsTol = Math.max(0.1, +v || 0.5)
  bump()
}
