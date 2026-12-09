// Courier bag rules: bag types and capacity, scanning, sealing and reopen, ageing, investigations,
// de-bagging, master containers, dynamic routing, custody trail, misroutes and bag inventory.
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, LANES, NETWORK, ST, hubDist } from '@/data/network.js'
import { DISC, MFS, SEQ, bagOf, crewId, dest, fo, gt, isHL, mfDest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { log } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'

const NOW = () => Date.now()
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
export const BT = { Small: { wt: 15, vol: 0.06, n: 20 }, Large: { wt: 35, vol: 0.15, n: 40 }, 'Cold chain': { wt: 20, vol: 0.08, n: 15 }, Secure: { wt: 10, vol: 0.03, n: 10 }, 'B2B pallet': { wt: 600, vol: 1.4, n: 40 } }
export const btOf = (m) => m.bt || (m.wt > 35 ? 'B2B pallet' : m.wt > 15 ? 'Large' : 'Small')
export const assetOf = (m) => m.asset || `RB-${20000 + +m.id.slice(2)}`
export const hubOf = (k) => (STATIONS[k] ? STATIONS[k].city : FCS[k] ? FCS[k].city : k)
export const oVol = (o) => {
  const [l, w, h] = String(o.dims || '30×20×15').split('×').map(Number)
  return ((l * w * h) / 1e6) * (o.pcs || 1)
}
export const BAG_UI = { sel: '', fill: '', seal: '', sealF: {}, dbg: '', dbs: new Set(), dbx: [], dbseal: '', rcvHub: '', cust: '' }

/* ---------- states ---------- */
export const bagSt = (m) => (m.rec ? 'Reconciled' : m.st === 'Closed' ? (m.trip ? 'Loaded' : 'Sealed') : m.st)
export const bagS2 = (m) => (m.deb || m.rec || m.xd ? 'Received' : m.st === 'In transit' || (m.trip && gt(m.trip)?.st === 'Departed') ? 'In transit' : m.st === 'Received' ? 'Arrived' : m.st === 'Closed' ? 'Sealed' : 'Active')
export function bagAge(m) {
  const t = m.trip && gt(m.trip)
  const L =
    m.st === 'Open' ? [m.ct || m.t, 12, 'Open over 12 h']
      : m.st === 'Ready to seal' ? [m.ct || m.t, 2, 'Waiting to be sealed over 2 h']
        : m.st === 'Closed' && !m.trip ? [m.t, 6, 'Sealed, not loaded over 6 h']
          : m.st === 'Received' && !m.deb && !m.xd ? [t?.arr || m.t, 4, 'Arrived, not de-bagged over 4 h']
            : m.st === 'In transit' && t ? [t.eta, 0, 'In transit past ETA'] : null
  if (!L) return null
  const h = (NOW() - L[0]) / 3600e3
  return h > L[1] ? { h, why: L[2] } : null
}
export const bagCust = (m) => {
  const t = m.trip && gt(m.trip)
  return m.deb || m.rec ? `Receiving supervisor, ${dest(m.to)}` : t?.st === 'Departed' ? `${t.drv} (${crewId(t)})` : t?.st === 'Arrived' ? `Receiving hub, ${dest(t.to)}` : `Hub supervisor, ${FCS[m.fc].name}`
}
export const bagElig = (m, orders) => orders.filter((o) => o.st === 'RTD' && !o.blk && !o.bagO && o.fc === m.fc && mfDest(o) === m.to && !isHL(o))
export const openBags = () => MFS.filter((m) => ['Open', 'Ready to seal'].includes(m.st))

/* ---------- create, fill, seal ---------- */
export function createBag(fc, to, bt, asset) {
  const m = { id: `MF${++SEQ.mf}`, fc, to, direct: !!STATIONS[to], ids: [], seal: '', t: NOW(), ct: NOW(), st: 'Open', trip: '', wt: 0, bt, asset: asset || undefined }
  if (!m.asset) m.asset = assetOf(m)
  MFS.push(m)
  bump()
  return m
}
export function bagScan(m, raw) {
  const v = String(raw).trim().toUpperCase()
  const o = fo(v.split('-')[0]) || fo(v)
  if (!o) return [false, `${v}: unknown AWB`]
  if (m.ids.includes(o.id)) return [false, `${o.awb}: already in this bag`]
  if (o.st !== 'RTD' || o.bagO) return [false, `${o.awb}: not ready for bagging (${o.bagO ? `in ${bagOf(MFS.find((x) => x.id === o.bagO))}` : ST[o.st][0].toLowerCase()})`]
  if (o.fc !== m.fc || mfDest(o) !== m.to) return [false, `Misroute: ${o.awb} goes to ${dest(mfDest(o))}, not ${dest(m.to)}`]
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
export const bagVol = (m) => m.ids.map(fo).reduce((a, x) => a + oVol(x), 0)
export function sealBag(m, seal, sup) {
  m.seal = seal || `BS${400000 + Math.floor(Math.random() * 599999)}`
  m.st = 'Closed'
  m.t = NOW()
  if (sup) m.sealBy = sup
  m.ids.map(fo).forEach((o) => {
    delete o.bagO
    o.mf = m.id
    o.st = 'MAN'
    log(o, FCS[o.fc].name, `Bagged in ${bagOf(m)} (seal ${m.seal}${sup ? `, approved by ${sup}` : ''}) for ${dest(m.to)}`)
  })
  bump()
}
export function reopenBag(m, why, by) {
  ;(m.reo ??= []).push({ t: NOW(), by, why, seal: m.seal, sealT: m.t })
  m.ids.map(fo).forEach((o) => {
    o.st = 'RTD'
    o.bagO = m.id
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
  const E = [[m.ct || m.t, 'Created', `${bagOf(m)} for ${dest(m.to)} · asset ${assetOf(m)}`, 'Dock supervisor']]
  const firstSeal = m.reo?.[0]?.seal || m.seal
  if (firstSeal || !['Open', 'Ready to seal'].includes(m.st)) E.push([m.reo?.[0] ? m.reo[0].sealT : m.t, 'Sealed and manifested', `Seal ${firstSeal || '—'} · ${m.ids.length} shipments`, m.sealBy || 'Dock supervisor'])
  ;(m.reo || []).forEach((r) => E.push([r.t, 'Seal broken and reopened', `Seal ${r.seal} · ${r.why}`, r.by]))
  if (m.sealPh) E.push([m.sealPh, 'Seal approved', `${m.seal} · photo ${new Date(m.sealPh).toLocaleTimeString('en-IN', { hour12: false })}`, m.sealBy || 'Supervisor'])
  if (t?.hov?.ok) E.push([t.hov.ok, 'Handed to driver', `${t.id} · ${t.veh}`, `${t.drv} (${crewId(t)})`])
  if (t?.dep) E.push([t.dep, 'Departed', `${t.id} from ${t.from} · seal ${t.seal}`, t.drv])
  if (t?.arr) E.push([t.arr, 'Arrived', `${dest(t.to)} · seal ${t.sealOk === false ? 'MISMATCH' : 'intact'}`, t.drv])
  ;(m.rr || []).forEach((r) => E.push([r.t, 'Rerouted', `Found at ${r.at}, sent to ${r.to}`, r.by]))
  if (m.bscan) E.push([m.bscan, m.bseal === false ? 'Seal mismatch at receiving' : 'Bag scanned in', m.bseal === false ? `Read ${m.bsealR}, expected ${m.seal}` : `Seal ${m.seal} verified`, m.bseal === false ? 'Receiving supervisor' : 'Hub inbound desk'])
  if (m.deb) E.push([m.deb.t, 'De-bagged', `${m.deb.got.length} of ${m.ids.length} found`, 'Hub sorter'])
  if (m.xd) E.push([m.xd.t, 'Cross-docked', `Moved to outbound shuttle unopened · ${m.xd.dw} min`, 'Hub supervisor'])
  const ORDER = ['Created', 'Sealed and manifested', 'Seal broken and reopened']
  return E.filter((e) => e[0]).map((e, i) => [...e, i]).sort((a, b) => a[0] - b[0] || ORDER.indexOf(a[1]) - ORDER.indexOf(b[1]) || a[4] - b[4]).map((e) => e.slice(0, 4))
}

/* ---------- misroutes ---------- */
export const MISR = []
const misPool = MFS.filter((m) => m.trip && ['Received', 'In transit'].includes(m.st))
;(misPool.filter((m) => h01(m.id + 'mis') < 0.3).length >= 2 ? misPool.filter((m) => h01(m.id + 'mis') < 0.3) : misPool).slice(0, 3).forEach((m) => {
  const corr = hubOf(m.to)
  const others = Object.keys(HUBS).filter((h) => h !== corr)
  MISR.push({ id: `MR${901 + MISR.length}`, bag: m.id, cur: others[Math.floor(h01(m.id + 'mh') * others.length)], corr, t: gt(m.trip)?.arr || NOW() - 5 * 36e5, st: 'Open' })
})
// Demo seed: one bag being filled and one waiting to be sealed, so filling and sealing have work.
;(() => {
  const g = {}
  NETWORK.orders.filter((o) => o.st === 'RTD' && !o.bagO && !o.blk && !isHL(o)).forEach((o) => (g[`${o.fc}>${mfDest(o)}`] ??= []).push(o))
  const G = Object.values(g).sort((a, b) => b.length - a.length)
  if (!G.length) return
  const L = G[0].length >= 2 ? G[0] : [G[0][0], ...(G[1] ? [G[1][0]] : [])]
  const mk = (os, st) => {
    const m = { id: `MF${++SEQ.mf}`, fc: os[0].fc, to: mfDest(os[0]), direct: !!STATIONS[mfDest(os[0])], ids: os.map((o) => o.id), seal: '', t: NOW() - 3 * 36e5, ct: NOW() - 3 * 36e5, st, trip: '', wt: +os.reduce((a, o) => a + o.wt, 0).toFixed(1), bt: 'Large' }
    m.asset = assetOf(m)
    os.forEach((o) => (o.bagO = m.id))
    MFS.push(m)
  }
  mk(L.slice(0, 1), 'Open')
  if (L[1]) mk(G[0].length >= 2 ? L.slice(1, 3) : [L[1]], 'Ready to seal')
})()

export const misroutedShipments = () => DISC.filter((d) => d.ty === 'Misrouted' && d.st === 'Open').length

/* ---------- inventory ---------- */
export const BINV = {}
export function siteInv(k) {
  const base = 30 + Math.floor(h01(k + 'binv') * 90)
  const created = MFS.filter((m) => m.fc === k).length
  const back = MFS.filter((m) => m.to === k && (m.deb || m.rec)).length
  return { av: Math.max(0, base - Math.round(created * 0.3) + back + (BINV[k] || 0)), dmg: Math.floor(h01(k + 'bd') * 6), par: STATIONS[k] ? 30 : 120 }
}
export const emptyBags = () => Object.keys(FCS).reduce((a, k) => a + 30 + Math.floor(h01(k + 'binv') * 90) + (BINV[k] || 0), 0)
