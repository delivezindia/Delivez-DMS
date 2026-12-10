// Planning rules and algorithms: day/slot planning, pooling into loads, route metrics,
// stop-order optimisation and publishing a route as a Last-mile run sheet.
import { NETWORK, RIDERS } from '@/data/network.js'
import { UI_STATE, bump } from '@/data/store.js'

// Same event shape as Delivery lifecycle's log(). Kept local: lifecycle imports Network planning,
// which imports this file, so importing lifecycle here would create a load-order cycle.
const log = (o, loc, note) => (o.ev ??= []).push({ t: Date.now(), s: o.st, loc, note })

export const SLOTS = ['10:00–13:00', '13:00–16:00', '16:00–19:00', '19:00–21:00']
export const PLCG = ['General', 'Fragile', 'High value', 'Cold chain', 'Pharma', 'Dangerous goods']
export const PLST = ['NEW', 'RTD', 'MAN', 'LH', 'INB', 'DS']
export const MAX_DROPS = 18
export const DG_MAX = 6
export const HV_VALUE = 50000
export const COD_CAP = 50000
export const VEH = {
  '2W': { n: 'Two-wheeler', cap: 20, v: 18, ck: 4.5, co: 0.03 },
  '3W': { n: 'Three-wheeler', cap: 150, v: 15, ck: 9, co: 0.06 },
  Van: { n: 'Mini van', cap: 600, v: 14, ck: 16, co: 0.21 },
}
export const OBJ = [['distance', 'Shortest distance'], ['time', 'Fastest completion'], ['cost', 'Lowest cost'], ['windows', 'Meet delivery slots first'], ['balanced', 'Balance work across riders']]

const DAY = 864e5
const TAU = Math.PI * 2
export const day0 = (off = 0) => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.getTime() + off * DAY
}
export const dayOf = (t) => new Date(new Date(t).setHours(0, 0, 0, 0)).getTime()
export const ymd = (t) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
// 'YYYY-MM-DD' → local midnight (new Date('YYYY-MM-DD') would be UTC midnight).
export const fromYmd = (s) => {
  const [y, m, d] = String(s).split('-').map(Number)
  return new Date(y, m - 1, d).getTime()
}
export const i2d = (d) => (d === day0() ? 'Today' : d === day0(1) ? 'Tomorrow' : new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }))
export const next7 = () => Array.from({ length: 7 }, (_, i) => day0(i))

// Fixed-date holidays, on their next occurrence from today.
const nextOn = (m, d) => {
  const t = day0()
  let y = new Date(t).getFullYear()
  if (new Date(y, m - 1, d).getTime() < t) y++
  return ymd(new Date(y, m - 1, d).getTime())
}
export const HOLIDAYS = [[nextOn(12, 25), 'Christmas'], [nextOn(1, 1), "New Year's Day"]].sort((a, b) => a[0].localeCompare(b[0]))
export const holidayOf = (d) => HOLIDAYS.find((h) => h[0] === ymd(d))?.[1]
export const B2B_OPT = ['Appointment', 'Dock delivery']
// Why nothing can be delivered on day d for service `opt` ('' when it is a working day).
export const offDay = (d, opt) => holidayOf(d) || (new Date(d).getDay() === 0 && B2B_OPT.includes(opt) ? 'Sunday · B2B closed' : '')

// Shared selections across planning screens (station, date, route, optimiser result).
export const PLAN_UI = { stn: '', date: day0(), route: '', result: null, obj: 'distance' }
export const POOLS = []
export const ROUTES = []
export const PLOG = []
export const CFG = { maxStops: MAX_DROPS, sectors: 6, sameSlot: 1, sepTemp: 1, sepDG: 1, hvMax: 2 }
// Allowed range of each numeric pooling setting.
export const CFG_LIM = { maxStops: [4, 30], sectors: [1, 12], hvMax: [1, 6] }
// Hook set by Network planning: the station's daily delivery capacity (Capacity planning's figure).
export const PLAN_HOOKS = { cap: null }
let poolSeq = 100
let routeSeq = 200
let drsSeq = 700

