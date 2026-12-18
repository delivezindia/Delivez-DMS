// Reports & Analytics: business comparison, report library, custom report builder and the
// SLA, utilisation, cost and productivity reports. Each figure follows the artifact's own formula.
// Values built from a daily hash (h01 of the date) are illustrative, as in the artifact.
import { STATIONS } from '@/config/scope.js'
import { CH_TO_BIZ, HUBS, NETWORK, RIDERS, SLA_H, ST, VCAP, rate, tripCost, tripKm } from '@/data/network.js'
import { MFS, hubCity, tripOrders, tripWt } from '@/data/hub.js'
import { PICKUPS, h01 } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { rangeOK } from '@/hooks/useNetwork.js'
import { codFig, costOf, revOf, allEv } from '@/pages/FinanceCustomers/CodFinance/services/finance.js'
import { RULE, REAS, attOf, crew, ymd } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { nnSeq, oxy, routeKm } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { CASES, bagAge } from '@/pages/OrderToDelivery/CourierBags/services/bags.js'
import { RV } from '@/pages/OrderToDelivery/ReturnsRto/services/returns.js'
import { EXC, excSync } from '@/pages/OrderToDelivery/ExceptionsNdr/services/exceptions.js'
import { CHG, KMPL, fuelLog, isEV, mntDue, scopeV, setRng, util } from '@/pages/WorkforceFleet/FleetManagement/services/fleet.js'
import { tsOf, tsWork } from '@/pages/WorkforceFleet/CrewManagement/services/crew.js'
import { LMS } from '@/pages/BusinessServices/DelivezLocal/services/local.js'
import { NOWO } from '@/pages/BusinessServices/DelivezNow/services/now.js'
import { MOVES } from '@/pages/BusinessServices/DelivezMove/services/move.js'
import { GOB, goVc } from '@/pages/BusinessServices/DelivezGo/services/go.js'
import { tickets } from '@/pages/FinanceCustomers/CustomerExperience/services/cx.js'
import { AUDS, CAPA } from '@/pages/InsightsGovernance/QualityCompliance/services/quality.js'
import { dlq } from '@/pages/System/Integrations/services/integrations.js'

const now = () => Date.now()
export const fmtN = (n) => Math.round(n || 0).toLocaleString('en-IN')
export const inr = (n) => `₹${fmtN(n)}`
const hm = (h) => `${Math.floor(h)}h ${String(Math.round((h % 1) * 60)).padStart(2, '0')}m`
// Artifact hrnd0(key + dK()): a value in [0, 1) that stays the same for the whole day.
const dayH = (k = '') => h01(k + ymd(now()))

export const RP_UI = { m: 0, c: 'Delivery' }
export const RANGE_L = { today: 'Today', yday: 'Yesterday', '7d': 'Last 7 days', '30d': 'Last 30 days', all: 'All time' }
/* ---------- artifact met(): on time and late ---------- */
const open = (o) => !['DEL', 'RTO'].includes(o.st)
export function met(L) {
  const del = L.filter((o) => o.st === 'DEL')
  return {
    n: L.length,
    del: del.length,
    sla: del.length ? Math.round((del.filter((o) => o.pod && o.pod.t <= o.sla).length / del.length) * 100) : null,
    late: L.filter((o) => open(o) && o.sla < now()).length,
  }
}
const destH = (o) => STATIONS[o.stn].city
// Artifact TR(): trips carrying at least one bag with a shipment in scope.
const bagsOf = (O) => { const ids = new Set(O.map((o) => o.id)); return MFS.filter((m) => m.ids.some((i) => ids.has(i))) }
export const tripsOf = (O) => { const B = new Set(bagsOf(O).map((m) => m.id)); return NETWORK.trips.filter((t) => (t.mfs ?? []).some((id) => B.has(id))) }

