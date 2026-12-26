// Hub operations logic: stats, scanning, handover, arrival, unloading, cross-dock, staging,
// trip manifests, gate/yard, docks, inventory, returns and stock transfers.
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, NETWORK, RIDERS, SEED_SEQ, SKUS, ST, VCAP, hubDist } from '@/data/network.js'
import { CFG } from '@/data/admin.js'
import { UI_STATE } from '@/data/store.js'
import { nextEwb, vehNo } from '@/pages/OrderToDelivery/OutboundDispatch/services/outbound.js'
import { FLEET } from '@/data/fleet.js'
import { bump } from '@/data/store.js'
import { rangeOK } from '@/hooks/useNetwork.js'
import {
  DISC, DISC_SEED, HMASTER, HOVX, MFS, SCAN, SEQ, addDisc, bagOf, crewId, dest, fo, gm, gt, hubCity, hubKind, hubName, loadOk, newTrip, pkgs, tripOrders, tripWt,
} from '@/data/hub.js'
import { arriveTrip, assignRider, inboundScan, log, startTrip } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { nnSeq, oxy, routeKm } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { attOf, crew } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { plural } from '@/utils/format.js'
import { onUserReset } from '@/services/userReset.js'

// WMS / OMS message logs, bound lazily: a static import of integrations.js from here is a load-time cycle.
let wLog = () => {}
let oOut = () => {}
import('@/pages/System/Integrations/services/integrations.js').then((m) => {
  wLog = m.wLog
  oOut = m.oOut
})
export const wmsLog = (...a) => wLog(...a)
export const omsOut = (...a) => oOut(...a)

export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
const NOW = () => Date.now()
const STO_DRV = ['Baldev Singh', 'Murugan S', 'Rajesh Yadav', 'Sukhwinder Gill', 'Anil Pawar', 'Venkatesh R', 'Shaikh Javed', 'Ramesh Bhat']
export const day0 = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime()
export const CAPS = { stn: { store: 400, stage: 12 }, fc: { store: 2500, stage: 48 } }
export const DOCKS = ['D1', 'D2', 'D3', 'D4', 'D5', 'D6']
// Docks of one hub, as many as Hub master gives it (DOCKS alone stops at six).
export const hubDocks = (n) => Array.from({ length: Math.max(1, n || 6) }, (_, i) => `D${i + 1}`)
export const CONDS = ['Good', 'Damaged', 'Wet', 'Seal broken']
export const DOUT = ['Found and reconciled', 'Re-routed to correct hub', 'Claim raised', 'Written off with approval', 'Reported to merchant']

// Shared UI selection across hub screens.
const hubUi0 = () => ({ hub: '', fac: '', scn: { tab: 'in', mf: '', trip: '', snd: true, last: null, err: '' }, arrLog: [] })
export const HUB_UI = hubUi0()
// sign-out: the next user starts from no hub, tab or scan picked (same object: every screen keeps its import)
export function resetHubUi() {
  for (const k of Object.keys(HUB_UI)) delete HUB_UI[k]
  Object.assign(HUB_UI, hubUi0())
}
onUserReset(resetHubUi)
export const hubList = (cityOK) => [...Object.keys(FCS), ...Object.keys(HUBS), ...Object.keys(STATIONS)].filter((k) => cityOK(hubCity(k)))
export function selectedHub(cityOK, scopeHub = '') {
  const L = hubList(cityOK)
  // A hub picked in the header scope wins once; the screen picker can still change it afterwards.
  if (scopeHub && L.includes(scopeHub) && HUB_UI.seenScope !== scopeHub) HUB_UI.hub = scopeHub
  HUB_UI.seenScope = scopeHub
  if (!L.includes(HUB_UI.hub)) HUB_UI.hub = L.find((k) => STATIONS[k]) || L[0]
  return HUB_UI.hub
}

