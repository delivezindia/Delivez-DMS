// Planning rules and algorithms: day/slot planning, pooling into loads, route metrics,
// stop-order optimisation and publishing a route as a Last-mile run sheet.
import { NETWORK, RIDERS } from '@/data/network.js'
import { UI_STATE, bump } from '@/data/store.js'
import { log } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'

export const SLOTS = ['10:00–13:00', '13:00–16:00', '16:00–19:00', '19:00–21:00']
export const PLCG = ['General', 'Fragile', 'High value', 'Cold chain', 'Pharma', 'Dangerous goods']
export const PLST = ['NEW', 'RTD', 'MAN', 'LH', 'INB', 'DS']
export const MAX_DROPS = 18
export const COD_CAP = 50000
export const VEH = {
  '2W': { n: 'Two-wheeler', cap: 20, v: 18, ck: 4.5, co: 0.03 },
  '3W': { n: 'Three-wheeler', cap: 150, v: 15, ck: 9, co: 0.06 },
  Van: { n: 'Mini van', cap: 600, v: 14, ck: 16, co: 0.21 },
}
export const OBJ = [['distance', 'Shortest distance'], ['time', 'Fastest completion'], ['cost', 'Lowest cost'], ['windows', 'Meet delivery slots first'], ['balanced', 'Balance work across riders']]

const DAY = 864e5
export const day0 = (off = 0) => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.getTime() + off * DAY
}
export const ymd = (t) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const i2d = (d) => (d === day0() ? 'Today' : d === day0(1) ? 'Tomorrow' : new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }))
export const next7 = () => Array.from({ length: 7 }, (_, i) => day0(i))

export const HOLIDAYS = [[ymd(day0(18)), 'Christmas'], [ymd(day0(25)), "New Year's Day"]]
export const holidayOf = (d) => HOLIDAYS.find((h) => h[0] === ymd(d))?.[1]

// Shared selections across planning screens (station, date, route, optimiser result).
export const PLAN_UI = { stn: '', date: day0(), route: '', result: null, obj: 'distance' }
export const POOLS = []
export const ROUTES = []
export const PLOG = []
export const CFG = { maxStops: MAX_DROPS, sectors: 6, sameSlot: 1, sepTemp: 1, sepDG: 1, hvMax: 2 }
let poolSeq = 100
let routeSeq = 200
let drsSeq = 700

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
  return (Math.atan2(p[1], p[0]) + Math.PI * 2) % (Math.PI * 2)
}

/* ---------- shipments ---------- */
export const fo = (id) => NETWORK.orders.find((o) => o.id === id)
export const cgOf = (o) => o.cg || (o.val > 50000 ? 'High value' : h01(o.id + 'cg') < 0.06 ? 'Fragile' : h01(o.id + 'cg') > 0.975 ? 'Cold chain' : 'General')
export const cgCls = (c) => (c === 'Cold chain' || c === 'Pharma' ? 'TEMP' : c === 'Dangerous goods' ? 'DG' : 'GEN')
export const plDay = (o) => (o.plan ? o.plan.d : o.st === 'DS' || o.st === 'INB' ? day0() : o.st === 'LH' ? day0(1) : o.st === 'NEW' ? day0(3) : day0(2))
export const plEst = (o) => !o.plan && o.st !== 'DS'
export const plSlot = (o) => o.plan?.slot || o.slot || 'Any time'
export const plCap = (k) => (RIDERS[k] || []).length * MAX_DROPS
export const inPlanning = (o) => PLST.includes(o.st) && !o.drs
export const slotWin = (s) => {
  const m = String(s || '').match(/(\d{1,2}):(\d{2})\D+(\d{1,2}):(\d{2})/)
  return m ? [+m[1] + m[2] / 60, +m[3] + m[4] / 60] : null
}
export const hm2 = (h) => `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`
export const vehFor = (wt) => (wt <= 20 ? '2W' : wt <= 150 ? '3W' : wt <= 600 ? 'Van' : '')
export const poolOf = (o) => POOLS.find((p) => p.ids.includes(o.id) && p.st !== 'Rejected')

