// Last-mile dispatch rules: rider eligibility and match scoring, dispatch approvals and overrides,
// auto-dispatch, reassignment with handover, crew-app task state, run sheets, inbound scan at the
// station and delivery attempts. Mutates the sample network and calls bump().
import { STATIONS } from '@/config/scope.js'
import { NETWORK, RIDERS } from '@/data/network.js'
import { FLEET } from '@/data/fleet.js'
import { fo, isHL } from '@/data/hub.js'
import { devBlocked, devOf } from '@/data/security.js'
import { bump } from '@/data/store.js'
import { dkm, nnSeq, oxy, routeKm } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { inr, plural } from '@/utils/format.js'
import { rAct, rScore } from '@/pages/OrderToDelivery/RoutingEngine/services/rules.js'

export const now = () => Date.now()
const H = 36e5
const MIN = 60e3
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
export const day0 = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime()
export const ymd = (t) => new Date(t).toISOString().slice(0, 10)

/* ---------- stores ---------- */
export const RULE = { maxAtt: 3, autoRto: 1, codCap: 50000, maxDrops: 18 }
export const DSP = { stn: '', sel: [], r: '', rsD: '', rsSel: [], rsN: '', rsHow: 'Meet on route', rsA: false, rsB: false, lmf: '', ms: '', msel: [], mr: '' }
export const DAP = [] // dispatch approval requests
export const DOVR = [] // supervisor overrides
export const REAS = [] // reassignments
export const DTK = {} // run sheet id → crew-app task state
export const DVEH = {} // rider → temporary station van { v, t }
export const DLOG = [] // dispatch log
export const SLOG = [] // inbound scan log [tone, message, station]
export const DSTOP = {} // crew id ('stn-Rn') → time the rider was stopped from dispatch
export const CODHOLD = {} // rider → COD collection on hold
export const SUP_CODE = '4321'
export const APPROVERS = ['super_admin', 'national_ops_head', 'city_ops_manager']
let drsSeq = 900

export const stnName = (k) => `${STATIONS[k].name}, ${STATIONS[k].city}`
export function setSt(o, s, loc, note) {
  o.st = s
  o.ev.push({ t: now(), s, loc, note })
}
export const otpOf = (o) => String(1000 + Math.floor(h01(o.id + 'otp') * 8999))
export const sortCode = (o) => `${STATIONS[o.stn].city} · ${o.stn.split('-')[1]} · B${String((+o.pin.slice(-2) % 12) + 1).padStart(2, '0')}`
export const NDR_R = ['Customer not available', 'Customer asked to reschedule', 'Address incomplete or not found', 'Customer refused', 'COD amount not ready', 'Premises closed', 'Entry restricted at gate', 'Phone unreachable']

/* ---------- run sheets ---------- */
export function createDRS(stn, rider, ids) {
  const os = ids.map(fo).filter((o) => o && o.st === 'DS' && o.stn === stn)
  if (!os.length) return ''
  const d = { id: `DRS${++drsSeq}`, stn, rider, ids: os.map((o) => o.id), t: now(), st: 'Open', ct: 0, cash: 0, cashExp: 0 }
  NETWORK.drs.push(d)
  os.forEach((o) => {
    o.drs = d.id
    o.rider = rider
    setSt(o, 'OFD', stnName(stn), `Out for delivery with ${rider} on ${d.id}${o.slot ? ` · slot ${o.slot}` : ''}`)
  })
  bump()
  return d.id
}
export function allocate1(o, r) {
  const d = NETWORK.drs.find((x) => x.st === 'Open' && x.rider === r && x.stn === o.stn)
  if (d) {
    d.ids.push(o.id)
    o.drs = d.id
    o.rider = r
    setSt(o, 'OFD', stnName(o.stn), `Added to ${d.id} with ${r}`)
    bump()
    return d.id
  }
  return createDRS(o.stn, r, [o.id])
}
export const rLoad = (r, stn) => NETWORK.orders.filter((o) => o.st === 'OFD' && o.rider === r && o.stn === stn).length
export const sugR = (stn) => RIDERS[stn].slice().sort((a, b) => rLoad(a, stn) - rLoad(b, stn))[0]

