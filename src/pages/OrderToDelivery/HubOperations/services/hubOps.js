// Hub operations logic: stats, scanning, handover, arrival, unloading, cross-dock, staging,
// trip manifests, gate/yard, docks, inventory, returns and stock transfers.
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, NETWORK, RIDERS, SKUS, VCAP } from '@/data/network.js'
import { FLEET } from '@/data/fleet.js'
import { bump } from '@/data/store.js'
import {
  DISC, HMASTER, HOVX, MFS, SCAN, addDisc, bagOf, bayOf, crewId, dest, fo, gm, gt, hubCity, hubKind, hubName, loadOk, newBag, newTrip, pkgs, tripOrders, tripWt, zoneOf,
} from '@/data/hub.js'
import { arriveTrip, assignRider, inboundScan, log, startTrip } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { nnSeq, oxy, routeKm } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { plural } from '@/utils/format.js'

export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
const NOW = () => Date.now()
export const day0 = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime()
const PLATE = { BLR: 'KA', BOM: 'MH', DEL: 'HR', HYD: 'TS', MAA: 'TN', CCU: 'WB', NAG: 'MH' }
// One capacity model for every screen. flow: shipments handled at once (dashboard),
// store: shipments held, stage: staging slots (6 zones), bays/zones: sorting bays (station) or staging zones (FC).
export const CAPS = {
  stn: { flow: 40, store: 400, stage: 36, bays: 12 },
  fc: { flow: 120, store: 2500, stage: 48, zones: 48 },
  gw: { flow: 150, store: 1500, stage: 48 },
}
export const capOf = (k) => CAPS[hubKind(k) === 'ds' ? 'stn' : hubKind(k)]
export const docksOf = (f) => Array.from({ length: Math.max(1, HMASTER[f]?.docks ?? 6) }, (_, i) => `D${i + 1}`)
export const CONDS = ['Good', 'Damaged', 'Wet', 'Seal broken']
export const DOUT = ['Found and reconciled', 'Re-routed to correct hub', 'Claim raised', 'Written off with approval', 'Reported to merchant']

// Shared UI selection across hub screens.
export const HUB_UI = { hub: '', fac: '', seenScopeHub: '', scn: { tab: 'in', mf: '', trip: '', snd: true, last: null, err: '' }, arrLog: [] }
export const hubList = (cityOK) => [...Object.keys(FCS), ...Object.keys(HUBS), ...Object.keys(STATIONS)].filter((k) => cityOK(hubCity(k)))
// The header hub wins whenever it changes; the hub picker on a screen can still choose another one.
export function selectedHub(cityOK, scopeHub = '') {
  const L = hubList(cityOK)
  if (scopeHub !== HUB_UI.seenScopeHub) {
    HUB_UI.seenScopeHub = scopeHub
    if (scopeHub && L.includes(scopeHub)) HUB_UI.hub = scopeHub
  }
  if (!L.includes(HUB_UI.hub)) HUB_UI.hub = L.find((k) => STATIONS[k]) || L[0]
  return HUB_UI.hub
}

/* ---------- where a shipment physically is ---------- */
// INB after a line-haul = waiting at the destination gateway; INB after a feeder that has arrived = at the station.
export const atGateway = (o) => o.st === 'INB' && gt(o.trip)?.kind === 'Line-haul'
export const stationReceivable = (o) => {
  if (o.st !== 'INB') return false
  const t = gt(o.trip)
  return !t || (t.kind === 'Feeder' && t.st === 'Arrived')
}

