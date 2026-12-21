// COD and finance: COD from the doorstep to the bank and Vault, unit economics and profitability,
// billing events and invoices, merchant settlements, credit, claims, revenue leakage and cost allocation.
// Reads the shared network (orders, run sheets, trips) plus Delivez Go charges, returns and specialised jobs.
import { NETWORK, SKUS, VCAP, VCOST, rate } from '@/data/network.js'
import { fo, gm, gt, tripOrders } from '@/data/hub.js'
import { MER, merOf } from '@/data/pickups.js'
import { FLEET } from '@/data/fleet.js'
import { HOOKS, bump } from '@/data/store.js'
import { offLock } from '@/data/security.js'
import { plural } from '@/utils/format.js'
import { COSTD, crew } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { TEXP, expEst, tripKm } from '@/pages/OrderToDelivery/TransportManagement/services/transport.js'
import { GOB } from '@/pages/BusinessServices/DelivezGo/services/go.js'
import { B2BC } from '@/pages/BusinessServices/DelivezLocal/services/local.js'
import { SJ } from '@/pages/BusinessServices/SpecializedServices/services/specialized.js'

export { rate, MER, B2BC }
export const now = () => Date.now()
const DAY = 864e5
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
const day0 = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime()

/* ---------- scope helpers ---------- */
// Run sheets come from useFin().drs: a run sheet counts when any of its shipments is in scope.
export const finO = (orders) => orders.filter((o) => ['DEL', 'RTO'].includes(o.st))
export const acctOf = (o) => (o.ch === 'B2B' ? o.cust : merOf(o))
export const drsOf = (o) => o.pod?.drs ?? o.drs ?? NETWORK.drs.find((d) => d.ids.includes(o.id))?.id
export const codPaid = (o) => o.pod?.amt ?? o.cod

/* ---------- cost and revenue per shipment ---------- */
export const TECH = 3
export const OVH = 4
const RIDER_DROPS = 40
const HUBD = { rent: 3500, util: 600 }
const tripOf = (o) => (o.trip ? gt(o.trip) : null)
export function costOf(o) {
  const h = h01(`${o.id}c`)
  const att = 1 + (o.att || 0)
  const crewC = (COSTD.Rider / RIDER_DROPS) * (0.85 + h * 0.3) * att
  const veh = 2.6 * (2.8 + h01(`${o.id}km`) * 2) * att
  const hub = ((COSTD.Sorter * 2 + COSTD.Supervisor + HUBD.rent + HUBD.util) / 420) * (0.9 + h * 0.2)
  const t = tripOf(o)
  let lh = t ? (tripKm(t) * (VCOST[t.vt] || 40) * o.wt) / ((VCAP[t.vt] || 5000) * 0.75) : o.hl ? 0 : o.wt * 1.8 + 2
  lh = Math.min(lh, o.wt * 40 + 60)
  return { crew: crewC, veh, hub, lh, tech: TECH, ovh: OVH, tot: crewC + veh + hub + lh + TECH + OVH }
}
export const revOf = (o) => (o.st === 'RTO' ? rate(o) * 0.8 : rate(o) + (o.att ? o.att * 25 : 0) + (o.ob ? 20 : 0) + (o.qc ? 30 : 0))
export const SIMK = [['crew', 'Crew allocation'], ['veh', 'Vehicle operating cost'], ['hub', 'Hub handling'], ['lh', 'Line-haul allocation'], ['tech', 'Technology'], ['ovh', 'Other overhead']]
export const SIM = { crew: 22, veh: 8, hub: 7, lh: 5, tech: 3, ovh: 4, rev: 65 }
export const SIM_DEF = { ...SIM }
export function simActuals(orders) {
  const L = finO(orders)
  const n = Math.max(1, L.length)
  const C = L.map(costOf)
  SIMK.forEach(([k]) => (SIM[k] = Math.round(C.reduce((a, c) => a + c[k], 0) / n)))
  SIM.rev = Math.round(L.reduce((a, o) => a + revOf(o), 0) / n)
  bump()
  return `Loaded averages from ${L.length} shipments`
}
export function simReset() {
  Object.assign(SIM, SIM_DEF)
  bump()
}