/* ---------- business comparison ---------- */
// [name, completed, on-time or success %, cost per completed job]
export function bizPerf(orders) {
  const D = orders.filter((o) => o.st === 'DEL')
  const sla = (L) => (L.length ? Math.round((L.filter((o) => o.pod && o.pod.t <= o.sla).length / L.length) * 100) : 0)
  const cst = (L) => (L.length ? Math.round(L.reduce((a, o) => a + costOf(o).tot, 0) / L.length) : 0)
  const by = (ch) => D.filter((o) => o.ch === ch)
  const row = (n, ch) => [n, by(ch).length, sla(by(ch)), cst(by(ch))]
  const lmD = LMS.filter((x) => x.st === 'Delivered').length
  const nwD = NOWO.filter((o) => o.st === 'Delivered').length
  const goD = GOB.filter((b) => ['Delivered', 'Closed'].includes(b.st)).length
  return [
    row('Delivez Biz', 'B2B'),
    row('Delivez Express', 'E-commerce'),
    row('Delivez One', 'D2C'),
    ['Delivez Local', lmD, LMS.length ? Math.round((lmD / Math.max(1, LMS.filter((x) => ['Delivered', 'Refused'].includes(x.st)).length)) * 100) : 0, 210],
    ['Delivez Now', nwD, Math.round((nwD / Math.max(1, NOWO.filter((o) => ['Delivered', 'Failed'].includes(o.st)).length)) * 100), 62],
    ['Delivez Move', MOVES.filter((m) => m.cl.st === 'Closed').length + MOVES.filter((m) => m.stage >= 6).length, 100, 18500],
    ['Delivez Go', goD, GOB.length ? Math.round((goD / Math.max(1, GOB.filter((b) => b.st !== 'Requested').length)) * 100) : 0, Math.round(GOB.reduce((a, b) => a + goVc(b.vc)[4] * 90 + b.km * 14, 0) / Math.max(1, GOB.length))],
  ]
}