/* ---------- staging and returns (shared by the dashboard and their screens) ---------- */
export function stagingItems(k, orders) {
  const kd = hubKind(k)
  if (kd === 'ds')
    return orders
      .filter((o) => o.stn === k && !o.hl && (o.st === 'DS' || o.st === 'HOLD' || o.st === 'NDR'))
      .map((o) => {
        const open = DISC.some((d) => d.o === o.id && d.st === 'Open')
        const why = o.st === 'HOLD' ? 'On hold' : o.st === 'NDR' ? 'Failed attempt, re-attempt due' : open ? 'Open discrepancy' : ''
        return { id: o.id, o, zone: bayOf(o), dest: o.pin, ready: !why, why, since: o.ev.at(-1).t, sla: o.sla }
      })
  const bags = MFS.filter((m) => {
    if (m.deb || m.rec) return false
    const t = m.trip && gt(m.trip)
    if (kd === 'fc') return m.fc === k && ['Open', 'Ready to seal', 'Closed'].includes(m.st) && (!t || t.st === 'Planned') && !t?.gw
    // gateway: bags arrived on a line-haul waiting to be forwarded, and bags on a planned gateway shuttle
    return (t?.kind === 'Line-haul' && t.st === 'Arrived' && m.to === k && !m.xd) || (t?.gw === k && t.st === 'Planned')
  })
  const dests = [...new Set(bags.map((m) => m.to))]
  return bags.map((m) => {
    const os = m.ids.map(fo).filter(Boolean)
    const t = m.trip && gt(m.trip)
    const ewbOk = os.every((o) => o.val <= 50000 || o.ewb)
    const waitFwd = t?.kind === 'Line-haul' && t.st === 'Arrived'
    const why = waitFwd ? 'Awaiting cross-dock or sort' : m.st !== 'Closed' && m.st !== 'Received' ? 'Not sealed' : !ewbOk ? 'E-way bill missing' : ''
    return { id: m.id, m, zone: `STG-${String.fromCharCode(65 + (dests.indexOf(m.to) % 6))}`, dest: dest(m.to), ready: !why, why, since: m.t, sla: os.length ? Math.min(...os.map((o) => o.sla)) : null }
  })
}
export const RBINS = ['Restock', 'Refurbish', 'Damaged / scrap', 'Return to merchant']
export const HO_RCV = {} // orderId → time received at hub returns desk
export const binSug = (x) => (x.st === 'RTO' ? 'Restock' : /Damaged/.test(x.reason || '') ? 'Damaged / scrap' : /Defective/.test(x.reason || '') ? 'Refurbish' : /Wrong item|Not as described/.test(x.reason || '') ? 'Return to merchant' : 'Restock')
export function hubReturns(k, orders, returns) {
  const kd = hubKind(k)
  const atO = (o) => (kd === 'ds' ? o.stn === k : kd === 'fc' ? o.fc === k : STATIONS[o.stn]?.city === k)
  const atR = (r) => (kd === 'ds' ? r.stn === k : kd === 'fc' ? r.fc === k : STATIONS[r.stn]?.city === k)
  const rto = orders.filter((o) => o.st === 'RTO' && atO(o))
  const rev = returns.filter(atR)
  return {
    arriving: [...rto.filter((o) => !HO_RCV[o.id]), ...rev.filter((r) => ['Picked up', 'In transit to FC'].includes(r.st))],
    toSeg: [...rto.filter((o) => HO_RCV[o.id] && !o.seg), ...rev.filter((r) => ['Received at FC', 'Return closed'].includes(r.st) && !r.seg)],
    segd: [...rto.filter((o) => o.seg), ...rev.filter((r) => r.seg)],
  }
}

/* ---------- dashboard ---------- */
const crewPresence = (k) => Math.round(84 + h01(k + new Date().toDateString()) * 12)
// orders / returns: the scoped lists from useNetwork(), so tiles match the screens they open.
export function hubStats(k, orders = NETWORK.orders, returns = NETWORK.returns) {
  const kd = hubKind(k)
  const n = (f) => orders.filter(f).length
  const dis = DISC.filter((d) => d.st === 'Open' && (d.hub === k || (kd === 'gw' && hubCity(d.hub) === k))).length
  const T = NETWORK.trips
  const r = hubReturns(k, orders, returns)
  const base = { stg: stagingItems(k, orders).length, ret: r.arriving.length + r.toSeg.length, dis, cap: capOf(k).flow }
  if (kd === 'fc')
    return {
      ...base,
      in: n((o) => o.fc === k && o.st === 'NEW'),
      sort: n((o) => o.fc === k && o.st === 'RTD'),
      out: T.filter((t) => t.fc === k && !t.gw && (t.st === 'Planned' || (t.dep && t.dep > day0()))).reduce((a, t) => a + tripOrders(t).length, 0),
    }
  if (kd === 'gw')
    return {
      ...base,
      in: n((o) => o.st === 'LH' && gt(o.trip)?.to === k),
      sort: n((o) => atGateway(o) && gt(o.trip)?.to === k),
      out: T.filter((t) => t.gw === k && t.st !== 'Arrived').reduce((a, t) => a + tripOrders(t).length, 0),
    }
  return {
    ...base,
    in: n((o) => o.stn === k && o.st === 'INB' && !atGateway(o)),
    sort: n((o) => o.stn === k && o.st === 'DS' && !o.drs && !o.hl),
    out: n((o) => o.stn === k && o.st === 'OFD'),
  }
}
export function hubBars(k, s) {
  const kd = hubKind(k)
  const D = docksOf(k)
  if (kd !== 'ds') seedDocks(k)
  const busy = kd === 'ds'
    ? Math.min(D.length, NETWORK.drs.filter((d) => d.stn === k && d.st === 'Open' && NOW() - d.t < 36e5).length)
    : new Set(DAP.filter((a) => a.f === k && a.st !== 'Done' && a.s <= NOW() && a.e > NOW()).map((a) => a.dock)).size
  return [
    ['Handling capacity', Math.min(100, Math.round(((s.in + s.sort + s.stg + s.out) / s.cap) * 100))],
    ['Staging utilisation', Math.min(100, Math.round((s.stg / capOf(k).stage) * 100))],
    ['Dock occupancy', Math.min(100, Math.round((busy / D.length) * 100))],
    ['Crew availability', crewPresence(k)],
  ]
}