/* ---------- trips ---------- */
// Trips carrying at least one in-scope shipment (artifact TR()).
export const tripsIn = (orders) => {
  const ids = new Set(orders.map((o) => o.id))
  return NETWORK.trips.filter((t) => t.mfs?.some((id) => gm(id)?.ids.some((i) => ids.has(i))))
}
export function tripPL(t) {
  const os = tripOrders(t)
  const rev = os.reduce((a, o) => a + rate(o), 0) * (t.kind === 'Line-haul' ? 0.35 : 0.15)
  // Submitted trip actuals replace the estimate.
  const x = TEXP[t.id]
  const exp = x ? ['fuel', 'toll', 'park', 'allow', 'frt'].reduce((a, k) => a + (x[k] || 0), 0) : expEst(t).tot
  const fix = (VCOST[t.vt] || 30) * tripKm(t) * 0.3
  return { os, rev, cost: exp + fix }
}

/* ---------- stations ---------- */
export function hubPL(k, orders) {
  const os = orders.filter((o) => o.stn === k)
  const rev = os.reduce((a, o) => a + revOf(o), 0) * 0.45
  const crewC = crew().filter((c) => c.stn === k).reduce((a, c) => a + COSTD[c.r] * 7, 0)
  const rent = HUBD.rent * 7
  const util = HUBD.util * 7
  const veh = FLEET.filter((f) => f.base === k && f.t !== 'EV scooter' && f.t !== 'Motorbike').length * 900 * 7
  const exp = crewC + rent + util + veh
  return { n: os.length, rev, crew: crewC, rent, util, veh, exp }
}
export const SJ_DONE = () => SJ.filter((j) => j.st === 'Done')

/* ---------- COD figures ---------- */
export const DEP = []
export const HCASH = {}
export const VAULT = {}
// Sample variance: the first two closed run sheets with over ₹2,000 were handed in short.
// Seeded once, the first time the COD figures are read (control centre, notifications, reports).
let varSeed = false
export function seedVariance() {
  if (varSeed) return
  varSeed = true
  NETWORK.drs.filter((d) => d.st === 'Closed' && (d.cash || 0) > 2000).slice(0, 2).forEach((d, i) => (d.cash -= [350, 1200][i]))
  // Read during render: refresh header and sidebar counts after this render, not inside it.
  queueMicrotask(bump)
}
export const depPending = (drs) => drs.filter((d) => d.st === 'Closed' && d.cash > 0 && !DEP.some((x) => x.drs.includes(d.id)))
const podIn = (d) => d.ids.map(fo).filter((o) => o?.pod && o.pod.drs === d.id && o.pay === 'COD')
export function codFig(stations, drs) {
  seedVariance()
  const D = drs
  const os = D.flatMap(podIn)
  const col = os.reduce((a, o) => a + o.cod, 0)
  const cashO = os.filter((o) => o.pod.pm === 'Cash')
  const crewC = D.filter((d) => d.st === 'Open').reduce((a, d) => a + cashO.filter((o) => o.pod.drs === d.id).reduce((x, o) => x + o.cod, 0), 0)
  const hub = depPending(drs).reduce((a, d) => a + d.cash, 0)
  const DP = DEP.filter((x) => stations.includes(x.stn))
  const dep = DP.filter((x) => x.st === 'Credited').reduce((a, x) => a + x.amt, 0)
  const pend = DP.filter((x) => x.st !== 'Credited').reduce((a, x) => a + x.amt, 0)
  const upi = os.filter((o) => o.pod.pm !== 'Cash').reduce((a, o) => a + o.cod, 0)
  const vari = D.filter((d) => d.st === 'Closed').reduce((a, d) => a + Math.max(0, (d.cashExp || 0) - (d.cash || 0)), 0)
  const posted = DP.filter((x) => VAULT[x.id]?.st === 'Settled').reduce((a, x) => a + x.amt, 0)
  return { col, crew: crewC, hub, dep, pend, upi, vari, posted, n: os.length, riders: new Set(D.filter((d) => d.st === 'Open').map((d) => d.rider)).size }
}
export const runCash = (d) => podIn(d).filter((o) => o.pod.pm === 'Cash').reduce((a, o) => a + o.cod, 0)
export const runDigital = (d) => podIn(d).filter((o) => o.pod.pm !== 'Cash').reduce((a, o) => a + o.cod, 0)
export const runOut = (d) => d.ids.map(fo).filter((o) => o && o.st === 'OFD' && o.pay === 'COD').reduce((a, o) => a + o.cod, 0)
export const RIDER_LIMIT = 25000
export const STATION_LIMIT = 200000