/* ---------- report library ---------- */
// Each item is [name, value]; a value that cannot be worked out shows '—' (artifact cell()).
const cell = (f) => {
  try {
    return f()
  } catch {
    return '—'
  }
}
export function RLIB(x) {
  const { orders: O, drs: D, stations: K, cityOK, scope } = x
  const T = tripsOf(O)
  setRng(scope.rng)
  const rOK = (t) => rangeOK(scope.rng, t)
  const del = O.filter((o) => o.st === 'DEL')
  const closed = O.filter((o) => ['DEL', 'RTO'].includes(o.st))
  const C = crew().filter((c) => K.includes(c.stn))
  const F = scopeV(cityOK, '', K)
  const P = PICKUPS
  const bags = bagsOf(O)
  const lh = T.filter((t) => t.kind === 'Line-haul')
  const pcS = (a, b) => `${Math.round((a / b) * 100)}%`
  excSync()
  const L = {
    Delivery: [
      ['Volume', () => `${fmtN(O.length)} shipments`],
      ['Success rate', () => (closed.length ? pcS(del.length, closed.length) : '—')],
      ['First-attempt success', () => (del.length ? pcS(del.filter((o) => !o.att).length, del.length) : '—')],
      ['Completion', () => (O.length ? `${pcS(closed.length, O.length)} closed` : '—')],
    ],
    Pickup: [
      ['Pickup success', () => (P.length ? pcS(P.filter((p) => p.st === 'Picked').length, Math.max(1, P.filter((p) => ['Picked', 'Failed'].includes(p.st)).length)) : '—')],
      ['Waiting time', () => `${Math.round(8 + dayH() * 12)} min average`],
      ['Missed pickups', () => P.filter((p) => p.st === 'Failed').length],
    ],
    SLA: [
      ['Breaches', () => O.filter((o) => (o.pod ? o.pod.t : now()) > o.sla && !['RTO', 'CXL'].includes(o.st)).length],
      ['On-time pickup', () => `${Math.round(90 + dayH('otp') * 8)}%`],
      ['On-time delivery', () => (del.length ? pcS(del.filter((o) => o.pod.t <= o.sla).length, del.length) : '—')],
    ],
    Dispatch: [
      ['Assignment time', () => `${Math.round(12 + dayH('as') * 20)} min from station arrival`],
      ['Reassignment', () => `${REAS.length} reassignments`],
      ['Batching efficiency', () => (D.length ? `${(D.reduce((a, d) => a + d.ids.length, 0) / D.length).toFixed(1)} drops per run` : '—')],
    ],
    Route: [
      ['Distance', () => `${Math.round(D.reduce((a, d) => a + routeKm(nnSeq(d.ids.map((i) => NETWORK.orders.find((o) => o.id === i)).filter(Boolean)).map(oxy)), 0))} km planned`],
      ['Planned versus actual', () => `+${Math.round(4 + dayH('pa') * 6)}% actual over plan`],
      ['Deviation', () => `${D.filter((d) => h01(`${d.id}dv`) * 0.38 - 0.04 > 0.15).length} runs over 15%`],
    ],
    Transport: [
      ['Trip utilisation', () => (T.length ? `${Math.round((T.reduce((a, t) => a + tripWt(t) / (VCAP[t.vt] || 5000), 0) / T.length) * 100)}%` : '—')],
      ['Line-haul', () => `${lh.length} trips`],
      ['Empty kilometres', () => `${fmtN(lh.filter((t) => t.st === 'Arrived' && !t.bh).reduce((a, t) => a + tripKm(t), 0))} km`],
    ],
    Hub: [
      ['Throughput', () => `${O.filter((o) => o.ev.some((e) => e.s === 'DS' && rOK(e.t))).length} sorted`],
      ['Dwell time', () => `${(2 + dayH('dw') * 3).toFixed(1)} h average`],
      ['Sorting', () => `${O.filter((o) => o.st === 'DS').length} on bays now`],
      ['Staging', () => `${bags.filter((m) => m.st === 'Closed' && !m.trip).length} bags staged`],
    ],
    Bag: [
      ['Bag ageing', () => `${bags.filter((m) => bagAge(m)).length} overdue`],
      ['Missing bags', () => CASES.filter((c) => c.type === 'Lost bag').length],
      ['Discrepancies', () => `${CASES.filter((c) => c.st !== 'Closed').length} open`],
    ],
    Crew: [
      // The artifact divides by 7 days whatever the date range.
      ['Productivity', () => `${(O.filter((o) => o.pod && rOK(o.pod.t)).length / Math.max(1, C.filter((c) => c.r === 'Rider').length) / 7).toFixed(1)} drops per rider-day`],
      ['Attendance', () => `${Math.round((C.filter((c) => ['Present', 'Late'].includes(attOf(c))).length / Math.max(1, C.length)) * 100)}% today`],
      ['Working hours', () => `${hm(C.reduce((a, c) => a + tsWork(tsOf(c)), 0))} today`],
      ['Quality', () => `${Math.round(92 + dayH('cq') * 6)}/100`],
    ],
    Fleet: [
      ['Utilisation', () => `${Math.round(F.reduce((a, f) => a + util(f).u, 0) / Math.max(1, F.length))}%`],
      ['Fuel', () => `${fuelLog().length} fuel entries`],
      ['EV charging', () => `${Object.keys(CHG).length} sessions`],
      ['Maintenance', () => `${F.filter(mntDue).length} due`],
    ],
    Financial: [
      ['COD', () => `${inr(codFig(K, D).col)} collected`],
      ['Costing', () => (del.length ? `${inr(del.reduce((a, o) => a + costOf(o).tot, 0) / del.length)} per delivery` : '—')],
      ['Profitability', () => (del.length ? `${Math.round((del.reduce((a, o) => a + (revOf(o) - costOf(o).tot), 0) / Math.max(1, del.reduce((a, o) => a + revOf(o), 0))) * 100)}% margin` : '—')],
      ['Billing leakage', () => `${allEv(O).filter((e) => e.miss).length} missed charges`],
    ],
    Returns: [
      ['NDR', () => `${O.filter((o) => o.st === 'NDR').length} open`],
      ['RTO', () => O.filter((o) => o.st === 'RTO').length],
      ['Return turnaround', () => `${(2 + dayH('rt') * 3).toFixed(1)} days`],
      ['Recovery', () => `${RV().filter((r) => /Received|closed/.test(r.st)).length} received`],
    ],
    Customer: [
      ['Satisfaction', () => `${(4.2 + dayH('cs') * 0.6).toFixed(1)} / 5`],
      ['Complaints', () => tickets().length],
      ['Resolution time', () => `${Math.round(6 + dayH('rs') * 14)} h average`],
    ],
    Quality: [
      ['Damage', () => `${EXC.filter((c) => c.type === 'Shipment damaged').length} cases`],
      ['Audit findings', () => AUDS.reduce((a, au) => a + (au.f || 0), 0)],
      ['Corrective actions', () => `${CAPA.filter((c) => c.st !== 'Closed').length} open`],
    ],
    Integration: [
      ['Failed events', () => dlq().length],
      ['Synchronisation delays', () => `${Math.round(2 + dayH('sd') * 8)} s median`],
    ],
    Sustainability: [
      ['Fuel efficiency', () => { const E = F.filter((f) => KMPL[f.t]); return E.length ? `${(E.reduce((a, f) => a + KMPL[f.t], 0) / E.length).toFixed(1)} km/l` : '—' }],
      ['EV utilisation', () => `${Math.round((F.filter(isEV).length / Math.max(1, F.length)) * 100)}% of fleet electric`],
      ['Estimated emissions', () => `${fmtN(Math.round(T.reduce((a, t) => a + tripKm(t), 0) * 0.85))} kg CO₂e (line-haul)`],
    ],
  }
  return Object.fromEntries(Object.entries(L).map(([k, items]) => [k, items.map(([n, f]) => [n, cell(f)])]))
}