/* ---------- scanning ---------- */
// Bags that have physically arrived here (trip arrived, seal not in question) and can be scanned in.
export const inMfs = (k) => {
  const kd = hubKind(k)
  return MFS.filter((m) => {
    const t = m.trip && gt(m.trip)
    return t && t.st === 'Arrived' && t.sealOk !== false && !m.deb && (kd === 'ds' ? m.to === k : kd === 'gw' ? m.to === k && t.kind === 'Line-haul' : false)
  }).reverse()
}
export const mfPk = (m) => m.ids.map(fo).filter(Boolean).flatMap((o) => pkgs(o).map((p) => [p, o]))
export const outTrips = (k) => NETWORK.trips.filter((t) => t.st === 'Planned' && (t.mfs?.length ?? 0) > 0 && (HUBS[k] ? t.gw === k : t.fc === k && !t.gw)).slice(-12).reverse()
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
    ['Route', !!t.to, `${hubName(t.fc || t.from)} → ${dest(t.to)}`],
    ['Bag seals', ms.length > 0 && ms.every((m) => x.seals.includes(m.seal)), `${ms.filter((m) => x.seals.includes(m.seal)).length} of ${ms.length} seals scanned`],
    ['Package count', ms.length > 0 && ms.every((m) => x.bags.includes(bagOf(m))), `${ms.filter((m) => x.bags.includes(bagOf(m))).length} of ${ms.length} bags scanned · ${plural(P, 'package')}`],
    ['Load compatibility', loadOk(t) && !os.some((o) => o.blk), loadOk(t) ? `${tripWt(t)} of ${(VCAP[t.vt] || 5000).toLocaleString('en-IN')} kg, no incompatible cargo` : `${tripWt(t)} kg over ${t.vt} capacity`],
    ['Driver custody', !!x.cu && x.drv.trim().toUpperCase() === crewId(t), x.cu ? (x.drv.trim().toUpperCase() === crewId(t) ? `Accepted by ${t.drv} (${crewId(t)})` : 'Driver ID does not match') : 'Driver must accept custody with their crew ID'],
  ]
}

// Inbound package scan. Returns [ok, message, tone] — tone 'warn' for a duplicate.
export function scanIn(k, m, raw) {
  const v = raw.trim().toUpperCase()
  const x = inSess(m.id)
  if (x.cl) return [false, 'Receiving is already closed for this manifest']
  const P = mfPk(m)
  const hit = P.find(([p]) => p === v)
  if (!hit) {
    if (x.extra.includes(v)) return [false, `${v} already recorded as extra`, 'warn']
    x.extra.push(v)
    const o = fo(v.split('-')[0])
    const mis = o && ((hubKind(k) === 'ds' && o.stn !== k) || (hubKind(k) === 'gw' && STATIONS[o.stn]?.city !== k))
    addDisc(mis ? 'Misrouted' : 'Extra', k, o, `Inbound scan on ${m.id}`, { code: v, mf: m.id })
    return [false, `${v} is not on manifest ${m.id}. Recorded as ${mis ? 'misrouted' : 'extra'}; put it in the exceptions cage.`]
  }
  if (x.sc.includes(v)) return [false, `${v} already scanned`, 'warn']
  x.sc.push(v)
  // Found after being marked missing: clear the mark and close its discrepancy.
  if (x.miss.includes(v)) {
    x.miss = x.miss.filter((p) => p !== v)
    DISC.filter((d) => d.ty === 'Missing' && d.st === 'Open' && d.mf === m.id && d.code === v).forEach((d) => Object.assign(d, { st: 'Found and reconciled', note: 'Scanned in later', rt: NOW() }))
  }
  HUB_UI.scn.last = v
  return [true, `${v} received`]
}
export function markMissing(k, m) {
  const x = inSess(m.id)
  const pend = mfPk(m).filter(([p]) => !x.sc.includes(p) && !x.miss.includes(p))
  pend.forEach(([p, o]) => {
    x.miss.push(p)
    addDisc('Missing', k, o, `Not scanned on ${m.id}`, { code: p, mf: m.id })
  })
  bump()
  return pend.length
}
// Discard a session: its open discrepancies go with it so a rescan does not duplicate them.
export function resetIn(m) {
  DISC.filter((d) => d.mf === m.id && d.st === 'Open').forEach((d) => Object.assign(d, { st: 'Found and reconciled', note: 'Scan session reset', rt: NOW() }))
  delete SCAN[`i${m.id}`]
  bump()
}
export function closeReceiving(k, m) {
  const x = inSess(m.id)
  if (x.cl) return [false, 'Receiving is already closed for this manifest']
  const P = mfPk(m)
  if (P.some(([p]) => !x.sc.includes(p) && !x.miss.includes(p))) return [false, 'Reconcile every package first']
  x.cl = NOW()
  let moved = 0
  const dmgO = new Set(x.dmg.map((p) => p.split('-')[0]))
  if (hubKind(k) === 'ds')
    m.ids.map(fo).filter((o) => o && stationReceivable(o) && !dmgO.has(o.awb) && pkgs(o).every((p) => x.sc.includes(p))).forEach((o) => {
      if (inboundScan(o)) moved++
    })
  x.dmg.forEach((p) => addDisc('Damaged', k, fo(p.split('-')[0]), `Inbound scan on ${m.id}`, { code: p, mf: m.id }))
  m.bscan ??= NOW()
  bump()
  return [true, `Receiving closed${moved ? ` · ${plural(moved, 'shipment')} moved to station stock` : ''}${x.dmg.length ? ` · ${plural(x.dmg.length, 'damaged package')} held` : ''}`]
}
export function scanOut(t, raw) {
  const v = raw.trim().toUpperCase()
  const x = outSess(t.id)
  const ms = (t.mfs || []).map(gm).filter(Boolean)
  const bag = ms.find((m) => bagOf(m) === v)
  if (bag) {
    if (x.bags.includes(v)) return [false, `${v} already loaded`, 'warn']
    x.bags.push(v)
    return [true, `${v} loaded (${plural(bag.ids.length, 'shipment')})`]
  }
  const sealBag = ms.find((m) => m.seal === v)
  if (sealBag) {
    if (x.seals.includes(v)) return [false, `Seal ${v} already checked`, 'warn']
    x.seals.push(v)
    return [true, `Seal ${v} intact on ${bagOf(sealBag)}`]
  }
  const other = MFS.find((m) => bagOf(m) === v || m.seal === v)
  if (other) return [false, `${v} belongs to ${other.trip || 'no trip'} going to ${dest(other.to)}, not this vehicle`]
  return [false, `${v} is not a bag or seal on trip ${t.id}`]
}