/* ---------- crew capacity (shared with Network planning) ---------- */
// reps: relievers and riders shifted in; out: riders shifted away; res: reserved shipments.
export const CAPX = { reps: {}, out: {}, res: [] }
const kd = (k, d) => `${k}|${ymd(d)}`
export const relieversOf = (k, d) => CAPX.reps[kd(k, d)] ?? []
export const shiftedOut = (k, d) => CAPX.out[kd(k, d)] ?? []
export const ridersOn = (k, d = day0()) => Math.max(0, (RIDERS[k] || []).length - shiftedOut(k, d).length + relieversOf(k, d).length)
export const reservedOn = (k, d) => CAPX.res.filter((r) => r.k === k && r.d === ymd(d)).reduce((a, r) => a + r.n, 0)
// Station capacity for a day: riders × maximum drops per run, limited by vehicles, routes and hub
// space (the same figure as Network planning › Capacity planning).
export const plCap = (k, d = day0()) => (PLAN_HOOKS.cap ? PLAN_HOOKS.cap(k, d) : ridersOn(k, d) * MAX_DROPS)

/* ---------- geometry (fake positions around the station at 0,0, in km) ---------- */
const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
export const oxy = (o) => {
  const a = h01(o.id) * 6.283
  const r = 0.8 + h01(o.id + 'r') * 6.2
  return [Math.cos(a) * r, Math.sin(a) * r]
}
export const dkm = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * 1.3
export const routeKm = (pts) => {
  let s = 0
  let p = [0, 0]
  pts.forEach((q) => {
    s += dkm(p, q)
    p = q
  })
  return s + dkm(p, [0, 0])
}
export const nnSeq = (os) => {
  const left = os.slice()
  const out = []
  let p = [0, 0]
  while (left.length) {
    left.sort((a, b) => dkm(p, oxy(a)) - dkm(p, oxy(b)))
    const n = left.shift()
    out.push(n)
    p = oxy(n)
  }
  return out
}
const ang = (o) => {
  const p = oxy(o)
  return (Math.atan2(p[1], p[0]) + TAU) % TAU
}
const angDiff = (a, b) => {
  const x = Math.abs(a - b) % TAU
  return Math.min(x, TAU - x)
}

/* ---------- shipments ---------- */
export const fo = (id) => NETWORK.orders.find((o) => o.id === id)
export const cgOf = (o) => o.cg || (o.val > HV_VALUE ? 'High value' : h01(o.id + 'cg') < 0.06 ? 'Fragile' : h01(o.id + 'cg') > 0.975 ? 'Cold chain' : 'General')
export const cgCls = (c) => (c === 'Cold chain' || c === 'Pharma' ? 'TEMP' : c === 'Dangerous goods' ? 'DG' : 'GEN')
export const plDay = (o) => (o.plan ? o.plan.d : o.st === 'DS' || o.st === 'INB' ? day0() : o.st === 'LH' ? day0(1) : o.st === 'NEW' ? day0(3) : day0(2))
export const plEst = (o) => !o.plan && o.st !== 'DS'
export const plSlot = (o) => o.plan?.slot || o.slot || 'Any time'
export const promisedDay = (o) => dayOf(o.sla)
export const inPlanning = (o) => PLST.includes(o.st) && !o.drs
export const slotWin = (s) => {
  const m = String(s || '').match(/(\d{1,2}):(\d{2})\D+(\d{1,2}):(\d{2})/)
  return m ? [+m[1] + m[2] / 60, +m[3] + m[4] / 60] : null
}
const pad = (n) => String(n).padStart(2, '0')
// Hours → 'HH:MM'.
export const hm2 = (h) => {
  const m = Math.round(h * 60)
  return `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`
}
export const vehFor = (wt) => (wt <= 20 ? '2W' : wt <= 150 ? '3W' : wt <= 600 ? 'Van' : '')
export const poolOf = (o) => POOLS.find((p) => p.ids.includes(o.id) && p.st !== 'Rejected')

/* ---------- planner ---------- */
// Shipments at station k whose (planned or estimated) day is d.
export const dayCount = (k, d) => NETWORK.orders.filter((x) => x.stn === k && inPlanning(x) && plDay(x) === d).length
// First non-holiday day within a week, from the estimated day, with room at the station.
export function suggestDay(o) {
  const start = Math.max(plDay(o), day0())
  for (let i = 0; i < 7; i++) {
    const d = start + i * DAY
    if (dayCount(o.stn, d) < plCap(o.stn, d) && !holidayOf(d)) return d
  }
  return start
}
export const planShipment = (o, d, slot, by) => {
  o.plan = { d, slot, by, t: Date.now() }
  bump()
}
export const unplan = (o) => {
  delete o.plan
  bump()
}