/* ---------- crew ---------- */
const NPOOL = ['Shalini R', 'Vikram S', 'Meena K', 'Arjun P', 'Fatima B', 'Rohit G', 'Lakshmi N', 'Sameer T', 'Kavya M', 'Nikhil D', 'Pooja V', 'Zubair A', 'Anita J', 'Manoj H', 'Divya C', 'Ashok L', 'Rekha S', 'Tarun B', 'Neha Q', 'Siddharth K']
let CREWC = null
export const crew = () =>
  CREWC ||
  (CREWC = Object.keys(STATIONS).flatMap((k) => {
    const h = h01(k)
    const L = [{ id: `${k}-SUP`, n: NPOOL[Math.floor(h * 20)], r: 'Supervisor', stn: k }]
    for (let i = 0; i < 2 + Math.round(h * 2); i++) L.push({ id: `${k}-S${i + 1}`, n: NPOOL[Math.floor(h01(k + i) * 20)], r: 'Sorter', stn: k })
    RIDERS[k].forEach((r, i) => L.push({ id: `${k}-R${i + 1}`, n: r, r: 'Rider', stn: k }))
    return L
  }))
// Overrides written by Crew Management: attendance per day, shift, licence renewals.
export const ATT = {} // 'yyyy-mm-dd' → { crewId: status }
export const SHF = {} // crewId → shift label
export const LIC = {} // name → licence expiry (yyyy-mm-dd)
export const setAtt = (c, v) => ((ATT[ymd(now())] ??= {})[c.id] = v)
export const attOf = (c) => {
  const s = ATT[ymd(now())]?.[c.id]
  if (s) return s
  const h = h01(c.id + ymd(now()))
  return h < 0.07 ? 'Absent' : h < 0.12 ? 'On leave' : h < 0.25 ? 'Late' : 'Present'
}
export const shiftOf = (c) => SHF[c.id] || (h01(c.id + 's') < 0.6 ? 'Morning 06:00–14:00' : 'Evening 14:00–22:00')
export const RSK = (r) => ({ ob: h01(r + 'ob') > 0.25, qc: h01(r + 'qc') > 0.35, b2b: h01(r + 'b2') > 0.45 })
export const SKN = { ob: 'Open box', qc: 'Doorstep QC', b2b: 'B2B dock' }
export const needSk = (o) => [o.ob && 'ob', o.qc && 'qc', o.ch === 'B2B' && 'b2b'].filter(Boolean)
export const licExp = (n) => (LIC[n] ? new Date(`${LIC[n]}T00:00:00`).getTime() : day0() + Math.round(-20 + h01(n + 'lic') * 900) * 864e5)
export const licOk = (r) => licExp(r) >= day0()
export const vAvail = (r) => {
  const v = FLEET.find((x) => x.who === r)
  return (!v || v.st === 'Active') && licOk(r)
}
const crewOf = (r, k) => crew().find((x) => x.n === r && x.stn === k)
const rIdx = (r, k) => RIDERS[k].indexOf(r)
// Stops last for the day they were set (Crew Management › Working hours & limits).
export const stopped = (r, k) => (DSTOP[`${k}-R${rIdx(r, k) + 1}`] || 0) >= day0()
export function crewSt(r, k) {
  const c = crewOf(r, k)
  const a = c ? attOf(c) : 'Present'
  const ld = rLoad(r, k)
  if (stopped(r, k)) return ['Stopped', 'r']
  if (['Absent', 'On leave'].includes(a)) return [a, 'r']
  if (!vAvail(r)) return ['Vehicle unavailable', 'r']
  if (ld >= RULE.maxDrops) return ['Full', 'y']
  return ld ? ['On run', 'b'] : ['Available', 'g']
}
export const shiftOfR = (r, k) => {
  const c = crewOf(r, k)
  return c ? shiftOf(c) : '—'
}
export function crewLoc(r, k) {
  const d = NETWORK.drs.find((x) => x.st === 'Open' && x.rider === r && x.stn === k)
  if (!d) return 'At station'
  const done = d.ids.map(fo).filter((o) => o && o.drs === d.id && o.st !== 'OFD')
  const last = done.at(-1)
  return last ? `Near ${last.pin} (last stop)` : 'Leaving station'
}
export const supervisors = (k) => crew().filter((c) => c.stn === k && c.r === 'Supervisor')