/* ---------- warehouse handover ---------- */
export const hov = (t) => (t.hov ??= { sc: [], id: 0, cu: 0, ok: 0 })
export const hovX = (t) => (HOVX[t.id] ??= { unx: [], disc: [], rel: null, acc: null, op: '', drv: '' })
export function hovChecks(t) {
  const os = tripOrders(t)
  const P = os.flatMap(pkgs)
  const h = hov(t)
  const x = hovX(t)
  const sc = P.filter((p) => h.sc.includes(p)).length
  const bl = os.filter((o) => o.blk)
  const ew = os.filter((o) => o.val > 50000)
  const ms = (t.mfs || []).map(gm).filter(Boolean)
  const unseal = ms.filter((m) => !m.seal)
  const qty = x.disc.filter((d) => d.ty === 'Quantity' && d.ack).length
  return [
    ['Package scans', sc === P.length || P.length - sc <= qty, sc === P.length ? `${sc} of ${P.length} scanned` : `${sc} of ${P.length} scanned · ${qty} acknowledged quantity discrepancies`],
    ['No blocked shipments', !bl.length, bl.length ? `${bl.length} blocked by WMS inventory discrepancy` : 'All clear'],
    ['Seals recorded', !!t.seal && !unseal.length, unseal.length ? `${plural(unseal.length, 'bag')} without a seal` : `Trip seal ${t.seal} · ${ms.map((m) => m.seal).join(', ')}`],
    ['E-way bills', ew.every((o) => o.ewb), ew.length ? `${ew.filter((o) => o.ewb).length} of ${ew.length} attached` : 'None needed'],
    ['Warehouse release', !!x.rel, x.rel ? `Released by ${x.rel.by}` : 'WMS must release the packages first'],
    ['Discrepancies acknowledged', x.disc.every((d) => d.ack), x.disc.length ? `${x.disc.filter((d) => d.ack).length} of ${x.disc.length} acknowledged by the warehouse` : 'None recorded'],
    ['Driver identity verified', !!h.id, h.id ? `${t.drv} · ${crewId(t)}` : 'Enter the driver crew ID shown on the licence'],
    ['Custody signed', !!h.cu, h.cu ? 'Warehouse supervisor and driver signed' : 'Both parties to sign'],
  ]
}
export function hovConfirm(t) {
  if (!hovChecks(t).every((c) => c[1])) return false
  const h = hov(t)
  h.ok = NOW()
  t.handover = h.ok
  tripOrders(t).forEach((o) => log(o, FCS[t.fc]?.name ?? t.from, `Warehouse handover to ${t.drv} (${crewId(t)}) on ${t.id} · packages reconciled`))
  bump()
  return true
}
export const pkInfo = (o, p) => {
  const h = h01(p)
  return { wt: +(o.wt / Math.max(1, o.pcs)).toFixed(2), dim: `${30 + Math.round(h * 30)}×${20 + Math.round(h * 20)}×${10 + Math.round(h * 25)} cm`, ty: o.wt > 15 ? 'Carton (heavy)' : o.wt > 3 ? 'Carton' : 'Polybag' }
}
export { zoneOf }

