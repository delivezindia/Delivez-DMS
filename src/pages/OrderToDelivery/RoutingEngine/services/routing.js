// Routing engine: run sheet stop order, dynamic re-planning, hub routing with alternates, route
// templates, route deviation and side-by-side simulation of rule versions.
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, LANES, NETWORK, RIDERS, VCOST, hubDist } from '@/data/network.js'
import { FLEET } from '@/data/fleet.js'
import { fo } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { dkm, nnSeq, oxy, routeKm } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { COSTD, KMC, REAS, RULE, cands, dCand, hubLoad, profFor, setSt, stnName, trafAt, urg, vAvail } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { relayHub, waitBags } from '@/pages/OrderToDelivery/TransportManagement/services/transport.js'
import { plural } from '@/utils/format.js'
import { rAct, rScore } from './rules.js'

export const now = () => Date.now()
const H = 36e5
const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
const day0 = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime()

export const h01x = h01
export const RE_UI = { rsp: 'hl', rsB: '', rtd: '', rdv: '' }

/* ---------- run sheets ---------- */
export const runsIn = (stations) => NETWORK.drs.filter((d) => d.ids.length && stations.includes(d.stn))
export const pendOf = (d) => d.ids.map(fo).filter((o) => o && o.st === 'OFD' && o.drs === d.id)
export const kmOf = (os) => routeKm(os.map(oxy))
export function planRun(d) {
  const os = d.ids.map(fo).filter(Boolean)
  const opt = nnSeq(os)
  let t = d.t
  let p = [0, 0]
  const rows = opt.map((o) => {
    const leg = dkm(p, oxy(o))
    t += (leg / 18) * H + 6 * 6e4
    p = oxy(o)
    return { o, leg, eta: t }
  })
  return { os, opt, rows, kc: kmOf(os), ko: kmOf(opt) }
}
export function rtApply(d) {
  d.ids = nnSeq(d.ids.map(fo).filter(Boolean)).map((o) => o.id)
  bump()
}

/* ---------- dynamic routing ---------- */
export const RDYN = [] // { t, d, k: 'Traffic' | 'Failed stop' | 'Capacity change', c, by }
export function dynTriggers(drs) {
  const D = drs.filter((d) => d.st === 'Open')
  const traf = D.map((d) => {
    const p = pendOf(d)
    const t = trafAt(d.stn + d.rider)
    return { d, p, t, delay: Math.round((routeKm(nnSeq(p).map(oxy)) / 18) * 60 * t * 0.6) }
  }).filter((x) => x.t > 0.45 && x.p.length).sort((a, b) => b.delay - a.delay)
  const capc = D.map((d) => {
    const p = pendOf(d)
    const f = FLEET.find((x) => x.who === d.rider)
    const u = p.reduce((a, o) => a + o.wt, 0)
    const why = !vAvail(d.rider) ? 'Vehicle or licence no longer valid' : f && u > f.cap ? `Load ${u.toFixed(1)} kg over ${f.cap} kg capacity` : p.length > RULE.maxDrops ? `${p.length} stops, above ${RULE.maxDrops}` : ''
    return { d, p, why }
  }).filter((x) => x.why && x.p.length)
  const fail = D.map((d) => {
    const os = d.ids.map(fo).filter(Boolean)
    return { d, f: os.filter((o) => o.drs === d.id && o.st === 'NDR').length, p: pendOf(d) }
  }).filter((x) => x.f && x.p.length)
  return { traf, capc, fail }
}
export function rtDyn(d, k, by) {
  const p = pendOf(d)
  const u = p.filter((o) => urg(o)[2] === 0)
  const rest = nnSeq(p.filter((o) => !u.includes(o)))
  const done = d.ids.filter((id) => !p.some((o) => o.id === id))
  d.ids = [...done, ...u.map((o) => o.id), ...rest.map((o) => o.id)]
  RDYN.unshift({ t: now(), d: d.id, k, c: `${plural(p.length, 'stop')} re-sequenced${u.length ? `, ${u.length} urgent first` : ''}`, by })
  bump()
}
// Next run sheet id after the highest one in the network (artifact S.seq.drs).
const nextDrs = () => `DRS${NETWORK.drs.reduce((m, d) => Math.max(m, +String(d.id).replace(/\D/g, '') || 0), 0) + 1}`
export function rtMove(d, by) {
  const p = pendOf(d)
  let n = 0
  const moved = {}
  p.forEach((o) => {
    const C = RIDERS[d.stn].filter((r) => r !== d.rider).map((r) => dCand([o], r, d.stn, rAct(profFor([o])).w)).filter((c) => !c.hard.length).sort((a, b) => b.score - a.score)
    if (!C.length) return
    const r = C[0].r
    let nd = NETWORK.drs.find((x) => x.st === 'Open' && x.rider === r && x.stn === d.stn)
    if (!nd) {
      nd = { id: nextDrs(), stn: d.stn, rider: r, ids: [], t: now(), st: 'Open', ct: 0, cash: 0, cashExp: 0 }
      NETWORK.drs.push(nd)
    }
    d.ids = d.ids.filter((i) => i !== o.id)
    nd.ids.push(o.id)
    o.drs = nd.id
    o.rider = r
    setSt(o, 'OFD', stnName(d.stn), `Moved from ${d.rider} to ${r} on ${nd.id}: capacity change`)
    moved[r] = (moved[r] || 0) + 1
    n++
  })
  RDYN.unshift({ t: now(), d: d.id, k: 'Capacity change', c: n ? Object.entries(moved).map(([r, c]) => `${c} to ${r}`).join(', ') : 'No rider could take the stops', by })
  if (n) REAS.unshift({ t: now(), ids: [], from: d.rider, to: Object.keys(moved).join(', '), how: 'Dynamic routing', by })
  bump()
  return n
}