/* ---------- artifact scope lists ---------- */
// MF(): bags with at least one shipment in scope. TR(): trips carrying such a bag.
// STO(): stock transfers in the date range touching the scoped city or hub (none outside Delivez Fulfilment).
export function scopeLists(orders, scope, cityOK) {
  const ids = new Set(orders.map((o) => o.id))
  const MF = MFS.filter((m) => m.ids.some((i) => ids.has(i)))
  const mfIn = new Set(MF.map((m) => m.id))
  const TR = NETWORK.trips.filter((t) => (t.mfs || []).some((id) => mfIn.has(id)))
  const STO = scope.biz && scope.biz !== 'ful' ? [] : NETWORK.transfers.filter((x) => rangeOK(scope.rng, x.t) && (scope.hub ? x.from === scope.hub || x.to === scope.hub : cityOK(FCS[x.from].city) || cityOK(FCS[x.to].city)))
  // scopeStns(): stations of the scoped city, or the scoped station, or every station in the scoped FC's city.
  const stns = Object.keys(STATIONS).filter((k) => (scope.hub ? k === scope.hub || (FCS[scope.hub] && STATIONS[k].city === FCS[scope.hub].city) : cityOK(STATIONS[k].city)))
  return { MF, TR, STO, ids, stns }
}

/* ---------- dashboard ---------- */
export const ymd2 = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const crewPresence = (k) => Math.round(84 + h01(k + ymd2(NOW())) * 12)
export function hubStats(k, MF = MFS) {
  DISC_SEED.on = true
  const kd = hubKind(k)
  const os = NETWORK.orders
  const n = (f) => os.filter(f).length
  const dis = DISC.filter((d) => d.hub === k && d.st === 'Open').length
  const T = NETWORK.trips
  if (kd === 'fc')
    return {
      in: n((o) => o.fc === k && o.st === 'NEW'), sort: n((o) => o.fc === k && o.st === 'RTD'),
      stg: MF.filter((m) => m.fc === k && m.st === 'Closed' && !m.trip).reduce((a, m) => a + m.ids.length, 0),
      out: T.filter((t) => t.fc === k && (t.st === 'Planned' || (t.dep && t.dep > day0()))).reduce((a, t) => a + tripOrders(t).length, 0),
      ret: NETWORK.returns.filter((r) => r.fc === k && r.st !== 'Received at FC').length + n((o) => o.fc === k && o.st === 'RTO'), dis, cap: 120,
    }
  if (kd === 'gw')
    return {
      in: n((o) => o.st === 'LH' && o.city === k), sort: n((o) => o.st === 'INB' && o.city === k),
      stg: MF.filter((m) => FCS[m.fc]?.city === k && m.st === 'Closed' && !m.trip).reduce((a, m) => a + m.ids.length, 0),
      out: T.filter((t) => t.from === k && t.st !== 'Arrived').reduce((a, t) => a + tripOrders(t).length, 0),
      ret: n((o) => o.st === 'RTO' && o.city === k), dis: DISC.filter((d) => d.st === 'Open' && hubCity(d.hub) === k && HUBS[d.hub]).length, cap: 150,
    }
  return {
    in: n((o) => o.stn === k && o.st === 'INB'), sort: n((o) => o.stn === k && o.st === 'DS' && !o.drs), stg: n((o) => o.stn === k && ['HOLD', 'NDR'].includes(o.st)),
    out: n((o) => o.stn === k && o.st === 'OFD'),
    ret: n((o) => o.stn === k && o.st === 'RTO') + NETWORK.returns.filter((r) => r.stn === k && ['Pickup scheduled', 'Out for pickup', 'Picked up'].includes(r.st)).length, dis, cap: 40,
  }
}
// drs: run sheets in scope (artifact DR()). Crew availability: share of the station crew present or late today.
export function hubBars(k, s, drs = NETWORK.drs) {
  const kd = hubKind(k)
  const hm = HMASTER[k]
  const act = s.in + s.sort + s.stg + s.out
  const C = crew().filter((c) => c.stn === k)
  const pres = C.length ? Math.round((C.filter((c) => ['Present', 'Late'].includes(attOf(c))).length / C.length) * 100) : crewPresence(k)
  const busy = kd === 'ds'
    ? Math.min(hm.docks, drs.filter((d) => d.stn === k && d.st === 'Open' && NOW() - d.t < 36e5).length)
    : Math.min(hm.docks, DAP.filter((a) => a.f === k && a.st !== 'Done' && a.s <= NOW() && a.e > NOW()).length + NETWORK.trips.filter((t) => t.fc === k && t.st === 'Planned').length)
  return [
    ['Handling capacity', Math.min(100, Math.round((act / s.cap) * 100))],
    ['Staging utilisation', Math.min(100, Math.round((s.stg / ((kd === 'ds' ? CAPS.stn.stage : CAPS.fc.stage) * 1.5)) * 100))],
    ['Dock occupancy', Math.round((busy / hm.docks) * 100)],
    ['Crew availability', pres],
  ]
}