/* ---------- arrival ---------- */
const tripHub = (t) => t.to
// Open (once) the seal-mismatch investigation for a trip. Unloading waits until it is resolved.
export function sealInv(t, note) {
  let d = DISC.find((x) => x.trip === t.id && x.ty === 'Seal mismatch')
  if (!d) d = addDisc('Seal mismatch', tripHub(t), null, note || `Trip ${t.id}: seal read ${t.sealRead ?? 'not recorded'}, expected ${t.seal}`, { trip: t.id, code: t.sealRead ?? '' })
  bump()
  return d
}
export const sealOpen = (t) => t.sealOk === false && !DISC.some((d) => d.trip === t.id && d.ty === 'Seal mismatch' && d.st !== 'Open')
// Vehicle arrival with the trip seal read at the gate.
export function arriveAt(t, sealRead) {
  if (t.st !== 'Departed') return [false, `${t.id}: ${t.st === 'Arrived' ? 'already arrived' : 'has not departed'}`]
  const read = String(sealRead ?? '').trim().toUpperCase()
  if (!read) return [false, 'Scan or type the seal on the vehicle']
  arriveTrip(t, read)
  if (t.sealOk === false) {
    sealInv(t)
    return [false, `${t.id} arrived · SEAL MISMATCH: read ${read}, expected ${t.seal}. Investigation opened; do not unload.`]
  }
  return [true, `Vehicle ${t.veh} (${t.id}) arrived at ${dest(t.to)} · seal ${t.seal} intact · ${plural((t.mfs || []).length, 'bag')} to scan`]
}
// Bag arrival with its bag seal read.
export function bagArrive(m, sealRead, hub) {
  const read = String(sealRead ?? '').trim().toUpperCase()
  if (!read) return [false, 'Scan or type the bag seal']
  if (m.st !== 'Received') return [false, `${bagOf(m)}: vehicle not arrived yet (${m.st.toLowerCase()})`]
  if (m.bscan) return [false, `${bagOf(m)}: already scanned`, 'warn']
  m.bscan = NOW()
  m.bseal = read === m.seal
  m.bsealR = read
  if (!m.bseal) {
    addDisc('Seal mismatch', hub || m.to, fo(m.ids[0]), `Bag ${bagOf(m)}: seal read ${read}, expected ${m.seal}`, { code: read, mf: m.id })
    bump()
    return [false, `${bagOf(m)}: SEAL MISMATCH (read ${read}, expected ${m.seal}). Investigation opened; hold the bag.`]
  }
  bump()
  return [true, `Bag ${bagOf(m)} received · seal ${m.seal} verified · ${plural(m.ids.length, 'shipment')}`]
}
// Identify what was scanned at the arrival desk. Returns { kind, t | m | o } or { err }.
export function arrLookup(raw, cityOK) {
  const v = raw.trim().toUpperCase().replace(/\s+/g, ' ')
  if (!v) return null
  const vr = v.replace(/\s/g, '')
  const inScope = (t) => cityOK(STATIONS[t.to]?.city ?? t.to)
  const t = gt(v) || NETWORK.trips.find((x) => x.veh.replace(/\s/g, '') === vr && x.st === 'Departed')
  if (t) {
    if (!inScope(t)) return { err: `${t.id} is going to ${dest(t.to)}, not a hub in this scope` }
    if (t.st !== 'Departed') return { err: `${t.id}: ${t.st === 'Arrived' ? 'already arrived' : 'has not departed'}` }
    return { kind: 'trip', t }
  }
  if (/^(BG|MF)\d+$/.test(vr)) {
    const m = gm(`MF${vr.slice(2)}`)
    if (!m) return { err: `${v}: unknown bag` }
    if (!cityOK(STATIONS[m.to]?.city ?? m.to)) return { err: `${bagOf(m)} is going to ${dest(m.to)}, not this scope` }
    if (m.st !== 'Received') return { err: `${bagOf(m)}: vehicle not arrived yet (${m.st.toLowerCase()})` }
    if (m.bscan) return { err: `${bagOf(m)}: already scanned`, warn: true }
    return { kind: 'bag', m }
  }
  const o = fo(vr) || fo(vr.split('-')[0])
  if (!o) return { err: `${v}: not a trip, vehicle, bag or AWB` }
  if (!cityOK(STATIONS[o.stn].city)) return { err: `${o.awb} belongs to ${STATIONS[o.stn].name}, not this scope` }
  if (o.st !== 'INB') return { err: `${o.awb}: already ${o.st === 'DS' ? 'at station' : o.st.toLowerCase()}` }
  if (!stationReceivable(o)) return { err: `${o.awb} is at the ${dest(gt(o.trip)?.to)}; cross-dock it to ${STATIONS[o.stn].name} first` }
  return { kind: 'awb', o }
}
export function awbArrive(o) {
  inboundScan(o)
  return [true, `${o.awb}: received at ${STATIONS[o.stn].name} → sorting bay ${bayOf(o)}`]
}