/* ---------- pooling ---------- */
const stopLimit = (cl) => (cl === 'DG' ? DG_MAX : CFG.maxStops)
export function poolStats(ids) {
  const os = ids.map(fo).filter(Boolean)
  const wt = +os.reduce((a, o) => a + o.wt, 0).toFixed(1)
  const veh = vehFor(wt) || 'Van'
  return {
    wt, veh,
    solo: +os.reduce((a, o) => a + dkm([0, 0], oxy(o)) * 2, 0).toFixed(1),
    km: os.length ? +routeKm(nnSeq(os).map(oxy)).toFixed(1) : 0,
    fill: Math.round((wt / VEH[veh].cap) * 100),
  }
}
export const recalcPool = (p) => Object.assign(p, poolStats(p.ids))

// L: every planning shipment the caller can see. Proposals for this station and day are
// recomputed only when all their shipments are in L, so a narrower view never wipes others.
export function runPool(k, d, L) {
  const seen = new Set(L.map((o) => o.id))
  for (let i = POOLS.length - 1; i >= 0; i--) {
    const p = POOLS[i]
    if (p.stn === k && p.d === d && p.st === 'Proposed' && p.ids.every((id) => seen.has(id) || !fo(id) || !inPlanning(fo(id)))) POOLS.splice(i, 1)
  }
  const busy = new Set(POOLS.filter((p) => p.st !== 'Rejected').flatMap((p) => p.ids))
  const cand = L.filter((o) => o.stn === k && plDay(o) === d && !busy.has(o.id))
  const out = []
  const excluded = []
  const groups = {}
  cand.forEach((o) => {
    const cg = cgOf(o)
    if (o.wt > 600) return excluded.push([o.id, 'Over 600 kg: plan it through Transport as a dedicated vehicle'])
    const cl = CFG.sepDG && cg === 'Dangerous goods' ? 'DG' : CFG.sepTemp && cgCls(cg) === 'TEMP' ? 'TEMP' : 'GEN'
    const sl = CFG.sameSlot && slotWin(plSlot(o)) ? plSlot(o) : 'flex'
    const sec = Math.min(CFG.sectors - 1, Math.floor((ang(o) / TAU) * CFG.sectors))
    ;(groups[[cl, sl, sec].join('|')] ??= []).push(o)
  })
  Object.entries(groups)
    .sort()
    .forEach(([g, os]) => {
      const [cl, sl] = g.split('|')
      os.sort((a, b) => ang(a) - ang(b))
      let cur = []
      let wt = 0
      let hv = 0
      const flush = () => {
        if (cur.length) out.push({ cl, sl, ids: cur.map((o) => o.id) })
        cur = []
        wt = 0
        hv = 0
      }
      os.forEach((o) => {
        const h = cgOf(o) === 'High value' ? 1 : 0
        if (cur.length && (cur.length >= stopLimit(cl) || wt + o.wt > 600 || hv + h > CFG.hvMax)) flush()
        cur.push(o)
        wt += o.wt
        hv += h
      })
      flush()
    })
  // merge small loads (< 4 stops) into the nearest compatible load
  const mAng = (p) => {
    const os = p.ids.map(fo)
    return (Math.atan2(os.reduce((a, o) => a + oxy(o)[1], 0), os.reduce((a, o) => a + oxy(o)[0], 0)) + TAU) % TAU
  }
  const sWt = (p) => p.ids.map(fo).reduce((a, o) => a + o.wt, 0)
  const sHv = (p) => p.ids.filter((id) => cgOf(fo(id)) === 'High value').length
  const okSl = (a, b) => a.sl === b.sl || a.sl === 'flex' || b.sl === 'flex'
  let moved = true
  while (moved) {
    moved = false
    out.sort((a, b) => a.ids.length - b.ids.length)
    for (let i = 0; i < out.length; i++) {
      const p = out[i]
      if (p.ids.length >= 4) continue
      const C = out
        .map((q, x) => [q, x])
        .filter(([q, x]) => x !== i && q.cl === p.cl && okSl(p, q) && q.ids.length + p.ids.length <= stopLimit(p.cl) && sWt(q) + sWt(p) <= 600 && sHv(q) + sHv(p) <= CFG.hvMax)
        .sort((a, b) => angDiff(mAng(a[0]), mAng(p)) - angDiff(mAng(b[0]), mAng(p)))
      if (C.length) {
        const q = C[0][0]
        q.ids.push(...p.ids)
        if (q.sl === 'flex') q.sl = p.sl
        out.splice(i, 1)
        moved = true
        break
      }
    }
  }
  out.forEach((p) => {
    POOLS.push({ id: `PL-${++poolSeq}`, stn: k, d, cl: p.cl, sl: p.sl, ids: p.ids, ...poolStats(p.ids), st: 'Proposed', t: Date.now() })
  })
  PLAN_UI.excluded = { k, d, ex: excluded }
  bump()
  return out.length
}