/* ---------- planner ---------- */
export function suggestDay(o, plannedCount) {
  const start = Math.max(plDay(o), day0())
  for (let i = 0; i < 7; i++) {
    const d = start + i * DAY
    if (!holidayOf(d) && plannedCount(o.stn, d) < plCap(o.stn)) return d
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
export function runPool(k, d, L) {
  const busy = new Set(POOLS.filter((p) => ['Approved', 'Routed'].includes(p.st)).flatMap((p) => p.ids))
  const cand = L.filter((o) => o.stn === k && plDay(o) === d && !busy.has(o.id))
  const out = []
  const excluded = []
  const groups = {}
  cand.forEach((o) => {
    const cg = cgOf(o)
    if (o.wt > 600) return excluded.push([o.id, 'Over 600 kg: plan it through Transport as a dedicated vehicle'])
    const cl = CFG.sepDG && cg === 'Dangerous goods' ? 'DG' : CFG.sepTemp && cgCls(cg) === 'TEMP' ? 'TEMP' : 'GEN'
    const sl = CFG.sameSlot && slotWin(plSlot(o)) ? plSlot(o) : 'flex'
    const sec = Math.floor((ang(o) / (Math.PI * 2)) * CFG.sectors)
    ;(groups[[cl, sl, sec].join('|')] ??= []).push(o)
  })
  const limit = (cl) => (cl === 'DG' ? 6 : CFG.maxStops)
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
        if (cur.length && (cur.length >= limit(cl) || wt + o.wt > 600 || hv + h > CFG.hvMax)) flush()
        cur.push(o)
        wt += o.wt
        hv += h
      })
      flush()
    })
  // merge small loads (< 4 stops) into the nearest compatible load
  const mAng = (p) => {
    const os = p.ids.map(fo)
    return Math.atan2(os.reduce((a, o) => a + oxy(o)[1], 0), os.reduce((a, o) => a + oxy(o)[0], 0))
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
        .filter(([q, x]) => x !== i && q.cl === p.cl && okSl(p, q) && q.ids.length + p.ids.length <= limit(p.cl) && sWt(q) + sWt(p) <= 600 && sHv(q) + sHv(p) <= CFG.hvMax)
        .sort((a, b) => Math.abs(mAng(a[0]) - mAng(p)) - Math.abs(mAng(b[0]) - mAng(p)))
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
  for (let i = POOLS.length - 1; i >= 0; i--) if (POOLS[i].stn === k && POOLS[i].d === d && POOLS[i].st === 'Proposed') POOLS.splice(i, 1)
  out.forEach((p) => {
    const os = p.ids.map(fo)
    const wt = +os.reduce((a, o) => a + o.wt, 0).toFixed(1)
    const veh = vehFor(wt)
    POOLS.push({
      id: `PL-${++poolSeq}`, stn: k, d, cl: p.cl, sl: p.sl, ids: p.ids, veh, wt,
      solo: +os.reduce((a, o) => a + dkm([0, 0], oxy(o)) * 2, 0).toFixed(1),
      km: +routeKm(nnSeq(os).map(oxy)).toFixed(1), fill: Math.round((wt / VEH[veh].cap) * 100), st: 'Proposed', t: Date.now(),
    })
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
  let t = +hh + (+mm || 0) / 60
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
    fill: Math.round((wt / V.cap) * 100), end: t, stops: os.length,
  }
}

export function buildRoute(pool, by) {
  const n = ROUTES.filter((r) => r.stn === pool.stn && r.d === pool.d).length
  const w = slotWin(pool.sl)
  const r = {
    id: `RT-${++routeSeq}`, pool: pool.id, stn: pool.stn, d: pool.d, veh: pool.veh, rider: RIDERS[pool.stn][n % RIDERS[pool.stn].length],
    start: w ? hm2(w[0] - 0.5) : '09:30', seq: nnSeq(pool.ids.map(fo)).map((o) => o.id), st: 'Draft', hist: [`Built from ${pool.id} by ${by}`], t: Date.now(),
  }
  ROUTES.push(r)
  pool.st = 'Routed'
  bump()
  return r
}
export const routeReady = (r) => r.d === day0() && r.seq.every((id) => fo(id)?.st === 'DS')

export function publishRoute(r, by) {
  if (!routeReady(r)) {
    r.st = 'Scheduled'
    r.hist.push(`Scheduled for ${i2d(r.d)} by ${by}`)
    bump()
    return null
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
  return id
}

/* ---------- optimisation ---------- */
export function plScore(r, seq, obj) {
  const m = rMet(r, seq)
  const pen = m.late.length * (obj === 'windows' ? 500 : obj === 'balanced' ? 60 : 40)
  return (obj === 'time' ? m.mins : obj === 'cost' ? m.cost : m.km * (obj === 'windows' ? 1 : 3)) + pen
}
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
  return s
}

// Returns { rows: [{ id, s (new seq), a (before), b (after) }], spread, a, b, note }
export function runOptimisation(R, obj) {
  let seqs = R.map((r) => r.seq.slice())
  let note = ''
  if (obj === 'balanced' && R.length > 1) {
    const segregated = R.some((r) => r.seq.some((id) => cgCls(cgOf(fo(id))) !== 'GEN'))
    if (segregated) note = 'Routes carry segregated cargo, so stops were only re-ordered, not moved between riders'
    else {
      const all = R.flatMap((r) => r.seq).map(fo).sort((a, b) => ang(a) - ang(b))
      const per = Math.ceil(all.length / R.length)
      const split = R.map((_, i) => all.slice(i * per, (i + 1) * per).map((o) => o.id))
      const over = R.some((r, i) => split[i].map(fo).reduce((a, o) => a + o.wt, 0) > VEH[r.veh].cap)
      if (over) note = 'Moving stops would overload a vehicle, so stops were only re-ordered'
      else seqs = split
    }
  }
  const rows = R.map((r, i) => ({ id: r.id, s: optSeq(r, seqs[i], obj), a: rMet(r) }))
  rows.forEach((x, i) => (x.b = rMet(R[i], x.s)))
  const sum = (k, key) => rows.reduce((a, x) => a + (key === 'late' ? x[k].late.length : x[k][key]), 0)
  const tot = (k) => ({ km: +sum(k, 'km').toFixed(1), mins: sum(k, 'mins'), cost: sum(k, 'cost'), late: sum(k, 'late') })
  const spread = (k) => (rows.length ? Math.max(...rows.map((x) => x[k].mins)) - Math.min(...rows.map((x) => x[k].mins)) : 0)
  return { obj, t: Date.now(), rows, a: tot('a'), b: tot('b'), sp: [spread('a'), spread('b')], note }
}

export function applyOptimisation(res, k, by) {
  const label = OBJ.find((o) => o[0] === res.obj)[1].toLowerCase()
  res.rows.forEach((x) => {
    const r = ROUTES.find((y) => y.id === x.id)
    r.seq = x.s
    r.st = 'Optimised'
    r.hist.push(`Optimised for ${label} by ${by}: ${x.a.km} → ${x.b.km} km`)
  })
  PLOG.push({ t: Date.now(), k, o: OBJ.find((o) => o[0] === res.obj)[1], n: res.rows.length, saved: Math.max(0, +(res.a.km - res.b.km).toFixed(1)) })
  bump()
}