/* ---------- hub routing ---------- */
const dist = (a, b) => hubDist(a, b)
const lh = (a, b) => +(2 + dist(a, b) * 0.045).toFixed(1)
const hubOf = (k) => (STATIONS[k] ? STATIONS[k].city : FCS[k] ? FCS[k].city : k)
export const hubNm = (k) => HUBS[k]?.name.replace(' Gateway', '') ?? k
export function route(a, b, avoid = '') {
  const Hs = Object.keys(HUBS)
  const D = {}
  const P = {}
  const Q = new Set(Hs)
  Hs.forEach((h) => (D[h] = 1e9))
  D[a] = 0
  while (Q.size) {
    const u = [...Q].sort((x, y) => D[x] - D[y])[0]
    Q.delete(u)
    if (u === b) break
    LANES.forEach(([x, y]) => {
      if (avoid === `${x}-${y}` || avoid === `${y}-${x}`) return
      const v = x === u ? y : y === u ? x : null
      if (!v || !Q.has(v)) return
      const w = lh(u, v) + 2
      if (D[u] + w < D[v]) {
        D[v] = D[u] + w
        P[v] = u
      }
    })
  }
  const p = [b]
  while (p[0] !== a && P[p[0]]) p.unshift(P[p[0]])
  return p[0] === a ? { p, h: Math.round(D[b]) } : { p: [a, b], h: Math.round(lh(a, b)) }
}
export const hubCong = (h) => Math.round(40 + h01(h + 'hcg' + new Date().getHours()) * 80)
export const connH = (h, a) => +(1 + h01(h + a + 'cn') * 4).toFixed(1)
function hubOpts(a, b) {
  const P = [route(a, b)]
  const f = P[0].p
  if (f.length > 1) {
    const alt = route(a, b, `${f[0]}-${f[1]}`)
    if (alt.p.join() !== f.join()) P.push(alt)
  }
  const rv = relayHub({ from: a, to: b })
  if (rv && !P.some((x) => x.p.includes(rv)) && LANES.some((l) => l.includes(a) && l.includes(rv)) && LANES.some((l) => l.includes(rv) && l.includes(b)))
    P.push({ p: [a, rv, b], h: Math.round(lh(a, rv) + lh(rv, b) + 2) })
  return P.map((x) => {
    const mid = x.p.slice(1, -1)
    const con = mid.reduce((s, h) => s + connH(h, a), 0)
    const km = x.p.slice(1).reduce((s, h, i) => s + dist(x.p[i], h) * 7, 0)
    const cg = mid.length ? Math.max(...mid.map(hubCong)) : hubCong(b) * 0.6
    return { ...x, mid, con, km: Math.round(km), tot: +(x.h + con).toFixed(1), cg, cost: Math.round(km * (VCOST['32 ft MXL'] || 50)) }
  })
}
export function hubPick(a, b, w, bags) {
  const L = hubOpts(a, b)
  const mk = Math.max(...L.map((x) => x.km))
  const mt = Math.max(...L.map((x) => x.tot))
  const mc = Math.max(...L.map((x) => x.cost))
  return L.map((x) => ({ ...x, score: rScore(w, { dist: x.km / mk, time: x.tot / mt, sla: (x.tot / 48) * (bags ? 1 : 0.5), load: 0.5, cong: x.cg / 150, cost: x.cost / mc, work: x.tot > 10 ? 0.8 : 0.3, traf: 0.3 }) })).sort((p, q) => q.score - p.score)
}
// Bags waiting for a trip that hold a shipment in scope (artifact waitBags over MF()).
export const scopedWaitBags = (orders) => {
  const ids = new Set(orders.map((o) => o.id))
  return waitBags().filter((m) => m.ids.some((id) => ids.has(id)))
}
export function hubPairs(wb = waitBags()) {
  const s = new Set()
  wb.forEach((m) => {
    const a = FCS[m.fc]?.city
    const b = hubOf(m.to)
    if (a && b && a !== b && HUBS[a] && HUBS[b]) s.add(`${a}>${b}`)
  })
  ;[['BLR', 'DEL'], ['BLR', 'CCU'], ['MAA', 'NAG'], ['BOM', 'MAA'], ['HYD', 'CCU'], ['DEL', 'MAA']].forEach(([a, b]) => s.add(`${a}>${b}`))
  return [...s].map((x) => x.split('>'))
}
export const pairProfile = (a, b) => (dist(a, b) * 7 > 700 ? 'ic' : 'hub')
export const bagsOnLane = (a, b, wb = waitBags()) => wb.filter((m) => FCS[m.fc]?.city === a && hubOf(m.to) === b).length