/* ---------- scanning ---------- */
// Inbound manifests come from the scoped list (artifact MF()), so scope filters apply.
export const inMfs = (k, MF = MFS) => {
  const kd = hubKind(k)
  return MF.filter((m) => {
    const t = m.trip && gt(m.trip)
    return t && (t.st === 'Arrived' || t.st === 'Departed') && (kd === 'ds' ? m.to === k : kd === 'gw' ? hubCity(m.to) === k && t.kind === 'Line-haul' : false)
  }).slice(-15).reverse()
}
export const mfPk = (m) => m.ids.map(fo).filter(Boolean).flatMap((o) => pkgs(o).map((p) => [p, o]))
export const outTrips = (k) => NETWORK.trips.filter((t) => t.st === 'Planned' && (t.fc === k || (HUBS[k] && t.from === k))).slice(-12).reverse()
export const inSess = (id) => (SCAN[`i${id}`] ??= { sc: [], dmg: [], miss: [], extra: [], cl: 0 })
export const outSess = (id) => (SCAN[`o${id}`] ??= { bags: [], seals: [], cu: 0, drv: '' })

export function outChecks(t) {
  const x = outSess(t.id)
  const ms = (t.mfs || []).map(gm).filter(Boolean)
  const os = tripOrders(t)
  const P = os.reduce((a, o) => a + o.pcs, 0)
  const busy = NETWORK.trips.find((y) => y !== t && y.st !== 'Arrived' && y.veh === t.veh)
  return [
    ['Vehicle allocation', !!t.veh && !busy, busy ? `${t.veh} is also on ${busy.id}` : `${t.veh} · ${t.vt}`],
    ['Route', true, `${hubName(t.fc || t.from)} → ${dest(t.to)}`],
    ['Bag seals', ms.every((m) => x.seals.includes(m.seal)), `${ms.filter((m) => x.seals.includes(m.seal)).length} of ${ms.length} seals scanned`],
    ['Package count', ms.every((m) => x.bags.includes(bagOf(m))), `${ms.filter((m) => x.bags.includes(bagOf(m))).length} of ${ms.length} bags scanned · ${P} packages`],
    ['Load compatibility', loadOk(t) && !os.some((o) => o.blk), loadOk(t) ? `${tripWt(t)} of ${(VCAP[t.vt] || 5000).toLocaleString('en-IN')} kg, no incompatible cargo` : `${tripWt(t)} kg over ${t.vt} capacity`],
    ['Driver custody', !!x.cu && x.drv.trim().toUpperCase() === crewId(t), x.cu ? (x.drv.trim().toUpperCase() === crewId(t) ? `Accepted by ${t.drv} (${crewId(t)})` : 'Driver ID does not match') : 'Driver must accept custody with their crew ID'],
  ]
}

// Inbound package scan. Returns [ok, message].
export function scanIn(k, m, raw) {
  const v = raw.trim().toUpperCase()
  const x = inSess(m.id)
  if (x.cl) return [false, 'Receiving is already closed for this manifest']
  const P = mfPk(m)
  const hit = P.find(([p]) => p === v)
  if (!hit) {
    if (x.extra.includes(v)) return [false, `${v} already recorded as extra`]
    x.extra.push(v)
    const o = fo(v.replace(/-\d{3}$/, ''))
    const mis = o && hubKind(k) === 'ds' && o.stn !== k
    addDisc(mis ? 'Misrouted' : 'Extra', k, o, `Inbound scan on ${m.id}`, { o: o?.id ?? v, awb: v })
    return [false, `${v} is not on manifest ${m.id}. Recorded as ${mis ? 'misrouted' : 'extra'}; put it in the exceptions cage.`]
  }
  if (x.sc.includes(v)) return [false, `${v} already scanned`]
  x.sc.push(v)
  x.miss = x.miss.filter((p) => p !== v)
  return [true, `${v} received`]
}
export function closeReceiving(k, m) {
  const x = inSess(m.id)
  const P = mfPk(m)
  if (P.some(([p]) => !x.sc.includes(p) && !x.miss.includes(p))) return [false, 'Reconcile every package first']
  x.cl = NOW()
  let moved = 0
  if (hubKind(k) === 'ds')
    [...new Set(P.filter(([p]) => x.sc.includes(p)).map(([, o]) => o))].forEach((o) => {
      if (o.st === 'INB' && o.stn === k && pkgs(o).every((p) => x.sc.includes(p))) {
        inboundScan(o)
        moved++
      }
    })
  x.dmg.forEach((p) => {
    const o = fo(p.replace(/-\d{3}$/, ''))
    addDisc('Damaged', k, o, `Inbound scan on ${m.id}`, { o: o ? o.id : p, awb: p })
  })
  bump()
  return [true, `Receiving closed${moved ? ` · ${plural(moved, 'shipment')} moved to station stock` : ''}`]
}
export function scanOut(t, raw, inScope) {
  const v = raw.trim().toUpperCase()
  const x = outSess(t.id)
  const ms = (t.mfs || []).map(gm)
  const bag = ms.find((m) => bagOf(m) === v)
  if (bag) {
    if (x.bags.includes(v)) return [false, `${v} already loaded`]
    x.bags.push(v)
    return [true, `${v} loaded (${plural(bag.ids.length, 'shipment')})`]
  }
  const sealBag = ms.find((m) => (m.seal || '').toUpperCase() === v)
  if (sealBag) {
    if (x.seals.includes(sealBag.seal)) return [false, `Seal ${v} already checked`]
    x.seals.push(sealBag.seal)
    return [true, `Seal ${v} intact on ${bagOf(sealBag)}`]
  }
  // Artifact MF(): bags with a shipment in scope.
  const other = MFS.find((m) => bagOf(m) === v && (!inScope || m.ids.some((id) => inScope.has(id))))
  if (other) return [false, `${v} belongs to ${other.trip || 'no trip'} going to ${dest(other.to)}, not this vehicle`]
  return [false, `${v} is not a bag or seal on trip ${t.id}`]
}