/* ---------- vehicles ---------- */
const KMCT = { 'Two-wheeler': 1.2, 'Electric cargo loader': 3, 'Cargo three-wheeler': 5, 'Mini-truck': 9 }
export const KMC = (f) => KMCT[f.t] ?? 2.6
export const COSTD = { Rider: 1100, Sorter: 900, Supervisor: 1600 }
export const onRun = (r, k) => NETWORK.drs.some((d) => d.st === 'Open' && d.rider === r && d.stn === k && d.ids.some((id) => fo(id)?.st === 'OFD' && fo(id)?.drs === d.id))
export function rVeh(r, k) {
  const x = DVEH[r]
  if (x && onRun(r, k)) {
    const f = FLEET.find((v) => v.id === x.v)
    if (f) return f
  }
  return FLEET.find((f) => f.who === r)
}
export const stnVans = (k) => FLEET.filter((f) => f.base === k && !f.who)
export const vanUser = (vid, k) => Object.keys(DVEH).find((r) => DVEH[r].v === vid && onRun(r, k))
export const vUsed = (r, k) => +NETWORK.orders.filter((o) => o.st === 'OFD' && o.rider === r && o.stn === k).reduce((a, o) => a + o.wt, 0).toFixed(1)

/* ---------- scoring ---------- */
export { RWK, rAct, profName } from '@/pages/OrderToDelivery/RoutingEngine/services/rules.js'
export const weights = (p) => rAct(p).w
export const profFor = (os) => (os.length && os.every(isHL) ? 'hl' : 'ent')
const peak = () => ([8, 9, 10, 17, 18, 19, 20].includes(new Date().getHours()) ? 1.35 : 1)
export const trafAt = (k) => Math.min(1, (0.15 + h01(k + new Date().getHours()) * 0.5) * peak())
export function hubLoad(k) {
  const floor = NETWORK.orders.filter((o) => o.stn === k && ['INB', 'DS', 'HOLD', 'NDR', 'OFD'].includes(o.st)).length
  const inc = NETWORK.orders.filter((o) => o.stn === k && o.st === 'LH').length
  const cap = Math.round(8 + h01(k + 'hc') * 14)
  return { floor, inc, cap, u: Math.round(((floor + inc) / cap) * 100) }
}
export const urg = (o) => {
  const h = (o.sla - now()) / H
  return (o.slot && h < 6) || h < 4 || o.svx || o.pri ? ['Critical', 'r', 0] : h < 12 || ['Express', 'Same day'].includes(o.opt) ? ['High', 'y', 1] : ['Normal', 'n', 2]
}