export function depNew(k, drs) {
  const ds = depPending(drs).filter((d) => d.stn === k)
  if (!ds.length) return { err: 'Nothing to deposit at this station' }
  const id = `DEP${900 + DEP.length}`
  DEP.push({ id, stn: k, drs: ds.map((d) => d.id), amt: ds.reduce((a, d) => a + d.cash, 0), bank: 'HDFC Bank · current a/c', t: now(), st: 'Pending credit' })
  bump()
  return { msg: `${id} created` }
}
const FIN_ROLES = ['super_admin', 'national_ops_head', 'city_ops_manager', 'finance_executive']
export function depVerify(x, user) {
  if (!FIN_ROLES.includes(user.role)) return { err: 'Finance verification needs city operations or the network admin' }
  if (!x.ref || !x.rcpt) return { err: 'Add the bank reference and the receipt first' }
  x.ver = { by: user.name, t: now() }
  x.st = 'Credited'
  x.ct ||= now()
  bump()
  return { msg: `${x.id} verified` }
}
// Bank statement shows the credit.
export function depOk(x, by) {
  const off = offLock(by, 'Mark deposit credited', x.id)
  if (off) return { err: off }
  x.st = 'Credited'
  x.ct = now()
  bump()
}
export function hcAck(d, by) {
  HCASH[d.id] = { by, t: now(), amt: d.cash }
  bump()
  return `₹${Math.round(d.cash || 0).toLocaleString('en-IN')} counted and acknowledged`
}
export function varDecide(d, k, user) {
  if (k === 'Write off' && !FIN_ROLES.includes(user.role)) return { err: 'Write-off needs city operations or the network admin' }
  d.var = { act: k, by: user.name, t: now() }
  if (k === 'Recount') d.cash = d.cashExp
  bump()
  return { msg: k }
}
// Vault posting for each credited deposit; a few fail to match the bank statement.
export function vaultOf(x) {
  if (VAULT[x.id]) return VAULT[x.id]
  const h = h01(`${x.id}vl`)
  VAULT[x.id] = h < 0.2 ? { st: 'Sync error', err: 'Bank reference not found in statement', t: now() } : { st: h < 0.6 ? 'Settled' : 'Posted', ref: `VP-${410000 + Math.floor(h * 89999)}`, t: now() }
  return VAULT[x.id]
}
export function vaultRetry(x) {
  VAULT[x.id] = { st: 'Posted', ref: `VP-${410000 + Math.floor(Math.random() * 89999)}`, t: now() }
  bump()
}

/* ---------- merchant settlements ---------- */
export const SET = []
const settledIds = () => new Set(SET.flatMap((s) => s.ids))
// Cash counts as handed in once its run sheet is closed; digital and counter collections at once.
export const handedIn = (o) => {
  if (o.pod?.pm !== 'Cash' || !o.pod.drs) return true
  return NETWORK.drs.find((d) => d.id === o.pod.drs)?.st === 'Closed'
}
export function unsettled(orders, m) {
  const done = settledIds()
  return orders.filter((o) => o.st === 'DEL' && o.pay === 'COD' && !done.has(o.id) && (m === undefined || merOf(o) === m))
}
export function setNew(orders, m) {
  const os = unsettled(orders, m)
  const c = os.reduce((a, o) => a + o.cod, 0)
  const amt = c - c * 0.015 - os.reduce((a, o) => a + rate(o), 0)
  const id = `SET${300 + SET.length}`
  SET.push({ id, m, ids: os.map((o) => o.id), amt, t: now(), st: 'Initiated' })
  bump()
  return { msg: `${id} initiated for ${m}` }
}
export function setPay(s, by) {
  const off = offLock(by, 'Pay merchant settlement', s.id)
  if (off) return { err: off }
  s.st = 'Paid'
  s.utr = `UTR${Math.floor(1e11 + Math.random() * 9e11)}`
  bump()
}

