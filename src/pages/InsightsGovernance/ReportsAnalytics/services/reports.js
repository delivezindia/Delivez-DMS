// Reports & Analytics: business comparison, report library, custom report builder and the
// SLA, utilisation, cost and productivity reports. One on-time rule and one cost model
// (Finance's costOf) are used everywhere so the numbers reconcile across screens.
import { STATIONS } from '@/config/scope.js'
import { CH_TO_BIZ, HUBS, NETWORK, cityName, RIDERS, SLA_H, ST, VCAP, tripKm } from '@/data/network.js'
import { MFS, tripWt } from '@/data/hub.js'
import { PICKUPS, pkStat } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { codFig, costOf, revOf, allEv } from '@/pages/FinanceCustomers/CodFinance/services/finance.js'
import { RULE, REAS, attOf, crew } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { nnSeq, oxy, routeKm } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { CASES, bagAge } from '@/pages/OrderToDelivery/CourierBags/services/bags.js'
import { RV } from '@/pages/OrderToDelivery/ReturnsRto/services/returns.js'
import { EXC, excSync } from '@/pages/OrderToDelivery/ExceptionsNdr/services/exceptions.js'
import { CHG, KMPL, allV, fuelLog, isEV, mntDue, util } from '@/pages/WorkforceFleet/FleetManagement/services/fleet.js'
import { dayTimes } from '@/pages/WorkforceFleet/CrewManagement/services/crew.js'
import { LMS } from '@/pages/BusinessServices/DelivezLocal/services/local.js'
import { NOWO } from '@/pages/BusinessServices/DelivezNow/services/now.js'
import { MOVES, damaged } from '@/pages/BusinessServices/DelivezMove/services/move.js'
import { GOB, goVc } from '@/pages/BusinessServices/DelivezGo/services/go.js'
import { OUTBOX, ratingOf, tickets, tkOpen } from '@/pages/FinanceCustomers/CustomerExperience/services/cx.js'

const now = () => Date.now()
const DAY = 864e5
const day0 = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime()
export const fmtN = (n) => Math.round(n || 0).toLocaleString('en-IN')
const inr = (n) => `₹${fmtN(n)}`
// Load on a trip in kg: the trip's consolidated freight, as used by Finance's trip allocation.
export const tripLoad = (t) => Math.max(t.wt || 0, tripWt(t))
const pc = (a, b) => (b ? Math.round((a / b) * 100) : null)

export const RP_UI = { m: 0, c: 'Delivery' }
export const RANGE_L = { today: 'Today', yday: 'Yesterday', '7d': 'Last 7 days', '30d': 'Last 30 days', all: 'All time' }
// Days covered by the header date range, so daily capacity can be compared with usage.
export function rangeDays(rng, orders) {
  if (rng === 'today' || rng === 'yday') return 1
  if (rng === '7d') return 7
  if (rng === '30d') return 30
  const t = orders.map((o) => o.created)
  return t.length ? Math.max(1, Math.ceil((now() - Math.min(...t)) / DAY)) : 1
}

/* ---------- one definition of on time and breach ---------- */
const done = (o) => ['DEL', 'RTO', 'CXL'].includes(o.st)
export const onTime = (o) => o.st === 'DEL' && o.pod && o.pod.t <= o.sla
// Breached: delivered late, or still open past its promised time.
export const breached = (o) => (o.st === 'DEL' ? o.pod && o.pod.t > o.sla : !done(o) && o.sla < now())
export function slaOf(L) {
  const del = L.filter((o) => o.st === 'DEL')
  return { n: L.length, del: del.length, sla: pc(del.filter(onTime).length, del.length), br: L.filter(breached).length, risk: L.filter((o) => !done(o) && o.sla >= now() && o.sla < now() + 6 * 36e5).length }
}
const destH = (o) => STATIONS[o.stn].city