/* ---------- routes ---------- */
export function rMet(r, seq = r.seq) {
  const os = seq.map(fo).filter(Boolean)
  const V = VEH[r.veh] || VEH['2W']
  const [hh, mm] = String(r.start || '09:30').split(':')
  const t0 = +hh + (+mm || 0) / 60
  let t = t0
  let p = [0, 0]
  let km = 0
  let wait = 0
  const eta = []
  const late = []
  os.forEach((o) => {
    const q = oxy(o)
    const d = dkm(p, q)
    km += d
    t += d / V.v
    const w = slotWin(plSlot(o))
    if (w && t < w[0]) {
      wait += w[0] - t
      t = w[0]
    }
    eta.push(t)
    if (w && t > w[1]) late.push(o.id)
    t += (o.ch === 'B2B' ? 15 : 6) / 60
    p = q
  })
  const back = dkm(p, [0, 0])
  km += back
  t += back / V.v
  const wt = os.reduce((a, o) => a + o.wt, 0)
  return {
    km: +km.toFixed(1), mins: Math.round((km / V.v) * 60 + os.reduce((a, o) => a + (o.ch === 'B2B' ? 15 : 6), 0) + wait * 60),
    cost: Math.round(km * V.ck + os.length * 8), co2: +(km * V.co).toFixed(2), late, eta, wt: +wt.toFixed(1),
    fill: Math.round((wt / V.cap) * 100), start: t0, end: t, stops: os.length,
  }
}

export function buildRoute(pool, by) {
  const all = RIDERS[pool.stn] || ['—']
  const n = ROUTES.filter((x) => x.stn === pool.stn && x.d === pool.d).length
  const w = slotWin(pool.sl)
  const r = {
    id: `RT-${++routeSeq}`, pool: pool.id, stn: pool.stn, d: pool.d, veh: pool.veh, rider: all[n % Math.max(1, all.length)],
    start: pool.sl !== 'flex' && w ? hm2(w[0] - 0.5) : '09:30', seq: nnSeq(pool.ids.map(fo).filter(Boolean)).map((o) => o.id), st: 'Draft', hist: [`Built from ${pool.id} by ${by}`], t: Date.now(),
  }
  ROUTES.push(r)
  pool.st = 'Routed'
  bump()
  return r
}

export const routeReady = (r) => r.d === day0() && r.seq.length > 0 && r.seq.every((id) => fo(id)?.st === 'DS')

// Publishes a route that is today and fully at the station as a run sheet; otherwise schedules it.
// Returns { err } | { drs } | { scheduled: true }.
export function publishRoute(r, by) {
  if (rMet(r).fill > 100) return { err: 'Over vehicle capacity' }
  if (!r.seq.length) return { err: 'The route has no stops' }
  if (!routeReady(r)) {
    r.st = 'Scheduled'
    r.hist.push(`Scheduled for ${i2d(r.d)} by ${by}`)
    bump()
    return { scheduled: true }
  }
  const id = `DRS${++drsSeq}`
  NETWORK.drs.push({ id, stn: r.stn, rider: r.rider, ids: [...r.seq], st: 'Open', t: Date.now(), ct: 0, cashExp: 0, cash: 0 })
  r.seq.map(fo).forEach((o) => {
    o.st = 'OFD'
    o.rider = r.rider
    o.drs = id
    log(o, 'Delivery station', `Out for delivery with ${r.rider} on ${id} (route ${r.id})`)
  })
  r.drs = id
  r.st = 'Published'
  r.hist.push(`Published to dispatch as ${id} by ${by}`)
  UI_STATE.lastDrs = id
  bump()
  return { drs: id }
}