/* ---------- warehouse handover ---------- */
export const hov = (t) => (t.hov ??= { sc: [], id: 0, cu: 0, ok: 0 })
export const hovX = (t) => (HOVX[t.id] ??= { unx: [], disc: [], rel: null, acc: null, op: '' })
export function hovChecks(t) {
  const os = tripOrders(t)
  const P = os.flatMap(pkgs)
  const h = hov(t)
  const sc = P.filter((p) => h.sc.includes(p)).length
  const bl = os.filter((o) => o.blk)
  const ew = os.filter((o) => o.val > 50000)
  return [
    ['Package scans', sc === P.length, `${sc} of ${P.length} scanned`],
    ['No blocked shipments', !bl.length, bl.length ? `${bl.length} blocked by WMS inventory discrepancy` : 'All clear'],
    ['Seals recorded', true, `Trip seal ${t.seal} · ${(t.mfs || []).map((i) => gm(i)?.seal).join(', ')}`],
    ['E-way bills', ew.every((o) => o.ewb), ew.length ? `${ew.filter((o) => o.ewb).length} of ${ew.length} attached` : 'None needed'],
    ['Driver identity verified', !!h.id, h.id ? `${t.drv} · ${crewId(t)}` : 'Check licence and crew ID'],
    ['Custody signed', !!h.cu, h.cu ? 'Warehouse supervisor and driver signed' : 'Both parties to sign'],
  ]
}
export function hovConfirm(t, force = false) {
  if (!force && !hovChecks(t).every((c) => c[1])) return false
  const h = hov(t)
  h.ok = NOW()
  t.handover = h.ok
  wLog('Handover completed', t.id, `Package scans and custody verified · ${crewId(t)}`)
  tripOrders(t).forEach((o) => {
    log(o, FCS[t.fc]?.name ?? t.from, `Warehouse handover to ${t.drv} (${crewId(t)}) on ${t.id} · all packages scanned`)
    oOut('Pickup completed', o.id, `Handed over to ${t.id}`)
  })
  bump()
  return true
}
export const pkInfo = (o, p) => {
  const h = h01(p)
  return { wt: +(o.wt / Math.max(1, o.pcs)).toFixed(2), dim: `${30 + Math.round(h * 30)}×${20 + Math.round(h * 20)}×${10 + Math.round(h * 25)} cm`, ty: o.wt > 15 ? 'Carton (heavy)' : o.wt > 3 ? 'Carton' : 'Polybag' }
}
export const zoneOf = (o) => o.zone || `STG-${String.fromCharCode(65 + Math.floor(h01(o.id + 'z') * 6))}${1 + Math.floor(h01(o.id + 'zz') * 8)}`