/* ---------- business comparison ---------- */
// [name, completed, on-time or success %, cost per completed job, scoped by header?]
export function bizPerf(orders) {
  const D = orders.filter((o) => o.st === 'DEL')
  const by = (ch) => D.filter((o) => o.ch === ch)
  const cst = (L) => (L.length ? Math.round(L.reduce((a, o) => a + costOf(o).tot, 0) / L.length) : 0)
  const row = (n, ch) => [n, by(ch).length, slaOf(by(ch)).sla ?? 0, cst(by(ch)), true]
  const lmD = LMS.filter((x) => x.st === 'Delivered')
  const nwD = NOWO.filter((o) => o.st === 'Delivered')
  const mvD = MOVES.filter((m) => m.stage >= 6 || m.cl.st === 'Closed')
  const goD = GOB.filter((b) => ['Delivered', 'Closed'].includes(b.st))
  return [
    row('Delivez Biz', 'B2B'),
    row('Delivez Express', 'E-commerce'),
    row('Delivez One', 'D2C'),
    ['Delivez Local', lmD.length, pc(lmD.length, LMS.filter((x) => ['Delivered', 'Refused'].includes(x.st)).length) ?? 0, 210, false],
    ['Delivez Now', nwD.length, pc(nwD.length, NOWO.filter((o) => ['Delivered', 'Failed'].includes(o.st)).length) ?? 0, 62, false],
    ['Delivez Move', mvD.length, pc(mvD.filter((m) => !damaged(m).length).length, mvD.length) ?? 0, 18500, false],
    ['Delivez Go', goD.length, pc(goD.length, GOB.filter((b) => b.st !== 'Requested').length) ?? 0, Math.round(goD.reduce((a, b) => a + goVc(b.vc)[4] * 90 + b.km * 14, 0) / Math.max(1, goD.length)), false],
  ]
}