/* ---------- billing events and invoices ---------- */
export const XCH = {} // raised leakage charges
export const BILLED = {}
export const CINV = []
export function bev(o) {
  const a = acctOf(o)
  const E = [[`${o.id}:frt`, o.st === 'RTO' ? 'RTO charge' : 'Freight', o.st === 'RTO' ? rate(o) * 0.8 : rate(o) - (o.pay === 'COD' ? Math.max(30, o.cod * 0.015) : 0)]]
  if (o.pay === 'COD' && o.st === 'DEL') E.push([`${o.id}:cod`, 'COD fee', Math.max(30, o.cod * 0.015)])
  if (o.att && o.st === 'DEL') E.push([`${o.id}:att`, 'Reattempt fee', o.att * 25])
  if (o.ob) E.push([`${o.id}:ob`, 'Open-box surcharge', 20])
  if (o.qc) E.push([`${o.id}:qc`, 'Doorstep QC surcharge', 30])
  // Declared weight from the SKU master; the packed weight comes from WMS.
  const dw = +o.items.reduce((s, i) => s + i.q * (SKUS.find((k) => k.sku === i.sku)?.w ?? o.wt / Math.max(1, i.q)), 0).toFixed(1)
  if (o.wt > dw * 1.04 && o.wt - dw > 0.2) E.push([`${o.id}:wt`, 'Weight difference', (o.wt - dw) * 15])
  // Closing the shipment (Delivery lifecycle) already invoiced its freight or RTO charge.
  if (o.bill) BILLED[`${o.id}:frt`] ??= o.bill
  return E.map(([id, ty, amt], i) => {
    const miss = (i > 0 && h01(`${id}lk`) < 0.18) || ty === 'Weight difference'
    return { id, o: o.id, acct: a, ty, amt, t: o.pod ? o.pod.t : o.ev.at(-1).t, miss: miss && !XCH[id] }
  })
}
export const allEv = (orders) => finO(orders).flatMap(bev)
export const goCharges = () => GOB.flatMap((b) => b.chg.filter((c) => c.st === 'Approved').map((c, i) => ({ id: `${b.id}:${c.k}:${i}`, b, c })))
export function invGen(orders, by) {
  const off = offLock(by, 'Generate invoices')
  if (off) return { err: off }
  const U = allEv(orders).filter((e) => !e.miss && !BILLED[e.id])
  const g = {}
  U.forEach((e) => (g[e.acct] ??= []).push(e))
  Object.entries(g).forEach(([a, L]) => {
    const id = `INV/26-27/${7100 + CINV.length}`
    const amt = L.reduce((x, e) => x + e.amt, 0)
    L.forEach((e) => (BILLED[e.id] = id))
    CINV.push({ id, acct: a, n: L.length, amt, gst: amt * 0.18, tot: amt * 1.18, t: now(), due: now() + (B2BC.includes(a) ? 30 : 15) * DAY })
  })
  bump()
  return `${plural(Object.keys(g).length, 'invoice')} generated and sent to finance`
}
export function invPaid(inv) {
  inv.paid = now()
  bump()
}
// Only raising every missed charge at once needs live authorisation.
export function raiseCharge(ids, { all, by } = {}) {
  const off = all && offLock(by, 'Raise all leakage charges')
  if (off) return { err: off }
  ids.forEach((id) => (XCH[id] = now()))
  bump()
}