// One rider's match for a set of shipments: hard blocks, soft rule breaches, ETA, extra km, cost and score.
export function dCand(os, r, k, w, cur, vid) {
  const c = crewOf(r, k)
  const fv = vid ? FLEET.find((f) => f.id === vid) : rVeh(r, k)
  cur = cur || NETWORK.orders.filter((o) => o.st === 'OFD' && o.rider === r && o.stn === k)
  const used = cur.reduce((a, o) => a + o.wt, 0)
  const add = os.reduce((a, o) => a + o.wt, 0)
  const cap = fv ? fv.cap : 20
  const sk = RSK(r)
  const miss = [...new Set(os.flatMap(needSk))].filter((x) => !sk[x])
  const cod0 = cur.filter((o) => o.pay === 'COD').reduce((a, o) => a + o.cod, 0)
  const cod1 = os.reduce((a, o) => a + (o.cod || 0), 0)
  const hard = []
  const soft = []
  if (!licOk(r)) hard.push('Driving licence expired')
  if (fv && fv.st !== 'Active') hard.push(`Vehicle ${fv.st.toLowerCase()}`)
  if (c && ['Absent', 'On leave'].includes(attOf(c))) hard.push('Not on duty today')
  if (stopped(r, k)) hard.push('Stopped from dispatch')
  if (used + add > cap) hard.push(`Over vehicle capacity: ${(used + add).toFixed(1)} of ${cap} kg`)
  if (miss.length) hard.push(`Missing skill: ${miss.map((x) => SKN[x]).join(', ')}`)
  if (cod1 && CODHOLD[r]) hard.push('COD collection on hold')
  if (devBlocked(r)) hard.push(`Phone not authorised: ${devOf(r).st.toLowerCase()}`)
  if (cod0 + cod1 > RULE.codCap) soft.push(`COD cash above ${inr(RULE.codCap)} cap`)
  if (cur.length + os.length > RULE.maxDrops) soft.push(`Above ${RULE.maxDrops} drops`)
  const seq = nnSeq([...cur, ...os])
  const base = routeKm(nnSeq(cur).map(oxy))
  const km = routeKm(seq.map(oxy))
  const inc = Math.max(0, km - base)
  const pos = cur.length ? oxy(nnSeq(cur)[0]) : [0, 0]
  const near = os.length ? Math.min(...os.map((o) => dkm(pos, oxy(o)))) : 0
  const tf = 1 + trafAt(k + r) * 0.6
  let t = now()
  let p = [0, 0]
  let late = 0
  let lastI = 0
  const eta = {}
  seq.forEach((o, i) => {
    t += (dkm(p, oxy(o)) / 18) * H * tf + 6 * MIN
    p = oxy(o)
    eta[o.id] = t
    if (os.includes(o)) {
      lastI = i
      if (t > o.sla) late++
    }
  })
  const etaMax = os.length ? Math.max(...os.map((o) => eta[o.id])) : now()
  const urgent = os.some((o) => urg(o)[2] === 0)
  const kmc = fv ? KMC(fv) : 2.6
  const cost = Math.round(inc * kmc + ((os.length * 6) / 60) * (COSTD.Rider / 8))
  const f = {
    dist: near / 8, time: (etaMax - now()) / (4 * H), sla: late ? 1 : ((lastI + 1) / Math.max(1, seq.length)) * (urgent ? 1 : 0.35), load: (used + add) / cap,
    cong: hubLoad(k).u / 150, cost: cost / 250, work: (cur.length + os.length) / RULE.maxDrops, traf: trafAt(k + r),
  }
  return { r, k, v: fv ? fv.id : '', hard, soft, eta: etaMax, km: inc, cost, late, f, used, add, cap, fv, score: rScore(w, f), n: cur.length, seq }
}
// Every rider at the station, best first. A rider blocked only by capacity is retried on the smallest free station van that fits.
export function cands(os, k, w, cur) {
  return RIDERS[k]
    .map((r) => {
      const c = dCand(os, r, k, w, cur?.[r])
      if (!c.hard.some((h) => /capacity/.test(h))) return c
      const need = c.used + c.add
      const van = stnVans(k).filter((f) => f.st === 'Active' && f.cap >= need && (!vanUser(f.id, k) || vanUser(f.id, k) === r)).sort((a, b) => a.cap - b.cap)[0]
      return van ? dCand(os, r, k, w, cur?.[r], van.id) : c
    })
    .sort((a, b) => (a.hard.length ? 1 : 0) - (b.hard.length ? 1 : 0) || b.score - a.score)
}