/* ---------- optimisation ---------- */
export function plScore(r, seq, obj) {
  const m = rMet(r, seq)
  const pen = m.late.length * (obj === 'windows' ? 500 : obj === 'balanced' ? 60 : 40)
  return (obj === 'time' ? m.mins : obj === 'cost' ? m.cost : m.km * (obj === 'windows' ? 1 : 3)) + pen
}
// Best order for `ids`; never worse than `ids` in its current order.
export function optSeq(r, ids, obj) {
  let s = obj === 'windows'
    ? ids.map(fo).sort((a, b) => (slotWin(plSlot(a)) || [24, 24])[1] - (slotWin(plSlot(b)) || [24, 24])[1]).map((o) => o.id)
    : nnSeq(ids.map(fo)).map((o) => o.id)
  let best = plScore(r, s, obj)
  let imp = true
  let n = 0
  while (imp && n < 60) {
    imp = false
    n++
    for (let i = 0; i < s.length - 1; i++)
      for (let j = i + 1; j < s.length; j++) {
        const t = s.slice(0, i).concat(s.slice(i, j + 1).reverse(), s.slice(j + 1))
        const sc = plScore(r, t, obj)
        if (sc < best - 1e-6) {
          s = t
          best = sc
          imp = true
        }
      }
  }
  return best < plScore(r, ids, obj) - 1e-6 ? s : ids.slice()
}

// Fingerprint of the routes an optimisation was run on; a result is stale once this changes.
export const routesSig = (R) => R.map((r) => [r.id, r.st, r.veh, r.rider, r.start, r.seq.join(',')].join(':')).join('|')
const objMetric = { distance: 'km', time: 'mins', cost: 'cost', windows: 'late', balanced: 'mins' }

// Returns { rows: [{ id, s (new seq), a (before), b (after) }], sp, a, b, note, k, d, sig }
export function runOptimisation(R, obj, k, d) {
  let seqs = R.map((r) => r.seq.slice())
  let note = ''
  let moved = false
  if (obj === 'balanced' && R.length > 1) {
    const all = R.flatMap((r) => r.seq).map(fo).filter(Boolean).sort((a, b) => ang(a) - ang(b))
    const per = Math.ceil(all.length / R.length)
    const split = R.map((_, i) => all.slice(i * per, (i + 1) * per).map((o) => o.id))
    // Cargo separation: dangerous goods and temperature-controlled stay on their own routes.
    const sep = R.some((r) => r.seq.some((id) => cgCls(cgOf(fo(id))) !== 'GEN'))
    const over = R.some((r, i) => rMet(r, split[i]).fill > 100)
    if (sep) note = 'Routes carry segregated cargo, so stops were only re-ordered, not moved between riders'
    else if (over) note = 'Moving stops would overload a vehicle, so stops were only re-ordered'
    else if (split.some((x) => !x.length)) note = 'Too few stops to share between riders, so stops were only re-ordered'
    else {
      seqs = split
      moved = true
    }
  }
  const rows = R.map((r, i) => ({ id: r.id, s: optSeq(r, seqs[i], obj), a: rMet(r) }))
  rows.forEach((x, i) => (x.b = rMet(R[i], x.s)))
  const sum = (k2, key) => rows.reduce((a, x) => a + (key === 'late' ? x[k2].late.length : x[k2][key]), 0)
  const tot = (k2) => ({ km: +sum(k2, 'km').toFixed(1), mins: sum(k2, 'mins'), cost: sum(k2, 'cost'), late: sum(k2, 'late') })
  const spread = (k2) => (rows.length ? Math.max(...rows.map((x) => x[k2].mins)) - Math.min(...rows.map((x) => x[k2].mins)) : 0)
  return { obj, t: Date.now(), rows, a: tot('a'), b: tot('b'), sp: [spread('a'), spread('b')], note, moved, k, d, sig: routesSig(R), metric: objMetric[obj] }
}

// Applies a result only if its routes are unchanged since the run. Returns false when stale.
export function applyOptimisation(res, k, by) {
  const R = res.rows.map((x) => ROUTES.find((y) => y.id === x.id))
  if (R.some((r) => !r || r.st === 'Published') || routesSig(R) !== res.sig) return false
  const label = OBJ.find((o) => o[0] === res.obj)[1]
  res.rows.forEach((x, i) => {
    const r = R[i]
    r.seq = x.s
    r.st = 'Optimised'
    r.hist.push(`Optimised for ${label.toLowerCase()} by ${by}: ${x.a.km} → ${x.b.km} km`)
  })
  if (res.moved)
    R.forEach((r) => {
      const p = POOLS.find((x) => x.id === r.pool)
      if (p) recalcPool(Object.assign(p, { ids: r.seq.slice() }))
    })
  PLOG.push({ t: Date.now(), k, o: label, n: res.rows.length, saved: Math.max(0, +(res.a.km - res.b.km).toFixed(1)) })
  bump()
  return true
}