/* ---------- arrival ---------- */
export function arrScan(raw) {
  const v = raw.trim().toUpperCase().replace(/\s+/g, ' ')
  if (!v) return null
  const vr = v.replace(/\s/g, '')
  const t = gt(v) || NETWORK.trips.find((x) => x.veh.replace(/\s/g, '') === vr && x.st === 'Departed')
  if (t) {
    if (t.st !== 'Departed') return [false, `${t.id}: ${t.st === 'Arrived' ? 'already arrived' : 'has not departed'}`]
    arriveTrip(t)
    return [true, `Vehicle ${t.veh} (${t.id}) arrived at ${dest(t.to)} · seal ${t.seal} intact · ${plural((t.mfs || []).length, 'bag')} to scan`]
  }
  if (/^(BG|MF)\d+$/.test(vr)) {
    const m = gm(`MF${vr.slice(2)}`)
    if (!m) return [false, `${v}: unknown bag`]
    if (m.st !== 'Received') return [false, `${bagOf(m)}: vehicle not arrived yet (${m.st.toLowerCase()})`]
    if (m.bscan) return [false, `${bagOf(m)}: already scanned`]
    m.bscan = NOW()
    bump()
    return [true, `Bag ${bagOf(m)} received · seal ${m.seal} verified · ${plural(m.ids.length, 'shipment')}`]
  }
  const o = fo(vr)
  if (!o) return [false, `${v}: not a trip, vehicle, bag or AWB`]
  if (o.st !== 'INB') return [false, `${o.awb}: already ${(ST[o.st]?.[0] ?? o.st).toLowerCase()}`]
  return inboundScan(o)
}

/* ---------- sorting routes (route mode) ---------- */
export function autoRoutes(orders) {
  const out = []
  const byStn = {}
  orders.filter((o) => o.st === 'DS' && !o.drs).forEach((o) => (byStn[o.stn] ??= []).push(o))
  Object.entries(byStn).forEach(([k, L]) => {
    const R = RIDERS[k]
    const sorted = nnSeq(L)
    const per = Math.ceil(sorted.length / R.length)
    R.forEach((r, i) => {
      const stops = sorted.slice(i * per, (i + 1) * per)
      if (stops.length) out.push({ id: `RT-${k.split('-')[1]}-${String(i + 1).padStart(2, '0')}`, stn: k, rider: r, stops, km: +routeKm(stops.map(oxy)).toFixed(1) })
    })
  })
  return out
}
export const allocate = (o, rider) => assignRider(o, rider)

/* ---------- trip manifest ---------- */
export const MFA = {}
export function mfaOf(t) {
  const x = (MFA[t.id] ??= { st: 'Open', ap: {}, hist: [] })
  if (t.dep && !x.ap.disp) x.ap.disp = { by: 'Dispatcher (auto at departure)', t: t.dep }
  if (!x.ap.load && (t.hov?.ok || t.dep)) x.ap.load = { by: `Loading supervisor${t.hov?.ok ? '' : ' (at dispatch)'}`, t: t.hov?.ok || t.dep }
  if (['Departed', 'Arrived'].includes(t.st) && x.st !== 'Reopened') x.st = 'Closed'
  return x
}
export function mfRecon(t) {
  const ms = (t.mfs || []).map(gm).filter(Boolean)
  const x = SCAN[`o${t.id}`] || { bags: [] }
  const sc = t.hov?.ok || t.dep ? ms.map(bagOf) : x.bags
  return {
    exp: ms.length, sc: ms.filter((m) => sc.includes(bagOf(m))).length, miss: t.dep ? ms.filter((m) => !sc.includes(bagOf(m))).length : 0,
    unexp: DISC.filter((d) => d.ty === 'Extra' && /on /.test(d.src) && (t.mfs || []).some((i) => d.src.includes(i))).length, inb: ms.filter((m) => m.bscan).length,
  }
}

