// Courier bag rules: bag types and capacity, scanning, sealing and reopen, ageing, investigations,
// de-bagging, master containers, dynamic routing, custody trail, misroutes and bag inventory.
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, LANES, NETWORK, ST, hubDist } from '@/data/network.js'
import { DISC, MFS, SEQ, bagOf, crewId, dest, fo, gt, isHL, mfDest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { fT } from '@/utils/format.js'
import { log } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'

const NOW = () => Date.now()
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
export const BT = { Small: { wt: 15, vol: 0.06, n: 20 }, Large: { wt: 35, vol: 0.15, n: 40 }, 'Cold chain': { wt: 20, vol: 0.08, n: 15 }, Secure: { wt: 10, vol: 0.03, n: 10 }, 'B2B pallet': { wt: 600, vol: 1.4, n: 40 } }
export const btOf = (m) => m.bt || (m.wt > 35 ? 'B2B pallet' : m.wt > 15 ? 'Large' : 'Small')
export const assetOf = (m) => m.asset || `RB-${20000 + +m.id.slice(2)}`
export const hubOf = (k) => (STATIONS[k] ? STATIONS[k].city : FCS[k] ? FCS[k].city : k)
export const oVol = (o) => {
  const d = String(o.dims).split('×').map(Number)
  return d.length === 3 ? ((d[0] * d[1] * d[2]) / 1e6) * o.pcs : 0.02 * o.pcs
}
// Station display city as on the artifact (Saket DS, New Delhi · Noida DS, Noida).

export const stnName = (k) => `${STATIONS[k].name}, ${STATIONS[k].cn}`
export const bdest = (k) => (STATIONS[k] ? stnName(k) : dest(k))
export const BAG_UI = { sel: '', mf: '', fill: '', seal: '', sealF: null, dbg: '', dbs: new Set(), dbx: [], dbseal: '', rcvHub: '', cust: '', bgf: null, fz: {} }

/* ---------- states ---------- */
export const bagSt = (m) => (m.rec ? 'Reconciled' : m.st === 'Closed' ? (m.trip ? 'Loaded' : 'Sealed') : m.st)
// Dashboard state (artifact bagS2): a bag loaded by Outbound dispatch (st Loaded) still counts as Sealed.
export const bagS2 = (m) => (m.deb || m.rec || m.xd ? 'Received' : m.st === 'In transit' || (m.trip && gt(m.trip)?.st === 'Departed') ? 'In transit' : m.st === 'Received' ? 'Arrived' : m.st === 'Closed' || m.st === 'Loaded' ? 'Sealed' : 'Active')
export function bagAge(m) {
  const t = m.trip && gt(m.trip)
  const L =
    m.st === 'Open' ? [m.ct || m.t, 12, 'Open over 12 h']
      : m.st === 'Ready to seal' ? [m.ct || m.t, 2, 'Waiting to be sealed over 2 h']
        : m.st === 'Closed' && !m.trip ? [m.t, 6, 'Sealed, not loaded over 6 h']
          : m.st === 'Received' && !m.deb ? [t?.arr || m.t, 4, 'Arrived, not de-bagged over 4 h']
            : m.st === 'In transit' && t ? [t.eta, 0, 'In transit past ETA'] : null
  if (!L) return null
  const h = (NOW() - L[0]) / 3600e3
  return h > L[1] ? { h, why: L[2] } : null
}
export const bagCust = (m) => {
  const t = m.trip && gt(m.trip)
  return m.deb || m.rec ? `Receiving supervisor, ${bdest(m.to)}` : t?.st === 'Departed' ? `${t.drv} (${crewId(t)})` : t?.st === 'Arrived' ? `Receiving hub, ${bdest(t.to)}` : `Hub supervisor, ${FCS[m.fc].name}`
}
export const bagElig = (m, orders) => orders.filter((o) => o.st === 'RTD' && !o.blk && !o.bagO && o.fc === m.fc && mfDest(o) === m.to && !isHL(o))
// Open bags in scope: the bag's FC city, destination station or destination city is in scope.
export const openBags = (net) =>
  MFS.filter((m) => ['Open', 'Ready to seal'].includes(m.st) && (net.scopeStns.includes(m.to) || net.cityOK(FCS[m.fc].city) || net.cityOK(STATIONS[m.to] ? STATIONS[m.to].city : m.to)))
export const waitBags = (MF) => MF.filter((m) => m.st === 'Closed' && !m.trip)

/* ---------- create, fill, seal ---------- */
export function createBag(fc, to, bt, asset) {
  const m = { id: `MF${++SEQ.mf}`, fc, to, direct: !!STATIONS[to], ids: [], seal: '', t: NOW(), ct: NOW(), st: 'Open', trip: '', wt: 0, bt }
  m.asset = asset || `RB-${20000 + +m.id.slice(2)}`
  MFS.push(m)
  bump()
  return m
}
export function bagScan(m, raw) {
  const v = String(raw).trim().toUpperCase()
  const o = fo(v)
  if (!o) return [false, `${v}: unknown AWB`]
  if (m.ids.includes(o.id)) return [false, `${o.awb}: already in this bag`]
  if (o.st !== 'RTD' || o.bagO) return [false, `${o.awb}: not ready for bagging (${o.bagO ? `in ${bagOf(MFS.find((x) => x.id === o.bagO))}` : ST[o.st][0].toLowerCase()})`]
  if (o.fc !== m.fc || mfDest(o) !== m.to) return [false, `Misroute: ${o.awb} goes to ${bdest(mfDest(o))}, not ${bdest(m.to)}`]
  if (o.blk) return [false, `${o.awb}: blocked by WMS`]
  const c = BT[btOf(m)]
  const v2 = m.ids.map(fo).reduce((a, x) => a + oVol(x), 0) + oVol(o)
  if (m.wt + o.wt > c.wt) return [false, `Over weight: ${(m.wt + o.wt).toFixed(1)} of ${c.wt} kg · close this bag`]
  if (v2 > c.vol) return [false, `Over volume: ${v2.toFixed(3)} of ${c.vol} m³`]
  if (m.ids.length + 1 > c.n) return [false, `Bag full: ${c.n} shipments`]
  m.ids.push(o.id)
  m.wt = +(m.wt + o.wt).toFixed(1)
  o.bagO = m.id
  bump()
  return [true, `${o.awb} added · ${m.wt} kg`]
}
export function bagRemove(m, id) {
  const o = fo(id)
  m.ids = m.ids.filter((x) => x !== id)
  m.wt = +Math.max(0, m.wt - (o?.wt || 0)).toFixed(1)
  if (o) delete o.bagO
  bump()
}
export function bagClose(m) {
  if (!m.ids.length) return
  m.st = 'Ready to seal'
  bump()
}
export function bagDiscard(m) {
  m.ids.map(fo).forEach((o) => o && delete o.bagO)
  MFS.splice(MFS.indexOf(m), 1)
  bump()
}
export const bagReady = (m) => {
  m.st = 'Open'
  bump()
}
export const bagVol = (m) => m.ids.map(fo).reduce((a, x) => a + oVol(x), 0)
const manifest = (m, note) =>
  m.ids.map(fo).forEach((o) => {
    delete o.bagO
    o.mf = m.id
    o.st = 'MAN'
    log(o, FCS[o.fc].name, note)
  })
// Build board: random seal, no supervisor step.
export function sealBag(m) {
  m.seal = `BS${400000 + Math.floor(Math.random() * 599999)}`
  m.st = 'Closed'
  m.t = NOW()
  manifest(m, `Bagged in ${bagOf(m)} (seal ${m.seal}) for ${bdest(m.to)}`)
  bump()
}
// Bag sealing: seal number, photo and supervisor approval.
export function sealApproved(m, f) {
  m.seal = f.seal
  m.st = 'Closed'
  m.t = NOW()
  m.sealPh = f.ph
  m.sealBy = f.sup
  manifest(m, `Bagged in ${bagOf(m)} (seal ${m.seal}, approved by ${f.sup}) for ${bdest(m.to)}`)
  bump()
}
export function reopenBag(m, why, by) {
  ;(m.reo ??= []).push({ t: NOW(), by, why, seal: m.seal })
  m.ids.map(fo).forEach((o) => {
    if (o?.st !== 'MAN') return
    o.bagO = m.id
    delete o.mf
    o.st = 'RTD'
    log(o, FCS[o.fc].name, `Bag ${bagOf(m)} reopened (seal ${m.seal} broken): ${why}`)
  })
  m.seal = ''
  m.st = 'Open'
  bump()
}

/* ---------- investigations ---------- */
export const CASES = []
export function caseOpen(m, type, note) {
  if (CASES.some((c) => c.bag === m.id && c.type === type && c.st !== 'Closed')) return
  CASES.push({ id: `BI${300 + CASES.length}`, bag: m.id, type, note, t: NOW(), own: '', st: 'Open', log: [[NOW(), `Opened · ${note}`]] })
}
export function caseSync() {
  MFS.forEach((m) => {
    const t = m.trip && gt(m.trip)
    if (t?.sealOk === false) caseOpen(m, 'Tamper', `Trip seal mismatch on ${t.id}`)
    if (m.st === 'In transit' && t && NOW() > t.eta + 24 * 3600e3) caseOpen(m, 'Lost bag', `No arrival scan 24 h after ETA on ${t.id}`)
  })
}

/* ---------- de-bagging ---------- */
export function debag(m) {
  const exp = new Set(m.ids)
  const got = [...BAG_UI.dbs].filter((i) => exp.has(i))
  const miss = m.ids.filter((i) => !BAG_UI.dbs.has(i))
  const extra = BAG_UI.dbx.slice()
  m.deb = { t: NOW(), got, miss, extra, seal: BAG_UI.dbseal === m.seal }
  if (!m.deb.seal) caseOpen(m, 'Tamper', `Seal read ${BAG_UI.dbseal || 'blank'} at de-bag, expected ${m.seal}`)
  if (miss.length) caseOpen(m, 'Missing shipment', `${miss.length} of ${m.ids.length} not found: ${miss.map((i) => fo(i)?.awb || i).join(', ')}`)
  if (extra.length) caseOpen(m, 'Misroute', `${extra.join(', ')} found inside but belong to another bag or destination`)
  m.rec = { t: NOW(), exp: m.ids.length, got: got.length, ok: !miss.length && !extra.length && m.deb.seal }
  Object.assign(BAG_UI, { dbg: '', dbs: new Set(), dbx: [], dbseal: '' })
  bump()
  return m.rec.ok
}

/* ---------- master containers ---------- */
export const MC = []
export function nestBags(bags, to) {
  const c = { id: `MC${100 + MC.length}`, to, bags: bags.map((m) => m.id), seal: `MS${100000 + Math.floor(Math.random() * 899999)}`, t: NOW() }
  MC.push(c)
  bags.forEach((m) => (m.mc = c.id))
  bump()
  return c
}
export function unnest(c) {
  c.bags.forEach((id) => {
    const m = MFS.find((x) => x.id === id)
    if (m) delete m.mc
  })
  MC.splice(MC.indexOf(c), 1)
  bump()
}

/* ---------- dynamic routing ---------- */
const lh = (a, b) => +(2 + hubDist(a, b) * 0.045).toFixed(1)
export function route(a, b, avoid = '') {
  const H = Object.keys(HUBS)
  const D = {}
  const P = {}
  const Q = new Set(H)
  H.forEach((h) => (D[h] = 1e9))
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
export function nextHub(m) {
  const a = FCS[m.fc].city
  const b = hubOf(m.to)
  if (a === b) return { p: [a], nh: m.to, h: 1.5 }
  const r = route(a, b)
  const cong = NETWORK.trips.filter((t) => t.st === 'Planned' && t.from === a && hubOf(t.to) === r.p[1]).length > 2
  const alt = cong && r.p.length > 1 ? route(a, b, `${a}-${r.p[1]}`) : null
  return { p: r.p, nh: r.p[1] || b, h: r.h, cong, alt }
}

/* ---------- custody trail ---------- */
export function custody(m) {
  const t = m.trip && gt(m.trip)
  const E = [[m.ct || m.t, 'Created', `${FCS[m.fc].name} · bag ${assetOf(m)}`, 'Dock supervisor']]
  if (m.st !== 'Open' && m.st !== 'Ready to seal') E.push([m.t, 'Sealed and manifested', `Seal ${m.seal}`, 'Dock supervisor'])
  if (t) {
    if (t.hov?.ok) E.push([t.hov.ok, 'Handed to driver', `${t.drv} · ${crewId(t)} · ${t.id}`, t.drv])
    if (t.dep) E.push([t.dep, 'Departed', `${t.veh} · trip seal ${t.seal}`, t.drv])
    if (t.relay) E.push([t.relay.t, 'Driver relay', `${t.drv} → ${t.relay.drv} at ${HUBS[t.relay.at]?.name ?? t.relay.at}`, t.relay.drv])
    if (t.arr) E.push([t.arr, 'Arrived', `${bdest(t.to)} · seal ${t.sealOk === false ? 'MISMATCH' : 'intact'}`, t.relay ? t.relay.drv : t.drv])
  }
  if (m.bscan) E.push([m.bscan, 'Bag scanned in', bdest(m.to), 'Hub inbound desk'])
  if (m.deb) E.push([m.deb.t, 'De-bagged', `${m.deb.got.length} of ${m.ids.length} shipments${m.deb.miss.length ? ` · ${m.deb.miss.length} missing` : ''}`, 'Hub sorter'])
  if (m.xd) E.push([m.xd.t, 'Cross-docked', 'Moved to station shuttle unopened', 'Hub supervisor'])
  ;(m.reo || []).forEach((r) => E.push([r.t, 'Seal broken and reopened', `Seal ${r.seal} · ${r.why}`, r.by]))
  if (m.sealBy) E.push([m.t, 'Seal approved', `${m.seal} · photo ${fT(m.sealPh)}`, m.sealBy])
  ;(m.rr || []).forEach((r) => E.push([r.t, 'Rerouted', `Found at ${HUBS[r.at]?.name ?? r.at}, sent to ${bdest(r.to)}`, r.by]))
  if (m.bscan && m.bseal === false) E.push([m.bscan, 'Seal mismatch at receiving', `Read ${m.bsealR}, expected ${m.seal}`, 'Receiving supervisor'])
  return E.sort((a, b) => a[0] - b[0])
}

/* ---------- misroutes ---------- */
// Seeded the first time Misroute management opens, from the bags in the network at that moment.
export const MISR = []
let misS = 0
export function misSeed() {
  if (misS) return
  misS = 1
  MFS.filter((m) => m.trip && ['Received', 'In transit'].includes(m.st) && h01(m.id + 'mis') < 0.12).slice(0, 6).forEach((m) => {
    const corr = hubOf(m.to)
    const cur = Object.keys(HUBS).filter((h) => h !== corr)[Math.floor(h01(m.id + 'mh') * 6)]
    MISR.push({ id: `MR${901 + MISR.length}`, bag: m.id, cur, corr, t: gt(m.trip)?.arr || NOW() - 5 * 36e5, st: 'Open' })
  })
}
export const misroutedShipments = () => DISC.filter((d) => d.ty === 'Misrouted' && d.st === 'Open').length

/* ---------- inventory ---------- */
export const BINV = {}
const invBase = (k) => Math.round(30 + h01(k + 'bi') * 90)
export function siteInv(k) {
  const out = MFS.filter((m) => m.fc === k).length
  const back = MFS.filter((m) => m.to === k && (m.deb || m.rec)).length
  return { av: Math.max(0, invBase(k) - Math.round(out * 0.3) + back + (BINV[k] || 0)), dmg: Math.round(h01(k + 'dm') * 5), par: STATIONS[k] ? 30 : 120 }
}
// Dashboard pool: base stock at the FCs in scope plus every empty-bag dispatch.
export const emptyBags = (cityOK) =>
  Object.keys(FCS).filter((k) => cityOK(FCS[k].city)).reduce((a, k) => a + invBase(k), 0) + Object.values(BINV).reduce((a, b) => a + b, 0)