/* ---------- approvals and dispatch ---------- */
export function apprWhy(os) {
  const w = []
  const wt = os.reduce((a, o) => a + o.wt, 0)
  if (os.length >= 8 || wt >= 15) w.push(`Large load: ${plural(os.length, 'stop')}, ${wt.toFixed(1)} kg`)
  const hv = os.filter((o) => o.val >= 50000)
  if (hv.length) w.push(`High-value cargo: ${hv.map((o) => inr(o.val)).join(', ')}`)
  const cr = os.filter((o) => o.svx || (o.ch === 'B2B' && o.opt === 'Appointment' && o.val >= 25000))
  if (cr.length) w.push(`Critical shipment: ${plural(cr.length, 'shipment')}`)
  return w
}
export function dapNew(os, r, src, by, extra = {}) {
  const id = `DA${501 + DAP.length}`
  DAP.unshift({ id, ids: os.map((o) => o.id), r, stn: os[0].stn, why: apprWhy(os), by, src, t: now(), st: 'Pending', ...extra })
  os.forEach((o) => (o.dapp = id))
  bump()
  return id
}
export function dispatchTo(os, r, mode, by, extra = {}) {
  let id = ''
  if (extra.v) {
    const own = FLEET.find((f) => f.who === r)
    if (own && own.id === extra.v) delete DVEH[r]
    else DVEH[r] = { v: extra.v, t: now() }
  }
  os.forEach((o) => (id = allocate1(o, r) || id))
  if (id && !DTK[id]) DTK[id] = { st: 'Offered', t: now() }
  DLOG.unshift({ t: now(), ids: os.map((o) => o.id), r, mode, by, ...extra })
  bump()
  return id
}
export const dwQ = (orders, k) =>
  orders.filter((o) => o.st === 'DS' && o.stn === k && !o.hold).sort((a, b) => (a.dapp ? 1 : 0) - (b.dapp ? 1 : 0) || urg(a)[2] - urg(b)[2] || a.sla - b.sla)
export const OVRR = ['Customer asked for this rider', 'Rider already in the area', 'Recommended rider about to go off shift', 'Balancing workload across riders', 'Supervisor judgement']

export function dapDecide(a, ok, user) {
  if (!APPROVERS.includes(user.role)) return { err: `Only city operations or the network admin can ${ok ? 'approve' : 'reject'}` }
  if (ok && a.by === user.name && user.role !== 'super_admin') return { err: 'Someone other than the requester must approve' }
  const os = a.ids.map(fo).filter(Boolean)
  os.forEach((o) => delete o.dapp)
  Object.assign(a, { ap: user.name, at: now() })
  if (!ok) {
    Object.assign(a, { st: 'Rejected', note: 'Returned to queue' })
    bump()
    return { msg: `${a.id} rejected; shipments back in the queue` }
  }
  const W = os.filter((o) => o.st === 'DS')
  const c = W.length ? dCand(W, a.r, a.stn, weights(profFor(W)), null, a.v || undefined) : null
  if (!W.length || c.hard.length) {
    Object.assign(a, { st: 'Rejected', note: !W.length ? 'Shipments no longer waiting' : `Blocked: ${c.hard[0]}` })
    bump()
    return { err: a.note }
  }
  const drs = dispatchTo(W, a.r, 'Approved', user.name, { dap: a.id, v: a.v })
  Object.assign(a, { st: 'Approved', note: `Dispatched on ${drs}` })
  bump()
  return { msg: `${a.id} approved · dispatched on ${drs}` }
}