/* ---------- route templates ---------- */
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const VCLS = ['Two-wheeler', 'Electric cargo loader', 'Cargo three-wheeler', 'Mini-truck', '8–14 ft truck', '17–32 ft truck', 'Refrigerated vehicle', 'Specialized vehicle']
export const RTPL = [
  { id: 'RT01', n: 'Koramangala morning run', ty: 'Daily', ev: 1, days: [1, 1, 1, 1, 1, 1, 1], org: 'BLR-KRM', stops: '560034, 560095', v: 'Two-wheeler', prof: 'hl', on: 1 },
  { id: 'RT02', n: 'Whitefield enterprise drops', ty: 'Weekly', ev: 1, days: [1, 0, 1, 0, 1, 0, 0], org: 'BLR-WFD', stops: '560066, 560048, 560037', v: 'Electric cargo loader', prof: 'ent', on: 1 },
  { id: 'RT03', n: 'Bengaluru → Chennai shuttle', ty: 'Weekly', ev: 1, days: [1, 0, 1, 0, 1, 0, 0], org: 'BLR', stops: 'MAA', v: '17–32 ft truck', prof: 'hub', on: 1 },
  { id: 'RT04', n: 'Kaveri Retail replenishment', ty: 'Recurring', ev: 2, days: [1, 1, 1, 1, 1, 1, 1], org: 'BLR-KRM', stops: 'Kaveri Retail stores: Indiranagar, HSR, Jayanagar', v: 'Mini-truck', prof: 'ent', on: 1 },
  { id: 'RT05', n: 'Delhi → Kolkata line-haul', ty: 'Recurring', ev: 3, days: [1, 1, 1, 1, 1, 1, 1], org: 'DEL', stops: 'NAG (relay), CCU', v: '17–32 ft truck', prof: 'ic', on: 0 },
]
export function tplNext(t) {
  for (let i = 0; i < 14; i++) {
    const d = day0() + i * 864e5
    const wd = (new Date(d).getDay() + 6) % 7
    if (t.ty === 'Recurring' ? i % t.ev === 0 : t.days[wd]) return i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : `${DAYS[wd]} ${new Date(d).getDate()}`
  }
  return '—'
}
export function tplNew(f) {
  if (!f.n.trim() || !f.stops.trim()) return { err: 'Name and stops are required' }
  RTPL.push({ id: `RT${String(RTPL.length + 1).padStart(2, '0')}`, n: f.n.trim(), ty: f.ty, ev: Math.max(1, +f.ev || 1), days: f.ty === 'Weekly' ? [1, 0, 1, 0, 1, 0, 0] : [1, 1, 1, 1, 1, 1, 1], org: f.org, stops: f.stops.trim(), v: f.v, prof: f.prof, on: 1 })
  bump()
  return {}
}
export const orgName = (k) => STATIONS[k]?.name ?? HUBS[k]?.name ?? k