/* ---------- credit ---------- */
const CRED = {}
// Every B2B customer and every merchant is listed; a company that is both appears under each type.
export const ACCTS = () => [...B2BC.map((n) => [n, 'B2B']), ...MER.map((n) => [n, 'Merchant'])]
export function acct(n, orders = NETWORK.orders) {
  const h = h01(`${n}cr`)
  const s = CRED[n] || {}
  const lim = s.lim || Math.round(2 + h * 8) * 100000
  const open = s.open ?? Math.round(lim * (0.35 + h * 0.7))
  const od = s.od ?? Math.round(h * 75)
  const inv = CINV.filter((i) => i.acct === n && !i.paid).reduce((a, i) => a + i.tot, 0)
  const unb = allEv(orders).filter((e) => e.acct === n && !BILLED[e.id] && !e.miss).reduce((a, e) => a + e.amt, 0)
  const out = open + inv + unb
  const u = out / lim
  return { n, lim, open, inv, unb, out, u, od, hold: s.hold ?? (u > 1 || od > 60), req: s.req }
}
export const crHold = (n) => (B2BC.includes(n) || MER.includes(n) ? acct(n).hold : false)
HOOKS.creditHold = crHold
export const credit = {
  pay(a) {
    CRED[a.n] = { ...CRED[a.n], open: Math.max(0, a.open - Math.round(a.lim * 0.3)), od: Math.max(0, a.od - 30) }
    if (CRED[a.n].hold && acct(a.n).u <= 1) delete CRED[a.n].hold
    bump()
    return `Payment of ₹${Math.round(a.lim * 0.3).toLocaleString('en-IN')} recorded`
  },
  request(a) {
    CRED[a.n] = { ...CRED[a.n], req: Math.round(a.lim * 1.5) }
    bump()
    return 'Limit request sent to finance controller'
  },
  approve(a, by) {
    const off = offLock(by, 'Credit limit approval', a.n)
    if (off) return { err: off }
    CRED[a.n] = { ...CRED[a.n], lim: a.req, req: 0 }
    bump()
    return { msg: 'Limit approved' }
  },
  release(a, by) {
    const off = offLock(by, 'Credit hold release', a.n)
    if (off) return { err: off }
    CRED[a.n] = { ...CRED[a.n], hold: false }
    bump()
    return { msg: 'Hold released by finance' }
  },
}

/* ---------- claims ---------- */
export const CL_ST = ['Filed', 'Investigating', 'Approved', 'Paid']
let FCL = null
export const claims = () => {
  if (FCL) return FCL
  const D = NETWORK.orders.filter((o) => o.st === 'DEL').slice(0, 40)
  FCL = [
    { id: 'CLM801', o: D[3].id, ty: 'Damaged', why: 'Screen cracked on arrival, photo at POD', val: D[3].val, st: 'Investigating', rec: 'Carrier · line-haul' },
    { id: 'CLM802', o: D[9].id, ty: 'Short delivery', why: '1 of 2 items missing, seal intact', val: Math.round(D[9].val / 2), st: 'Approved', rec: 'Hub · Koramangala DS' },
    { id: 'CLM803', o: D[15].id, ty: 'Lost', why: 'Bag missing at destination hub', val: D[15].val, st: 'Filed', rec: '' },
  ]
  return FCL
}
export const liab = (o, v) => (o && o.val > 50000 ? v : Math.min(v, 5000))
export function claimNext(c) {
  c.st = CL_ST[CL_ST.indexOf(c.st) + 1]
  if (c.st === 'Approved' && !c.rec) c.rec = 'Insurer · goods-in-transit policy'
  bump()
}
export function claimReject(c) {
  c.st = 'Rejected'
  bump()
}
export function claimNew(awb, ty, why) {
  const o = fo(awb.trim().toUpperCase())
  if (!o) return { err: 'Enter a valid AWB' }
  claims().push({ id: `CLM${801 + claims().length}`, o: o.id, ty, why, val: o.val, st: 'Filed', rec: '' })
  bump()
  return { msg: 'Claim raised' }
}

/* ---------- shared cost allocation ---------- */
export const SHARED = [['Gateway hub rent', 1850000], ['Control tower and IT', 920000], ['Security and CCTV', 310000], ['Regional management', 640000], ['Fleet insurance pool', 270000]]
export const DRV = { vol: 'Shipment volume', head: 'Headcount', area: 'Floor area', equal: 'Equal split' }
const ALLOC = { 'Gateway hub rent': 'area', 'Control tower and IT': 'vol', 'Security and CCTV': 'area', 'Regional management': 'head', 'Fleet insurance pool': 'vol' }
export const allocM = (c) => ALLOC[c]
export function setAlloc(c, d) {
  ALLOC[c] = d
  bump()
}
export function drvW(k, d) {
  if (d === 'vol') return NETWORK.orders.filter((o) => o.stn === k).length
  if (d === 'head') return crew().filter((c) => c.stn === k).length
  if (d === 'area') return 2500 + Math.round(h01(`${k}ar`) * 3000)
  return 1
}
export const ageH = (t) => Math.round((now() - t) / 36e5)
export const isToday = (t) => t >= day0()