/* ---------- auto-dispatch ---------- */
export function autoPlan(stations, orders) {
  const out = []
  stations.forEach((k) => {
    const L = orders.filter((o) => o.st === 'DS' && o.stn === k && !o.hold && !o.dapp).sort((a, b) => (b.slot ? 1 : 0) - (a.slot ? 1 : 0) || a.pin.localeCompare(b.pin))
    if (!L.length) return
    const P = RIDERS[k]
      .filter((r) => !stopped(r, k))
      .map((r) => ({ stn: k, r, cur: rLoad(r, k), ids: [], cod: NETWORK.orders.filter((o) => o.st === 'OFD' && o.rider === r && o.pay === 'COD').reduce((a, o) => a + o.cod, 0) }))
    L.forEach((o) => {
      const c = P.filter((p) => p.cur + p.ids.length < RULE.maxDrops && p.cod + (o.cod || 0) <= RULE.codCap && !(o.cod && CODHOLD[p.r])).sort(
        (a, b) => (b.ids.some((id) => fo(id).pin === o.pin) ? 1 : 0) - (a.ids.some((id) => fo(id).pin === o.pin) ? 1 : 0) || a.cur + a.ids.length - (b.cur + b.ids.length),
      )[0]
      if (c) {
        c.ids.push(o.id)
        c.cod += o.cod || 0
      }
    })
    P.filter((p) => p.ids.length).forEach((p) => out.push(p))
  })
  return out
}
export function dpRun(plan, by) {
  let n = 0
  let a = 0
  plan.forEach((p) => {
    const os = p.ids.map(fo)
    const need = os.filter((o) => apprWhy([o]).length)
    const go = os.filter((o) => !need.includes(o))
    need.forEach((o) => {
      dapNew([o], p.r, 'Auto-dispatch', by)
      a++
    })
    if (go.length) {
      dispatchTo(go, p.r, 'Auto-dispatch', by)
      n += go.length
    }
  })
  return { n, a }
}

/* ---------- reassignment and crew-app tasks ---------- */
export function reassign(d, ids, to, how, by, vid) {
  const os = ids.map(fo).filter((o) => o && o.st === 'OFD' && o.drs === d.id)
  let nd = NETWORK.drs.find((x) => x.st === 'Open' && x.rider === to && x.stn === d.stn)
  if (!nd) {
    nd = { id: `DRS${++drsSeq}`, stn: d.stn, rider: to, ids: [], t: now(), st: 'Open', ct: 0, cash: 0, cashExp: 0 }
    NETWORK.drs.push(nd)
    DTK[nd.id] = { st: 'Accepted', t: now(), at: now() }
  }
  os.forEach((o) => {
    nd.ids.push(o.id)
    o.drs = nd.id
    o.rider = to
    o.ev.push({ t: now(), s: 'OFD', loc: stnName(d.stn), note: `Reassigned from ${d.rider} to ${to} on ${nd.id} · handover ${how.toLowerCase()} confirmed by both` })
  })
  const own = FLEET.find((f) => f.who === to)
  if (vid && own?.id !== vid) DVEH[to] = { v: vid, t: now() }
  REAS.unshift({ t: now(), ids: os.map((o) => o.id), from: d.rider, to, how, by })
  bump()
  return os.length
}
export const TK_REJ = ['Vehicle issue', 'Too far from area', 'Shift ending']
export function tkSt(d) {
  const x = DTK[d.id]
  if (x) {
    if (x.st === 'Offered' && now() - x.t > 10 * MIN) return ['Timed out', x]
    return [x.st, x]
  }
  const h = h01(d.id + 'tk')
  return [h < 0.14 ? 'Rejected' : h < 0.26 ? 'Timed out' : h < 0.42 ? 'Acknowledged' : 'Accepted', null]
}
export const TKB = { Accepted: 'g', Acknowledged: 'b', Rejected: 'r', 'Timed out': 'r', Offered: 'y' }
export function dmRe(d) {
  DTK[d.id] = { st: 'Acknowledged', t: now(), at: now() + 2 * MIN }
  bump()
}
export function dmNudge(d) {
  DTK[d.id] = { ...(DTK[d.id] || { t: d.t }), st: 'Accepted', at: now() }
  bump()
}