/* ---------- route deviation ---------- */
export const RDEVR = ['Traffic diversion', 'Road closure', 'Customer asked for a change', 'Unplanned stop', 'Fuel or charging stop', 'No reason given']
export const RDEV = {} // drsId → { w, ok, by }
export function devOfRun(d) {
  const p = nnSeq(d.ids.map(fo).filter(Boolean))
  const pl = routeKm(p.map(oxy))
  const dv = h01(d.id + 'dv') * 0.38 - 0.04
  return { d, p, pl, ac: pl * (1 + dv), dv }
}
export function rdvW(id, w) {
  RDEV[id] = { ...RDEV[id], w, ok: 0 }
  bump()
}
export function rdvAck(id, by) {
  RDEV[id] = { ...RDEV[id], ok: now(), by }
  bump()
}

/* ---------- simulation ---------- */
export function simDisp(w, stations) {
  const os = NETWORK.orders.filter((o) => ['DS', 'OFD'].includes(o.st) && o.created >= day0() - 3 * 864e5 && stations.includes(o.stn))
  const M = { n: 0, un: 0, km: 0, cost: 0, late: 0, maxLoad: 0, score: 0, rej: 0 }
  stations.forEach((k) => {
    const L = os.filter((o) => o.stn === k).sort((a, b) => urg(a)[2] - urg(b)[2] || a.sla - b.sla)
    const st = {}
    RIDERS[k].forEach((r) => (st[r] = []))
    L.forEach((o) => {
      const C = RIDERS[k].map((r) => dCand([o], r, k, w, st[r]))
      let ok = C.filter((c) => !c.hard.length)
      if (!ok.length) ok = cands([o], k, w, st).filter((c) => !c.hard.length)
      M.rej += C.length - ok.length
      const best = ok.sort((a, b) => b.score - a.score)[0]
      if (!best) return M.un++
      st[best.r].push(o)
      M.n++
      M.score += best.score
    })
    Object.entries(st).forEach(([r, a]) => {
      if (!a.length) return
      const seq = nnSeq(a)
      const km = routeKm(seq.map(oxy))
      const f = FLEET.find((x) => x.who === r)
      M.km += km
      M.cost += km * (f ? KMC(f) : 2.6) + ((a.length * 6) / 60) * (COSTD.Rider / 8)
      M.maxLoad = Math.max(M.maxLoad, a.length)
      let t = now()
      let p = [0, 0]
      seq.forEach((o) => {
        t += (dkm(p, oxy(o)) / 18) * H * (1 + trafAt(k + r) * 0.6) + 6 * 6e4
        p = oxy(o)
        if (t > o.sla) M.late++
      })
    })
  })
  M.score = M.n ? Math.round(M.score / M.n) : 0
  return M
}
export function simHub(w, wb) {
  const M = { n: 0, km: 0, cost: 0, h: 0, hops: 0, cong: 0, score: 0 }
  hubPairs(wb).forEach(([a, b]) => {
    const x = hubPick(a, b, w, 1)[0]
    M.n++
    M.km += x.km
    M.cost += x.cost
    M.h += x.tot
    M.hops += x.p.length - 1
    M.cong += x.mid.some((h) => hubCong(h) > 100) ? 1 : 0
    M.score += x.score
  })
  M.h = M.n ? +(M.h / M.n).toFixed(1) : 0
  M.score = M.n ? Math.round(M.score / M.n) : 0
  return M
}
export const SIM_ROWS = {
  disp: [['Shipments placed', 'n', 1], ['Could not be placed', 'un', -1], ['Total distance (km)', 'km', -1], ['Operating cost (₹)', 'cost', -1], ['Estimated late deliveries', 'late', -1], ['Busiest rider (stops)', 'maxLoad', -1], ['Average match score', 'score', 1], ['Options removed by hard constraints', 'rej', 0]],
  hub: [['Lanes routed', 'n', 0], ['Total distance (km)', 'km', -1], ['Average transit (h)', 'h', -1], ['Trip cost (₹)', 'cost', -1], ['Total hops', 'hops', -1], ['Paths through overloaded hubs', 'cong', -1], ['Average path score', 'score', 1]],
}
export { hubLoad }