/* ---------- gateway forwarding (cross-dock or sort) ---------- */
// Bags at a gateway go on a planned shuttle to their station: unopened when the bag is for one station,
// otherwise the bag is opened and its shipments re-bagged per station. DMS already holds custody.
export function gwForward(m, by = 'Hub supervisor') {
  const lh = gt(m.trip)
  const city = m.to
  const byStn = {}
  m.ids.map(fo).filter(Boolean).forEach((o) => (byStn[o.stn] ??= []).push(o))
  const stns = Object.keys(byStn)
  const dw = Math.max(1, Math.round((NOW() - (lh?.arr ?? NOW())) / 6e4))
  let L
  if (stns.length === 1) {
    m.xd = { t: NOW(), dw, from: m.trip, city }
    m.to = stns[0]
    m.direct = true
    L = [m]
  } else {
    m.deb = NOW()
    m.sorted = { t: NOW(), city, from: m.trip }
    L = stns.map((k) => {
      const b = newBag(m.fc, k, byStn[k], 'Closed')
      b.from = m.id
      return b
    })
    m.split = L.map((b) => b.id)
  }
  const trips = L.map((b) => {
    b.trip = ''
    b.st = 'Closed'
    delete b.bscan
    delete b.bseal
    const t = newTrip([b], 'Planned', { from: city, fc: '', gw: city, etd: NOW() + 30 * 60e3, eta: NOW() + 120 * 60e3 })
    t.veh = `${PLATE[city] ?? 'KA'} ${String(10 + (+t.id.replace(/\D/g, '') % 40)).padStart(2, '0')} SH ${1000 + ((+t.id.replace(/\D/g, '') * 37) % 9000)}`
    const h = hov(t)
    h.ok = NOW()
    t.handover = h.ok
    Object.assign(hovX(t), { rel: { by: `${by} (gateway, DMS custody)`, t: NOW() }, acc: { by, t: NOW() } })
    b.ids.map(fo).filter(Boolean).forEach((o) => log(o, HUBS[city]?.name ?? city, `${stns.length === 1 ? 'Cross-docked unopened' : 'Sorted at gateway'} into ${bagOf(b)} · shuttle ${t.id} to ${STATIONS[b.to].name}`))
    return t
  })
  bump()
  return trips
}