/* ---------- custom report builder ---------- */
export const BIZN = { biz: 'Delivez Biz · B2B', exp: 'Delivez Express · E-commerce', one: 'Delivez One · D2C', ful: 'Delivez Fulfilment · transfers' }
const fD = (t) => new Date(t).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
export const RDIM = {
  Business: (o) => BIZN[CH_TO_BIZ[o.ch]] ?? o.ch,
  Hub: (o) => STATIONS[o.stn].name,
  City: (o) => STATIONS[o.stn].cn,
  Status: (o) => ST[o.st]?.[0] ?? o.st,
  Day: (o) => fD(o.created),
  Rider: (o) => o.rider || 'Unassigned',
  Payment: (o) => o.pay,
}
export const RMEA = {
  Shipments: (L) => L.length,
  Delivered: (L) => L.filter((o) => o.st === 'DEL').length,
  'Success %': (L) => { const c = L.filter((o) => ['DEL', 'RTO'].includes(o.st)); return c.length ? Math.round((L.filter((o) => o.st === 'DEL').length / c.length) * 100) : 0 },
  'First-attempt %': (L) => { const d = L.filter((o) => o.st === 'DEL'); return d.length ? Math.round((d.filter((o) => !o.att).length / d.length) * 100) : 0 },
  'COD ₹': (L) => L.reduce((a, o) => a + (o.cod || 0), 0),
  'Value ₹': (L) => L.reduce((a, o) => a + o.val, 0),
  'Weight kg': (L) => +L.reduce((a, o) => a + o.wt, 0).toFixed(1),
}