/* ---------- station: inbound scan, run sheets, close ---------- */
export function inbound(code, stn) {
  const o = fo(code.trim())
  if (!o) return ['er', `${code}: unknown AWB`]
  if (o.stn !== stn) return ['er', `${o.awb}: misroute, belongs to ${STATIONS[o.stn].name}`]
  if (o.st !== 'INB') return ['er', `${o.awb}: already ${o.st}`]
  if (o.opt === 'Pickup point') {
    setSt(o, 'HOLD', stnName(stn), 'Inbound scanned · held at counter for customer pickup (5 days)')
    bump()
    return ['ok', `${o.awb}: received → counter pickup shelf`]
  }
  setSt(o, 'DS', stnName(stn), 'Inbound scanned at delivery station')
  bump()
  return ['ok', `${o.awb}: received → bay ${sortCode(o).split('· ')[2]}`]
}
export const drsCash = (d) => d.ids.map(fo).filter((o) => o?.pod && o.pod.drs === d.id && o.pod.pm === 'Cash').reduce((a, o) => a + o.cod, 0)
export const drsPending = (d) => d.ids.map(fo).filter((o) => o && o.st === 'OFD' && o.drs === d.id)
export function closeDRS(d, cash) {
  drsPending(d).forEach((o) => failAttempt(o, 'Not attempted · returned to station'))
  const os = d.ids.map(fo).filter(Boolean)
  d.cashExp = drsCash(d)
  d.upi = os.filter((o) => o.pod?.drs === d.id && o.pay === 'COD' && o.pod.pm !== 'Cash').reduce((a, o) => a + o.cod, 0)
  d.cash = cash ?? d.cashExp
  d.st = 'Closed'
  d.ct = now()
  bump()
}

/* ---------- delivery attempts ---------- */
export function deliver(o, p = {}) {
  const counter = o.st === 'HOLD'
  o.pod = { t: now(), rcv: p.rcv || o.cust, rel: p.rel || 'Self', pm: o.pay === 'COD' ? p.pm || 'Cash' : o.pay, amt: o.cod, ob: o.ob ? 'Open-box verified by customer' : '', qc: o.qc ? 'Serial matched, condition OK' : '', drs: o.drs, rider: o.rider }
  setSt(o, 'DEL', stnName(o.stn), `${counter ? 'Collected at counter' : 'Delivered'} · received by ${o.pod.rcv} (${o.pod.rel}) · OTP verified${o.pay === 'COD' ? ` · ${inr(o.cod)} by ${o.pod.pm}` : ''}`)
  // Exchange or replacement: the old item is collected in the same visit.
  const rv = o.link && NETWORK.returns.find((x) => x.id === o.link)
  if (rv) {
    rv.st = 'Picked up'
    ;(rv.ev ??= []).push({ t: now(), note: 'Old item collected at doorstep with new item handover · QC passed' })
  }
  bump()
}
export function failAttempt(o, reason) {
  o.att = (o.att || 0) + 1
  o.ndr = { r: reason, t: now() }
  setSt(o, 'NDR', stnName(o.stn), `Attempt ${o.att} failed: ${reason}`)
  if (o.att >= RULE.maxAtt && RULE.autoRto) setSt(o, 'RTO', stnName(o.stn), `Auto return-to-origin after ${RULE.maxAtt} failed attempts`)
  bump()
}
export function rto(o, why) {
  setSt(o, 'RTO', stnName(o.stn), why)
  bump()
}

/* ---------- reverse pickups at the station ---------- */
const revEv = (r, note) => (r.ev ??= []).push({ t: now(), note })
export function revNext(r, qcNote = '') {
  if (r.st === 'Pickup scheduled') {
    r.rider = RIDERS[r.stn][Math.floor(h01(r.id) * RIDERS[r.stn].length)]
    r.st = 'Out for pickup'
    revEv(r, `Assigned to ${r.rider}`)
  } else if (r.st === 'Out for pickup') {
    r.st = 'Picked up'
    r.qcNote = qcNote
    revEv(r, 'Picked up · doorstep QC passed')
  } else if (r.st === 'Picked up') {
    r.st = 'In transit to FC'
    revEv(r, `Bagged on reverse manifest to ${r.fc}`)
  }
  bump()
}
export function revFail(r) {
  r.st = 'QC failed'
  revEv(r, 'Doorstep QC failed · pickup cancelled, customer notified via OMS')
  bump()
}