/* ---------- sorting ---------- */
export function autoRoutes(orders) {
  const out = []
  const byStn = {}
  orders.filter((o) => o.st === 'DS' && !o.drs && !o.hl).forEach((o) => (byStn[o.stn] ??= []).push(o))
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
// Why a shipment cannot go into a bag (null when it can).
export const bagBlock = (o) => (o.blk ? 'Blocked by WMS' : o.bagO ? `Already in ${bagOf(gm(o.bagO) ?? { id: o.bagO })}` : DISC.some((d) => d.o === o.id && d.st === 'Open') ? 'Open hub discrepancy' : null)
export const CHUTE_MAX = 20 // shipments per standard bag (Courier bags › Small)
export function bagChute(L) {
  const ok = L.filter((o) => o.st === 'RTD' && !bagBlock(o))
  const out = []
  for (let i = 0; i < ok.length; i += CHUTE_MAX) out.push(ok.slice(i, i + CHUTE_MAX))
  return out
}

/* ---------- trip manifest ---------- */
export const MFA = {}
export function mfaOf(t) {
  const x = (MFA[t.id] ??= { st: 'Open', ap: {}, hist: [], req: null })
  if (t.dep && !x.ap.disp) x.ap.disp = { by: 'Dispatcher (at departure)', t: t.dep }
  if (['Departed', 'Arrived'].includes(t.st) && x.st === 'Open') x.st = 'Closed'
  return x
}
export function mfRecon(t) {
  const ms = (t.mfs || []).map(gm).filter(Boolean)
  const x = SCAN[`o${t.id}`] || { bags: [] }
  const sc = ms.filter((m) => x.bags.includes(bagOf(m))).length
  return {
    exp: ms.length, sc, miss: t.dep ? ms.length - sc : 0,
    unexp: DISC.filter((d) => d.ty === 'Extra' && d.st === 'Open' && (t.mfs || []).includes(d.mf)).length, inb: ms.filter((m) => m.bscan).length,
  }
}

/* ---------- gate, yard, docks ---------- */
export const GSTEPS = ['Gate entry', 'Security check', 'Queue', 'Parking', 'Dock', 'Load or unload done', 'Exit clearance']
export const SECCK = ['Driver licence and crew ID', 'Vehicle registration and permits', 'Seal intact (inbound) or empty (outbound)', 'No unauthorised passengers', 'Fire extinguisher and PPE']
export const EXITCK = ['Gate pass issued', 'Trip or receiving documents complete', 'Seal recorded on the vehicle', 'No company assets left on board']
export const BAYS = Array.from({ length: 24 }, (_, i) => `P${String(i + 1).padStart(2, '0')}`)
export const YARD = {} // tripId → { f, dir, veh, in, sec, qt, bay, dock, dkT, ld, out }
export const DAP = [] // dock appointments
export const gStep = (y) => (!y?.in ? 0 : !y.sec ? 1 : !y.qt ? 2 : !y.bay && !y.dock ? 3 : !y.dock ? 4 : !y.ld ? 5 : !y.out ? 6 : 7)
// Yard facilities: fulfilment centres and gateway hubs.
export const facilities = (cityOK) => [...Object.keys(FCS).filter((k) => cityOK(FCS[k].city)), ...Object.keys(HUBS).filter((h) => cityOK(h))]
export function selectedFac(cityOK, scopeHub = '') {
  const L = facilities(cityOK)
  if (scopeHub && L.includes(scopeHub) && HUB_UI.seenScopeFac !== scopeHub) HUB_UI.fac = scopeHub
  HUB_UI.seenScopeFac = scopeHub
  if (!L.includes(HUB_UI.fac)) HUB_UI.fac = L[0]
  return HUB_UI.fac
}
const YH = {}
export function yardHistory(f) {
  const key = f + new Date().toDateString()
  if (YH[key]) return YH[key]
  const city = hubCity(f)
  YH[key] = Array.from({ length: 24 }, (_, i) => {
    const h = h01(f + 'yh' + i)
    const gin = day0() - (1 + Math.floor(i / 8)) * 864e5 + (6 + (i % 8) * 2) * 36e5
    const qw = 10 + h * 70
    const dw = 35 + h01(f + 'dw' + i) * 80
    return { veh: `${PLATE[city] ?? 'KA'} ${10 + Math.floor(h * 80)} ${['AB', 'CD', 'GT', 'HM'][i % 4]} ${1000 + Math.floor(h * 8999)}`, dir: i % 2 ? 'Inbound' : 'Outbound', gin, dk: gin + qw * 6e4, ld: gin + (qw + dw) * 6e4, out: gin + (qw + dw + 8 + h * 15) * 6e4 }
  })
  return YH[key]
}
// Vehicles expected at or inside a facility: FC → its planned outbound trips; gateway → inbound line-haul and planned shuttles.
export function yardList(f) {
  yardSync(f)
  const gw = !!HUBS[f]
  const out = NETWORK.trips.filter((t) => t.st === 'Planned' && (gw ? t.gw === f : t.fc === f && !t.gw)).map((t) => [t, 'Outbound'])
  const inc = gw
    ? NETWORK.trips
      .filter((t) => t.to === f && t.kind === 'Line-haul' && ((t.st === 'Departed' && t.eta - NOW() < 8 * 3600e3) || (t.st === 'Arrived' && NOW() - (t.arr || 0) < 12 * 3600e3)))
      .map((t) => [t, 'Inbound'])
    : []
  return [...out, ...inc].filter(([t]) => !YARD[t.id]?.out)
}
// Close yard entries and dock appointments whose trip has left (dispatched elsewhere) or dropped off the list.
function yardSync(f) {
  Object.entries(YARD).forEach(([id, y]) => {
    if (y.f !== f || y.out) return
    const t = gt(id)
    const gone = !t || (y.dir === 'Outbound' && t.st !== 'Planned') || (y.dir === 'Inbound' && t.st === 'Arrived' && NOW() - (t.arr || 0) >= 12 * 3600e3)
    if (!gone) return
    y.out = y.dir === 'Outbound' && t?.dep ? t.dep : NOW()
    y.auto = true
    DAP.filter((a) => a.trip === id && a.st !== 'Done').forEach((a) => (a.st = 'Done'))
  })
}
export function bookDock(f, t, kind) {
  seedDocks(f)
  const from = Math.max(NOW(), kind === 'Unloading' && t.st === 'Departed' ? t.eta : NOW())
  const dur = (kind === 'Loading' ? 75 : 60) * 60e3
  const docks = docksOf(f)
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
// Today's appointments already booked through the gate system (sample), stored as real appointments so booking respects them.
const SEEDED = {}
export function seedDocks(f) {
  const key = f + new Date().toDateString()
  if (SEEDED[key]) return
  SEEDED[key] = 1
  const ty = ['Unloading', 'Loading', 'Unloading', 'Loading', 'Cold chain', 'Returns']
  const D = docksOf(f)
  const nd = Math.min(D.length, 5)
  for (let i = 0; i < nd; i++) {
    let s = 6 + h01(f + i) * 1.5
    while (s < 21) {
      const dur = 0.8 + h01(f + i + s) * 1.8
      const g = 0.2 + h01(f + i + s + 'g') * 1.4
      const a = { id: `GS${500 + DAP.length}`, f, dock: D[i], kind: i === 3 && s < 12 ? 'Cold chain' : ty[Math.floor(h01(f + i + Math.floor(s)) * ty.length)], trip: '', sample: true, s: day0() + s * 36e5, e: day0() + (s + dur) * 36e5 }
      a.st = a.e <= NOW() ? 'Done' : a.s <= NOW() ? 'Checked in' : 'Booked'
      DAP.push(a)
      s += dur + g
    }
  }
}
export const DSBK = { Inbound: 'in', Receiving: 'in', 'Line-haul': 'in', Unloading: 'in', Outbound: 'out', Loading: 'out', 'Cold chain': 'cold', Returns: 'ret' }

/* ---------- capacity helpers ---------- */
export const stationVehiclesFree = (k) => {
  const L = FLEET.filter((f) => f.base === k && f.st === 'Active')
  const busy = new Set(NETWORK.orders.filter((o) => o.stn === k && o.st === 'OFD').map((o) => o.rider))
  return [L.filter((f) => !busy.has(f.who)).length, L.length]
}
export const crewOf = (k) => {
  const total = (RIDERS[k]?.length ?? 0) + 3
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
    o[c] = { tot, use: Math.round(tot * (0.3 + h01(k + c + 'u') * 0.5)), dmg: Math.round(tot * h01(k + c + 'd') * 0.08), min: Math.max(1, Math.round(mn * f * 0.4)), req: 0, cnt: 0, log: [] }
  })
  HINV_STORE[k] = o
  return o
}