/* ---------- report library ---------- */
const workH = (c) => {
  const d = dayTimes(c, day0())
  return d && d.in < now() ? Math.max(0, (Math.min(now(), d.out) - d.in) / 36e5 - d.br / 60) : 0
}
// Values marked sample are illustrative; everything else is calculated from records in scope.
export function RLIB(x) {
  const { orders: O, trips: T, drs: D, returns: R, stations: K, cityOK, days } = x
  const del = O.filter((o) => o.st === 'DEL')
  const closed = O.filter((o) => ['DEL', 'RTO'].includes(o.st))
  const C = crew().filter((c) => K.includes(c.stn))
  const F = allV().filter((f) => cityOK(STATIONS[f.base]?.city ?? f.base))
  const P = PICKUPS.filter((p) => K.includes(p.stn))
  const bags = MFS.filter((m) => m.ids.some((i) => O.some((o) => o.id === i)))
  const lh = T.filter((t) => t.kind === 'Line-haul')
  const tk = tickets()
  excSync()
  return {
    Delivery: [['Volume', `${fmtN(O.length)} shipments`], ['Success rate', closed.length ? `${pc(del.length, closed.length)}%` : '—'], ['First-attempt success', del.length ? `${pc(del.filter((o) => !o.att).length, del.length)}%` : '—'], ['Completion', O.length ? `${pc(closed.length, O.length)}% closed` : '—']],
    Pickup: [['Pickup success', P.some((p) => ['Picked', 'Failed'].includes(p.st)) ? `${pc(P.filter((p) => p.st === 'Picked').length, P.filter((p) => ['Picked', 'Failed'].includes(p.st)).length)}%` : '—'], ['Open requests', `${P.filter((p) => ['Requested', 'Assigned'].includes(p.st)).length}`], ['Missed pickups', `${P.filter((p) => pkStat(p) === 'Missed').length}`]],
    SLA: [['Breaches', `${O.filter(breached).length}`], ['At risk (next 6 h)', `${slaOf(O).risk}`], ['On-time delivery', del.length ? `${slaOf(O).sla}%` : '—']],
    Dispatch: [['Reassignment', `${REAS.length} reassignments`], ['Batching efficiency', D.length ? `${(D.reduce((a, d) => a + d.ids.length, 0) / D.length).toFixed(1)} drops per run` : '—'], ['Open run sheets', `${D.filter((d) => d.st === 'Open').length}`]],
    Route: [['Distance', `${fmtN(D.reduce((a, d) => a + routeKm(nnSeq(d.ids.map((i) => NETWORK.orders.find((o) => o.id === i)).filter(Boolean)).map(oxy)), 0))} km planned`], ['Runs', `${D.length}`], ['Stops per run', D.length ? (D.reduce((a, d) => a + d.ids.length, 0) / D.length).toFixed(1) : '—']],
    Transport: [['Trip utilisation', T.length ? `${Math.round((T.reduce((a, t) => a + tripLoad(t) / (VCAP[t.vt] || 5000), 0) / T.length) * 100)}%` : '—'], ['Line-haul', `${lh.length} trips`], ['Empty kilometres', `${fmtN(lh.filter((t) => t.st === 'Arrived' && !t.bh).reduce((a, t) => a + tripKm(t), 0))} km`]],
    Hub: [['Throughput', `${O.filter((o) => o.ev.some((e) => e.s === 'DS')).length} sorted`], ['Sorting', `${O.filter((o) => o.st === 'DS').length} on bays now`], ['Staging', `${bags.filter((m) => m.st === 'Closed' && !m.trip).length} bags staged`]],
    Bag: [['Bag ageing', `${bags.filter((m) => bagAge(m)).length} overdue`], ['Missing bags', `${CASES.filter((c) => /lost|missing/i.test(c.type)).length} cases`], ['Discrepancies', `${CASES.filter((c) => c.st !== 'Closed').length} open`]],
    Crew: [['Productivity', `${(O.filter((o) => o.pod).length / Math.max(1, C.filter((c) => c.r === 'Rider').length) / days).toFixed(1)} drops per rider-day`], ['Attendance', `${pc(C.filter((c) => ['Present', 'Late'].includes(attOf(c))).length, C.length) ?? 0}% today`], ['Working hours', `${fmtN(C.reduce((a, c) => a + workH(c), 0))} h today`]],
    Fleet: [['Utilisation', F.length ? `${Math.round(F.reduce((a, f) => a + util(f).u, 0) / F.length)}%` : '—'], ['Fuel', `${fuelLog().filter((e) => F.some((f) => f.id === e.veh)).length} fuel entries`], ['EV charging', `${Object.keys(CHG).length} sessions`], ['Maintenance', `${F.filter(mntDue).length} due`]],
    Financial: [['COD', `${inr(codFig(K).col)} collected`], ['Costing', del.length ? `${inr(del.reduce((a, o) => a + costOf(o).tot, 0) / del.length)} per delivery` : '—'], ['Profitability', del.length ? `${pc(del.reduce((a, o) => a + revOf(o) - costOf(o).tot, 0), del.reduce((a, o) => a + revOf(o), 0))}% margin` : '—'], ['Billing leakage', `${allEv(O).filter((e) => e.miss).length} missed charges`]],
    Returns: [['NDR', `${O.filter((o) => o.st === 'NDR').length} open`], ['RTO', `${O.filter((o) => o.st === 'RTO').length}`], ['Recovery', `${RV().filter((r) => R.some((x) => x.id === r.id) && /Received|closed/i.test(r.st)).length} received`]],
    Customer: [['Satisfaction', del.length ? `${(del.reduce((a, o) => a + ratingOf(o).s, 0) / del.length).toFixed(1)} / 5` : '—'], ['Complaints', `${tk.filter(tkOpen).length} open`], ['Resolved', `${tk.filter((t) => !tkOpen(t)).length}`]],
    Quality: [['Damage', `${EXC.filter((c) => c.type === 'Shipment damaged').length} cases`], ['Exceptions open', `${EXC.filter((c) => c.st !== 'Closed').length}`]],
    Integration: [['Updates sent to OMS', `${OUTBOX.length}`]],
    Sustainability: [['Fuel efficiency', F.some((f) => KMPL[f.t]) ? `${(F.filter((f) => KMPL[f.t]).reduce((a, f) => a + KMPL[f.t], 0) / F.filter((f) => KMPL[f.t]).length).toFixed(1)} km/l` : '—'], ['EV utilisation', `${pc(F.filter(isEV).length, F.length) ?? 0}% of fleet electric`], ['Estimated emissions', `${fmtN(T.reduce((a, t) => a + tripKm(t), 0) * 0.85)} kg CO₂e (line-haul)`]],
  }
}