// Small arithmetic parser (+ − × ÷ and brackets); no code is evaluated.
export function calc(expr) {
  const s = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\s+/g, '')
  let i = 0
  const num = () => {
    if (s[i] === '(') { i++; const v = add(); if (s[i++] !== ')') throw 0; return v }
    if (s[i] === '-') { i++; return -num() }
    const m = /^\d+(\.\d+)?/.exec(s.slice(i))
    if (!m) throw 0
    i += m[0].length
    return +m[0]
  }
  const mul = () => { let v = num(); while (s[i] === '*' || s[i] === '/') { const op = s[i++]; const r = num(); v = op === '*' ? v * r : v / r } return v }
  const add = () => { let v = mul(); while (s[i] === '+' || s[i] === '-') { const op = s[i++]; const r = mul(); v = op === '+' ? v + r : v - r } return v }
  try {
    const v = add()
    return i === s.length && Number.isFinite(v) ? +v.toFixed(2) : null
  } catch {
    return null
  }
}
// Shared with the admin and city operations roles by default (artifact: admin and city ticked).
const RB0 = () => ({ name: '', dim: 'Hub', mea: ['Shipments', 'Delivered', 'Success %'], fx: '', fl: { biz: '', st: '' }, roles: ['super_admin', 'city_ops_manager'] })
export const RB = RB0()
export function rbRun(orders, r) {
  const L = orders.filter((o) => (!r.fl.biz || CH_TO_BIZ[o.ch] === r.fl.biz) && (!r.fl.st || o.st === r.fl.st))
  const g = {}
  L.forEach((o) => (g[RDIM[r.dim](o)] ??= []).push(o))
  return Object.entries(g)
    .map(([k, os]) => ({
      k,
      v: Object.fromEntries(r.mea.map((m) => [m, RMEA[m](os)])),
      fx: r.fx ? calc(r.fx.replace(/\{([^}]+)\}/g, (_, n) => (RMEA[n] ? `(${RMEA[n](os)})` : 'x'))) : undefined,
    }))
    .sort((a, b) => (b.v[r.mea[0]] || 0) - (a.v[r.mea[0]] || 0))
}
export const SAVED = []
const clone = (r) => ({ ...r, mea: [...r.mea], fl: { ...r.fl }, roles: [...r.roles] })
// Saving again under the same name updates that report and keeps its schedule.
export function rbSave(by) {
  if (!RB.name.trim()) return { err: 'Give the report a name' }
  if (!RB.roles.length) return { err: 'Share with at least one role' }
  const ex = SAVED.find((x) => x.name === RB.name)
  const rec = { ...clone(RB), by, t: now(), sch: ex?.sch ?? null }
  if (ex) Object.assign(ex, rec)
  else SAVED.push(rec)
  bump()
  return { msg: 'Report saved' }
}
export function rbOpen(x) {
  Object.assign(RB, clone(x))
  bump()
}
export function rbSch(f, to) {
  const t = to.trim()
  if (!RB.name.trim()) return { err: 'Save the report with a name first' }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t)) return { err: 'Enter a valid email address' }
  const x = SAVED.find((y) => y.name === RB.name)
  if (!x) return { err: 'Save the report first' }
  x.sch = { f, to: t }
  bump()
  return { msg: `Scheduled ${f} to ${t}` }
}
export function rbTable(rows, r, sep) {
  const q = (v) => (sep === ',' ? `"${String(v).replace(/"/g, '""')}"` : String(v))
  const head = [r.dim, ...r.mea, ...(r.fx ? ['Formula'] : [])]
  return [head, ...rows.map((x) => [x.k, ...r.mea.map((m) => x.v[m]), ...(r.fx ? [x.fx ?? ''] : [])])].map((l) => l.map(q).join(sep)).join('\n')
}
export const toCsv = (head, rows) => [head, ...rows].map((l) => l.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')

/* ---------- SLA report ---------- */
export const BZ3 = ['B2B', 'E-commerce', 'D2C']
export function slaReport(orders) {
  const cs = Object.keys(HUBS).filter((h) => orders.some((o) => destH(o) === h))
  const matrix = BZ3.map((ch) => ({ n: ch, cells: cs.map((h) => met(orders.filter((o) => o.ch === ch && destH(o) === h))), tot: met(orders.filter((o) => o.ch === ch)) }))
  const svc = Object.keys(SLA_H).map((op) => [op, met(orders.filter((o) => o.opt === op))]).filter(([, x]) => x.n)
  return { cs, matrix, svc }
}

/* ---------- utilisation ---------- */
// Riders: shipments out, delivered and failed against the daily drop limit. Vehicles: load on the
// first trip booked on them. Stations: shipments in scope against riders × daily drop limit.
export function utilRows({ orders, stations, cityOK, scope }) {
  const cap = RULE.maxDrops
  const inRng = NETWORK.orders.filter((o) => rangeOK(scope.rng, o.created))
  const rows = []
  stations.forEach((k) => RIDERS[k].forEach((r) => {
    const L = inRng.filter((o) => o.stn === k && (o.rider === r || o.pod?.rider === r))
    const used = L.filter((o) => o.st === 'OFD').length + L.filter((o) => o.st === 'DEL' && o.pod?.rider === r).length + L.filter((o) => ['NDR', 'RTO'].includes(o.st)).length
    rows.push([`${r} · ${STATIONS[k].name}`, 'Rider', used, cap])
  }))
  scopeV(cityOK, '', stations).filter((f) => f.cap > 50).forEach((f) => {
    const t = NETWORK.trips.find((x) => x.veh === f.id)
    rows.push([f.id, f.t, t ? Math.round(tripOrders(t).reduce((a, o) => a + o.wt, 0)) : 0, f.cap])
  })
  stations.forEach((k) => rows.push([STATIONS[k].name, 'Station', orders.filter((o) => o.stn === k).length, RIDERS[k].length * cap]))
  return rows.map(([k, ty, used, c]) => ({ k, ty, used, cap: c, u: Math.round((used / Math.max(1, c)) * 100) }))
}

/* ---------- cost (artifact rates) ---------- */
// First mile ₹22 and hub handling ₹27 a shipment, last mile ₹38 an attempt, line-haul by trip cost
// shared by the weight carried; revenue is the freight rate.
const tripAlloc = (t) => tripCost(t) * Math.min(1, tripOrders(t).reduce((a, o) => a + o.wt, 0) / (VCAP[t.vt] || 5000))
export function costRows(orders) {
  const trips = tripsOf(orders)
  const cs = Object.keys(HUBS).filter((h) => orders.some((o) => destH(o) === h))
  return cs.map((h) => {
    const os = orders.filter((o) => destH(o) === h)
    const n = os.length
    const fm = n * 22
    const lh = trips.filter((t) => t.to === h || hubCity(t.to) === h).reduce((a, t) => a + tripAlloc(t), 0)
    const hd = n * 27
    const lm = os.reduce((a, o) => a + ((o.att || 0) + (o.st === 'DEL' ? 1 : 0)) * 38, 0)
    const c = fm + lh + hd + lm
    const rv = os.reduce((a, o) => a + rate(o), 0)
    return { h, n, fm, lh, hd, lm, c, rv, m: Math.round(((rv - c) / rv) * 100) }
  })
}

/* ---------- productivity ---------- */
export function prodRows(orders, stations) {
  return stations.map((k) => {
    const os = orders.filter((o) => o.stn === k)
    const del = os.filter((o) => o.st === 'DEL')
    const gaps = os.map((o) => { const a = o.ev.find((e) => e.s === 'DS'); const b = o.ev.find((e) => e.s === 'OFD'); return a && b ? (b.t - a.t) / 36e5 : null }).filter((x) => x != null)
    return {
      k, name: STATIONS[k].name,
      present: crew().filter((c) => c.stn === k && ['Present', 'Late'].includes(attOf(c))).length,
      inb: os.filter((o) => o.ev.some((e) => e.s === 'DS' || e.s === 'HOLD')).length,
      del: del.length,
      perR: (del.length / RIDERS[k].length).toFixed(1),
      gap: gaps.length ? (gaps.reduce((a, b) => a + b, 0) / gaps.length).toFixed(1) : '—',
    }
  })
}