/* ---------- stock transfers ---------- */
export const STO = NETWORK.transfers
STO.forEach((s, i) => {
  s.lines ??= [[['EL-PH-128', 120], ['EL-SW-02', 200]], [['HM-MX-750', 80], ['HM-BS-QN', 150], ['BT-SK-05', 300]], [['GR-RC-05', 400]]][i % 3].map(([sku, q]) => {
    const k = SKUS.find((x) => x.sku === sku)
    return { sku, n: k.n, q, p: k.p, w: k.w, rq: s.st === 'Received with variance' ? (sku === 'HM-BS-QN' ? q - 3 : q) : null, dmg: s.st === 'Received with variance' && sku === 'HM-BS-QN' ? 2 : 0 }
  })
  s.val = s.lines.reduce((a, l) => a + l.q * l.p, 0)
  s.wt = +s.lines.reduce((a, l) => a + l.q * l.w, 0).toFixed(1)
  s.vt ??= '24 ft'
  s.dc ??= `DC/${FCS[s.from].city}/${4100 + i}`
  if (s.st !== 'Draft') Object.assign(s, { veh: s.veh ?? `${PLATE[FCS[s.from].city] ?? 'KA'} 0${i + 1} TR ${5500 + i}`, drv: s.drv ?? 'Rajesh Yadav', seal: s.seal ?? `TS${3300000 + i}`, ewb: s.ewb ?? (s.val > 50000 ? `EWB 18120${4450 + i}` : ''), dep: s.dep ?? s.t, awb: s.awb ?? `DZ50201${i}88` })
})
export const stoPlate = (from) => PLATE[FCS[from]?.city] ?? 'KA'
export function newSTO(from, to, lines, vt) {
  const L = lines.map((l) => {
    const k = SKUS.find((s) => s.sku === l.sku)
    return { sku: k.sku, n: k.n, q: +l.q, p: k.p, w: k.w, rq: null, dmg: 0 }
  })
  const s = { id: `STO${56 + STO.length}`, from, to, lines: L, val: L.reduce((a, l) => a + l.q * l.p, 0), wt: +L.reduce((a, l) => a + l.q * l.w, 0).toFixed(1), vt, st: 'Draft', t: NOW(), units: L.reduce((a, l) => a + l.q, 0), dc: `DC/${FCS[from].city}/${4100 + STO.length}` }
  STO.push(s)
  bump()
  return s
}
export function dispatchSTO(s, p) {
  Object.assign(s, { veh: p.veh.trim().toUpperCase(), drv: p.drv.trim(), seal: p.seal.trim().toUpperCase(), ewb: s.val > 50000 ? `EWB 1812${5000 + STO.indexOf(s)}${Math.floor(Math.random() * 900 + 100)}` : '', awb: `DZ5021${STO.indexOf(s)}${Date.now() % 1000}`, dep: NOW(), eta: NOW() + 14 * 3600e3, st: 'In transit' })
  bump()
}
export function receiveSTO(s, rq, dmg, sealRead) {
  s.lines.forEach((l, i) => {
    l.rq = Math.max(0, Math.round(+rq[i] || 0))
    l.dmg = Math.min(l.rq, Math.max(0, Math.round(+dmg[i] || 0)))
  })
  s.sealRead = String(sealRead ?? '').trim().toUpperCase()
  s.sealOk = s.sealRead === String(s.seal ?? '').toUpperCase()
  const v = s.lines.some((l) => l.rq !== l.q || l.dmg)
  s.st = !s.sealOk ? 'Seal mismatch' : v ? 'Received with variance' : 'Received'
  s.arr = NOW()
  s.short = s.lines.reduce((a, l) => a + Math.max(0, l.q - l.rq) + l.dmg, 0)
  s.over = s.lines.reduce((a, l) => a + Math.max(0, l.rq - l.q), 0)
  if (!s.sealOk) addDisc('Seal mismatch', s.to, null, `Stock transfer ${s.id}: seal read ${s.sealRead || '—'}, expected ${s.seal}`, { code: s.sealRead, sto: s.id })
  bump()
}

export { newTrip, startTrip, arriveTrip }