/* ---------- gate, yard, docks ---------- */
export const GSTEPS = ['Gate entry', 'Security check', 'Queue', 'Parking', 'Dock', 'Load or unload done', 'Exit clearance']
export const SECCK = ['Driver licence and crew ID', 'Vehicle registration and permits', 'Seal intact (inbound) or empty (outbound)', 'No unauthorised passengers', 'Fire extinguisher and PPE']
export const EXITCK = ['Gate pass issued', 'Trip or receiving documents complete', 'Seal recorded on the vehicle', 'No company assets left on board']
export const BAYS = Array.from({ length: 24 }, (_, i) => `P${String(i + 1).padStart(2, '0')}`)
export const YARD = {} // tripId → { f, dir, in, sec, qt, bay, dock, dkT, ld, out }
export const DAP = [] // dock appointments
export const gStep = (y) => (!y?.in ? 0 : !y.sec ? 1 : !y.qt ? 2 : !y.bay && !y.dock ? 3 : !y.dock ? 4 : !y.ld ? 5 : !y.out ? 6 : 7)
export const facilities = (cityOK) => [...Object.keys(FCS).filter((k) => cityOK(FCS[k].city)), ...Object.keys(HUBS).filter((h) => cityOK(h) && !Object.values(FCS).some((f) => f.city === h))]
// Gate and yard share one facility choice (artifact PL.yf); dock management keeps its own (PL.df).
export function selectedFac(cityOK, scopeHub = '', k = 'fac') {
  const L = facilities(cityOK)
  const seen = `seenScope_${k}`
  if (scopeHub && L.includes(scopeHub) && HUB_UI[seen] !== scopeHub) HUB_UI[k] = scopeHub
  HUB_UI[seen] = scopeHub
  if (!L.includes(HUB_UI[k])) HUB_UI[k] = L[0]
  return HUB_UI[k]
}
const YH = {}
export function yardHistory(f) {
  if (YH[f]) return YH[f]
  const city = hubCity(f)
  YH[f] = Array.from({ length: 24 }, (_, i) => {
    const h = h01(f + 'yh' + i)
    const gin = day0() - (1 + Math.floor(i / 8)) * 864e5 + (6 + (i % 8) * 2) * 36e5
    const qw = 10 + h * 70
    const dw = 35 + h01(f + 'dw' + i) * 80
    return { veh: `${{ BLR: 'KA', BOM: 'MH', DEL: 'HR', HYD: 'TS', MAA: 'TN', CCU: 'WB', NAG: 'MH' }[city] ?? 'KA'} ${10 + Math.floor(h * 80)} ${['AB', 'CD', 'GT', 'HM'][i % 4]} ${1000 + Math.floor(h * 8999)}`, dir: i % 2 ? 'Inbound' : 'Outbound', gin, dk: gin + qw * 6e4, ld: gin + (qw + dw) * 6e4, out: gin + (qw + dw + 8 + h * 15) * 6e4 }
  })
  return YH[f]
}
export function yardList(f) {
  const city = hubCity(f)
  const out = NETWORK.trips.filter((t) => t.fc === f && t.st === 'Planned').map((t) => [t, 'Outbound'])
  const inc = NETWORK.trips
    .filter((t) => t.to === city && t.kind === 'Line-haul' && ((t.st === 'Departed' && t.eta - NOW() < 8 * 3600e3) || (t.st === 'Arrived' && NOW() - (t.arr || 0) < 12 * 3600e3)))
    .map((t) => [t, 'Inbound'])
  return [...out, ...inc].filter(([t]) => !YARD[t.id]?.out)
}
export function bookDock(f, t, kind) {
  const from = Math.max(NOW(), kind === 'Unloading' && t.st === 'Departed' ? t.eta : NOW())
  const dur = (kind === 'Loading' ? 75 : 60) * 60e3
  const docks = hubDocks(HMASTER[f]?.docks)
  for (let s = Math.ceil(from / 9e5) * 9e5; s < from + 24 * 3600e3; s += 9e5) {
    const d = docks.find((dk) => !DAP.some((a) => a.f === f && a.dock === dk && a.st !== 'Done' && a.s < s + dur && a.e > s))
    if (d) {
      const a = { id: `DA${500 + DAP.length}`, f, dock: d, kind, trip: t.id, s, e: s + dur, st: 'Booked' }
      DAP.push(a)
      return a
    }
  }
  return null
}
const DSB = {}
export function dockBoard(f) {
  const d = ymd2(NOW())
  const key = `${f}|${d}`
  if (DSB[key]) return DSB[key]
  const L = []
  const ty = ['Inbound', 'Outbound', 'Line-haul', 'Loading', 'Receiving', 'Cold chain', 'Returns']
  const nd = Math.min(5, HMASTER[f]?.docks ?? 5)
  for (let i = 0; i < nd; i++) {
    let s = 6 + h01(f + i + d) * 1.5
    while (s < 21) {
      const dur = 0.8 + h01(f + i + s) * 1.8
      const g = 0.2 + h01(f + i + s + 'g') * 1.4
      L.push({ dock: i, s: day0() + s * 36e5, e: day0() + (s + dur) * 36e5, k: i === 3 && s < 12 ? 'Cold chain' : ty[Math.floor(h01(f + i + Math.floor(s)) * ty.length)] })
      s += dur + g
    }
  }
  DSB[key] = L
  return L
}
export const DSBK = { Inbound: 'in', Receiving: 'in', 'Line-haul': 'in', Unloading: 'in', Outbound: 'out', Loading: 'out', 'Cold chain': 'cold', Returns: 'ret' }