/* ---------- demo seed (runs once) ---------- */
// More shipments waiting at stations so dispatch has a real queue, plus two that need approval.
function seed() {
  if (NETWORK.dspSeed) return
  NETWORK.dspSeed = 1
  // Sample run sheets list their shipments; link each shipment back to its run sheet.
  NETWORK.drs.forEach((d) => d.ids.forEach((id) => {
    const o = fo(id)
    if (o && !o.drs && o.st === 'OFD') o.drs = d.id
  }))
  let n = 0
  const clone = (o, stn, patch = {}) => {
    n++
    const c = {
      ...o, id: `${o.src}-${249300 + n}`, ref: `${o.ref.slice(0, 3)}${880000 + n}`, awb: `DZ5097${String(100 + n)}${n % 7}`, stn, city: STATIONS[stn].city, pin: STATIONS[stn].pins[n % 2], st: 'DS', items: o.items.map((i) => ({ ...i })),
      notes: [], rider: '', drs: undefined, trip: '', pod: undefined, ndr: undefined, cls: undefined, hold: undefined, plan: undefined, att: 0, created: now() - 20 * H, sla: now() + (4 + (n % 9) * 4) * H, ...patch,
    }
    // Full forward history, so the workflow (Administration › Workflow configuration) sees every step.
    const ds = now() - (1 + (n % 5)) * H
    const fc = o.ev.find((e) => e.s === 'RTD')?.loc ?? 'Fulfilment centre'
    c.ev = [
      { t: now() - 20 * H, s: 'NEW', loc: 'Delivez OMS', note: 'Order received' },
      { t: now() - 18 * H, s: 'RTD', loc: fc, note: `AWB ${c.awb} generated` },
      { t: now() - 16 * H, s: 'MAN', loc: fc, note: 'Manifested' },
      { t: now() - 15 * H, s: 'LH', loc: fc, note: 'Line-haul departed' },
      { t: ds - 3 * H, s: 'INB', loc: stnName(stn), note: 'Arrived at hub' },
      { t: ds, s: 'DS', loc: stnName(stn), note: 'Inbound scanned at delivery station' },
    ]
    NETWORK.orders.push(c)
    return c
  }
  const base = NETWORK.orders.filter((o) => o.awb && o.ch !== 'B2B' && o.val < 50000)
  Object.keys(STATIONS).forEach((k, i) => {
    const want = i < 2 ? 9 : i < 4 ? 5 : 3
    const have = NETWORK.orders.filter((o) => o.st === 'DS' && o.stn === k).length
    for (let j = have; j < want; j++) {
      const b = base[(i * 7 + j) % base.length]
      clone(b, k, j % 4 === 3 ? { opt: 'Express' } : j % 5 === 1 ? { opt: 'Scheduled slot', slot: '16:00–19:00' } : {})
    }
  })
  const b2b = NETWORK.orders.find((o) => o.ch === 'B2B')
  if (b2b) clone(b2b, 'BLR-KRM', { val: 64500, opt: 'Appointment', slot: '14:00 dock slot', pay: 'Credit', cod: 0 })
  const lap = NETWORK.orders.find((o) => o.items[0].sku === 'EL-LP-14') ?? base[0]
  clone(lap, 'BLR-WFD', { val: 58999, opt: 'Same day', qc: true, ch: 'E-commerce', items: [{ sku: 'EL-LP-14', n: 'Laptop 14-inch', q: 1, p: 58999, sr: 'SN58391027' }], item: 'Laptop 14-inch', wt: 1.9, pcs: 1, pay: 'Prepaid', cod: 0, dims: '40×30×8' })
}
seed()