/* ---------- custom report builder ---------- */
export const BIZN = { biz: 'Delivez Biz · B2B', exp: 'Delivez Express · E-commerce', one: 'Delivez One · D2C' }
export const RDIM = {
  Business: (o) => BIZN[CH_TO_BIZ[o.ch]] ?? o.ch,
  Hub: (o) => STATIONS[o.stn].name,
  City: (o) => cityName(o.city) ?? o.city,
  Status: (o) => ST[o.st]?.[0] ?? o.st,
  Day: (o) => new Date(o.created).toISOString().slice(0, 10),
  Rider: (o) => o.rider || o.pod?.rider || 'Unassigned',
  Payment: (o) => o.pay,
}
export const RMEA = {
  Shipments: (L) => L.length,
  Delivered: (L) => L.filter((o) => o.st === 'DEL').length,
  'Success %': (L) => pc(L.filter((o) => o.st === 'DEL').length, L.filter((o) => ['DEL', 'RTO'].includes(o.st)).length) ?? 0,
  'First-attempt %': (L) => pc(L.filter((o) => o.st === 'DEL' && !o.att).length, L.filter((o) => o.st === 'DEL').length) ?? 0,
  'On-time %': (L) => slaOf(L).sla ?? 0,
  'COD ₹': (L) => L.reduce((a, o) => a + (o.pay === 'COD' ? o.cod || 0 : 0), 0),
  'Value ₹': (L) => L.reduce((a, o) => a + o.val, 0),
  'Weight kg': (L) => +L.reduce((a, o) => a + o.wt, 0).toFixed(1),
}
export const fmtM = (m, v) => (v == null ? '—' : m.endsWith('%') ? `${v}%` : m.endsWith('₹') ? inr(v) : m.endsWith('kg') ? v.toLocaleString('en-IN', { maximumFractionDigits: 1 }) : fmtN(v))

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
export const RB = { name: '', dim: 'Hub', mea: ['Shipments', 'Delivered', 'Success %'], fx: '', fl: { biz: '', st: '' }, roles: ['super_admin', 'national_ops_head', 'city_ops_manager'] }
export function rbRun(orders, r) {
  const L = orders.filter((o) => (!r.fl.biz || CH_TO_BIZ[o.ch] === r.fl.biz) && (!r.fl.st || o.st === r.fl.st))
  const g = {}
  L.forEach((o) => (g[RDIM[r.dim](o)] ??= []).push(o))
  const rows = Object.entries(g).map(([k, os]) => ({
    k,
    v: Object.fromEntries(r.mea.map((m) => [m, RMEA[m](os)])),
    fx: r.fx ? (/\{([^}]+)\}/.test(r.fx) || /\d/.test(r.fx) ? calc(r.fx.replace(/\{([^}]+)\}/g, (_, n) => (RMEA[n] ? `(${RMEA[n](os)})` : 'x'))) : null) : undefined,
  }))
  return r.dim === 'Day' ? rows.sort((a, b) => a.k.localeCompare(b.k)) : rows.sort((a, b) => (b.v[r.mea[0]] || 0) - (a.v[r.mea[0]] || 0))
}
export const SAVED = []
const clone = (r) => ({ ...r, mea: [...r.mea], fl: { ...r.fl }, roles: [...r.roles] })
export function rbSave(by) {
  if (!RB.name.trim()) return { err: 'Give the report a name' }
  if (!RB.roles.length) return { err: 'Share with at least one role' }
  const i = SAVED.findIndex((x) => x.id === RB.id)
  const rec = { ...clone(RB), name: RB.name.trim(), by, t: now(), id: RB.id ?? `RPT-${101 + SAVED.length}`, sch: i >= 0 ? SAVED[i].sch : null }
  if (i >= 0) SAVED[i] = rec
  else SAVED.push(rec)
  RB.id = rec.id
  bump()
  return { msg: i >= 0 ? 'Report updated' : 'Report saved' }
}
export function rbOpen(x) {
  Object.assign(RB, clone(x), { id: x.id })
  bump()
}
export function rbNew() {
  Object.assign(RB, { id: undefined, name: '', dim: 'Hub', mea: ['Shipments', 'Delivered', 'Success %'], fx: '', fl: { biz: '', st: '' } })
  bump()
}
export function rbSch(f, to) {
  const x = SAVED.find((s) => s.id === RB.id)
  if (!x) return { err: 'Save the report first' }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to.trim())) return { err: 'Enter a valid email address' }
  x.sch = { f, to: to.trim() }
  bump()
  return { msg: `Scheduled ${f} to ${to.trim()}` }
}
export function rbTable(rows, r, sep) {
  const q = (v) => (sep === ',' ? `"${String(v).replace(/"/g, '""')}"` : String(v))
  const head = [r.dim, ...r.mea, ...(r.fx ? ['Formula'] : [])]
  return [head, ...rows.map((x) => [x.k, ...r.mea.map((m) => x.v[m]), ...(r.fx ? [x.fx ?? 'Invalid'] : [])])].map((l) => l.map(q).join(sep)).join('\n')
}
export const toCsv = (head, rows) => [head, ...rows].map((l) => l.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')

/* ---------- SLA report ---------- */
export const BZ3 = [['B2B', 'Delivez Biz · B2B'], ['E-commerce', 'Delivez Express · E-commerce'], ['D2C', 'Delivez One · D2C']]
export function slaReport(orders) {
  const cs = Object.keys(HUBS).filter((h) => orders.some((o) => destH(o) === h))
  const matrix = BZ3.map(([ch, n]) => ({ n, cells: cs.map((h) => slaOf(orders.filter((o) => o.ch === ch && destH(o) === h))), tot: slaOf(orders.filter((o) => o.ch === ch)) }))
  const svc = Object.keys(SLA_H).map((op) => [op, slaOf(orders.filter((o) => o.opt === op))]).filter(([, x]) => x.n)
  return { cs, matrix, svc, all: slaOf(orders), cityTot: cs.map((h) => slaOf(orders.filter((o) => destH(o) === h))) }
}

/* ---------- utilisation ---------- */
export function utilRows(orders, stations, cityOK, days) {
  const cap = RULE.maxDrops
  const rows = []
  stations.forEach((k) => RIDERS[k].forEach((r) => {
    const used = orders.filter((o) => o.stn === k && (o.rider === r || o.pod?.rider === r) && ['OFD', 'DEL', 'NDR', 'RTO'].includes(o.st)).length
    rows.push({ k: `${r} · ${STATIONS[k].name}`, ty: 'Rider', used, cap: cap * days, unit: 'drops' })
  }))
  allV().filter((f) => f.cap > 50 && cityOK(STATIONS[f.base]?.city ?? f.base)).forEach((f) => {
    const t = NETWORK.trips.find((x) => x.veh === f.id && x.st !== 'Arrived')
    rows.push({ k: f.id, ty: f.t, used: t ? Math.round(tripLoad(t)) : 0, cap: f.cap, unit: 'kg', note: t ? `Trip ${t.id}` : 'No trip now' })
  })
  stations.forEach((k) => rows.push({ k: STATIONS[k].name, ty: 'Station', used: orders.filter((o) => o.stn === k && ['OFD', 'DEL', 'NDR', 'RTO'].includes(o.st)).length, cap: RIDERS[k].length * cap * days, unit: 'drops' }))
  return rows.map((x) => ({ ...x, u: Math.round((x.used / Math.max(1, x.cap)) * 100) }))
}

/* ---------- cost (Finance cost model) ---------- */
export function costRows(orders) {
  const cs = Object.keys(HUBS).filter((h) => orders.some((o) => destH(o) === h))
  return cs.map((h) => {
    const os = orders.filter((o) => destH(o) === h && ['DEL', 'RTO'].includes(o.st))
    const c = os.map(costOf)
    const s = (k) => c.reduce((a, x) => a + x[k], 0)
    const tot = s('tot')
    const rv = os.reduce((a, o) => a + revOf(o), 0)
    return { h, name: cityName(h) ?? h, n: os.length, crew: s('crew'), veh: s('veh'), hub: s('hub'), lh: s('lh'), oth: s('tech') + s('ovh'), tot, rv, m: pc(rv - tot, rv) }
  }).filter((r) => r.n)
}

/* ---------- productivity ---------- */
export function prodRows(orders, stations, days) {
  return stations.map((k) => {
    const os = orders.filter((o) => o.stn === k)
    const del = os.filter((o) => o.st === 'DEL')
    const gaps = os.map((o) => { const a = o.ev.find((e) => e.s === 'DS'); const b = o.ev.findLast((e) => e.s === 'OFD'); return a && b && b.t > a.t ? (b.t - a.t) / 36e5 : null }).filter((x) => x != null)
    const C = crew().filter((c) => c.stn === k)
    return {
      k, name: STATIONS[k].name,
      present: C.filter((c) => ['Present', 'Late'].includes(attOf(c))).length, team: C.length,
      inb: os.filter((o) => o.ev.some((e) => e.s === 'DS' || e.s === 'HOLD')).length,
      del: del.length,
      perRd: +(del.length / RIDERS[k].length / days).toFixed(1),
      gap: gaps.length ? +(gaps.reduce((a, b) => a + b, 0) / gaps.length).toFixed(1) : null,
    }
  })
}