/* ---------- capacity helpers ---------- */
export const stationVehiclesFree = (k) => {
  const L = FLEET.filter((f) => f.base === k && f.st === 'Active')
  const busy = new Set(NETWORK.orders.filter((o) => o.stn === k && o.st === 'OFD').map((o) => o.rider))
  return [L.filter((f) => !busy.has(f.who)).length, L.length]
}
export const crewOf = (k) => {
  const total = RIDERS[k].length + 3
  return [Math.round((total * crewPresence(k)) / 100), total]
}

/* ---------- inventory ---------- */
export const HINVT = [['bag', 'Reusable bags', 60, 'pcs'], ['pal', 'Pallets', 30, 'pcs'], ['cage', 'Roll cages', 12, 'pcs'], ['seal', 'Tamper seals', 500, 'pcs'], ['scan', 'Handheld scanners', 8, 'units'], ['ring', 'Ring scanners', 6, 'units'], ['prn', 'Label printers', 3, 'units']]
const HINV_STORE = {}
export function hubInv(k) {
  if (HINV_STORE[k]) return HINV_STORE[k]
  const kd = hubKind(k)
  const f = kd === 'ds' ? 0.3 : kd === 'gw' ? 0.8 : 1
  const o = {}
  HINVT.forEach(([c, , mn]) => {
    const h = h01(k + c)
    const tot = Math.round(mn * f * (1.1 + h * 0.9))
    o[c] = { tot, use: Math.round(tot * (0.3 + h01(k + c + 'u') * 0.5)), dmg: Math.round(tot * h01(k + c + 'd') * 0.08), min: Math.round(mn * f), req: 0, cnt: 0 }
  })
  HINV_STORE[k] = o
  return o
}

/* ---------- returns ---------- */
export const RBINS = ['Restock', 'Refurbish', 'Damaged / scrap', 'Return to merchant']
export function retReceive(x) {
  if (x.st === 'RTO') {
    x.rtoRecv = NOW() // shared with Returns & RTO (artifact S.ho)
    wLog('Return received', x.id, 'RTO received at hub')
  } else {
    x.st = 'Received at FC'
    x.ev?.push({ t: NOW(), note: 'Received at hub returns desk' })
    wLog('Return received', x.id, 'Reverse shipment received')
  }
  bump()
}
export function retSegregate(x, b) {
  x.seg = b
  wLog('Return QC completed', x.id, `Segregated to ${b}`)
  if (x.st === 'Received at FC') {
    x.st = 'Return closed'
    x.ev?.push({ t: NOW(), note: `Segregated to ${b} · return closed` })
    oOut('Return completed', x.ord, x.id)
  }
  bump()
}
export const binSug = (x) => (x.st === 'RTO' ? 'Restock' : /Damaged/.test(x.reason || '') ? 'Damaged / scrap' : /Defective/.test(x.reason || '') ? 'Refurbish' : /Wrong item|Not as described/.test(x.reason || '') ? 'Return to merchant' : 'Restock')

/* ---------- stock transfers ---------- */
export const STO = NETWORK.transfers
SEQ.sto ??= SEED_SEQ.sto // next STO id continues the artifact seed (STO59)
STO.forEach((s, i) => {
  s.lines ??= [[['EL-PH-128', 120], ['EL-SW-02', 200]], [['HM-MX-750', 80], ['HM-BS-QN', 150], ['BT-SK-05', 300]], [['GR-RC-05', 400]]][i % 3].map(([sku, q]) => {
    const k = SKUS.find((x) => x.sku === sku)
    return { sku, n: k.n, q, p: k.p, w: k.w, rq: s.st === 'Received with variance' ? (sku === 'HM-BS-QN' ? q - 3 : q) : null, dmg: s.st === 'Received with variance' && sku === 'HM-BS-QN' ? 2 : 0 }
  })
  s.val = s.lines.reduce((a, l) => a + l.q * l.p, 0)
  s.wt = +s.lines.reduce((a, l) => a + l.q * l.w, 0).toFixed(1)
  s.vt ??= '24 ft'
  s.dc ??= `DC/${FCS[s.from].city}/${4100 + i}`
  if (s.st !== 'Draft') Object.assign(s, { veh: s.veh ?? `KA 0${i + 1} TR ${5500 + i}`, drv: s.drv ?? 'Rajesh Yadav', seal: s.seal ?? `TS${3300000 + i}`, ewb: s.ewb ?? (s.val > 50000 ? `EWB 18120${4450 + i}` : ''), dep: s.dep ?? s.t, awb: s.awb ?? `DZ50201${i}88` })
})
export const STO_MAX_Q = 10000
export const stoErr = (lines) => {
  const l = lines.find((x) => { const q = String(x.q ?? '').trim(); return !/^\d+$/.test(q) || +q < 1 || +q > STO_MAX_Q })
  return l ? `Qty for ${l.sku} must be a whole number from 1 to ${STO_MAX_Q.toLocaleString('en-IN')}` : ''
}
export function newSTO(from, to, lines, vt) {
  const L = lines.filter((l) => +l.q > 0).map((l) => {
    const k = SKUS.find((x) => x.sku === l.sku)
    return { sku: k.sku, n: k.n, q: +l.q, p: k.p, w: k.w, rq: null, dmg: 0 }
  })
  const s = {
    id: `STO${++SEQ.sto}`, from, to, lines: L, val: L.reduce((a, l) => a + l.q * l.p, 0), wt: +L.reduce((a, l) => a + l.q * l.w, 0).toFixed(1), vt, st: 'Draft', t: NOW(),
    dc: `DC/${FCS[from].city}/${1000 + Math.floor(Math.random() * 9000)}`, ev: [{ t: NOW(), note: 'Transfer order created from WMS replenishment' }],
  }
  s.pcs = Math.max(1, Math.ceil(s.wt / 20))
  s.units = L.reduce((a, l) => a + l.q, 0)
  STO.push(s)
  bump()
  return s
}
// Artifact dispatchSTO: next e-way bill number (over ₹50,000), next AWB, ETA from lane distance.
export function dispatchSTO(s, p) {
  const n = ++UI_STATE.seq.awb
  Object.assign(s, {
    veh: p.veh || vehNo(FCS[s.from].city), vt: p.vt || s.vt, drv: p.drv || STO_DRV[Math.floor(Math.random() * STO_DRV.length)], seal: p.seal || `TS${1000000 + Math.floor(Math.random() * 9000000)}`,
    ewb: s.val > 50000 ? nextEwb() : '', awb: `${CFG.awb || 'DZ'}${n}${n % 7}`, dep: NOW(),
    eta: NOW() + (2 + hubDist(FCS[s.from].city, FCS[s.to].city) * 0.045) * 3600e3, st: 'In transit',
  })
  ;(s.ev ??= []).push({ t: NOW(), note: `Dispatched on ${s.veh} (${s.vt}) · seal ${s.seal}${s.ewb ? ` · ${s.ewb}` : ''}` })
  bump()
}
export function receiveSTO(s, rq, dmg) {
  s.lines.forEach((l, i) => {
    l.rq = +rq[i]
    l.dmg = +(dmg[i] || 0)
  })
  const v = s.lines.some((l) => l.rq !== l.q || l.dmg)
  s.st = v ? 'Received with variance' : 'Received'
  s.arr = NOW()
  if (v) s.short = s.lines.reduce((a, l) => a + (l.q - l.rq) + l.dmg, 0)
  ;(s.ev ??= []).push({ t: NOW(), note: `GRN posted to WMS at ${FCS[s.to].name}${v ? ' · variance raised' : ''}` })
  bump()
}

/* ---------- shared with Delivery Management (logic only, no screen content) ---------- */
// Station inbound: any shipment arrived at the destination (status INB) can be scanned in.
export const stationReceivable = (o) => o.st === 'INB'
// Open (once) the seal-mismatch investigation for a trip that arrived with a broken seal.
export function sealInv(t, note) {
  let d = DISC.find((x) => x.trip === t.id && x.ty === 'Seal mismatch')
  if (!d) d = addDisc('Seal mismatch', t.to, null, note || `Trip ${t.id}: seal read ${t.sealRead ?? 'not recorded'}, expected ${t.seal}`, { trip: t.id, code: t.sealRead ?? '' })
  bump()
  return d
}
export const sealOpen = (t) => t.sealOk === false && !DISC.some((d) => d.trip === t.id && d.ty === 'Seal mismatch' && d.st !== 'Open')

export { newTrip, startTrip, arriveTrip }
