// Universal search over the live dummy data (not a fixed list): shipments, WMS fulfilment IDs, bags /
// manifests, trips, run sheets, pickups, merchants, vehicles, crew, exceptions, returns, stock transfers,
// hubs and every menu page. Each hit opens the exact record or screen.
import { ALL_MODULES } from '@/config/modules.js'
import { CITIES, FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, NETWORK, ST } from '@/data/network.js'
import { MFS, bagOf, fo } from '@/data/hub.js'
import { FLEET, FLEET_UI } from '@/data/fleet.js'
import { MER, PICKUPS } from '@/data/pickups.js'
import { BAG_UI } from '@/pages/OrderToDelivery/CourierBags/services/bags.js'
import { HUB_UI } from '@/pages/OrderToDelivery/HubOperations/services/hubOps.js'
import { TM_UI } from '@/pages/OrderToDelivery/TransportManagement/services/transport.js'

// Services with heavy imports load after start-up so the header does not create an import cycle.
const LZ = {}
// resolves once crew and exception cases are searchable (re-run a search made before that)
export const searchReady = Promise.all([
  import('@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js').then((m) => (LZ.crew = m.crew)),
  import('@/pages/WorkforceFleet/CrewManagement/services/crew.js').then((m) => (LZ.CR_UI = m.CR_UI)),
  import('@/pages/OrderToDelivery/ExceptionsNdr/services/exceptions.js').then((m) => (LZ.ex = m)),
])

export const TYPES = ['Shipment', 'WMS fulfilment', 'Bag', 'Trip', 'Run sheet', 'Pickup', 'Merchant', 'Vehicle', 'Crew', 'Exception', 'Return', 'Transfer', 'Hub', 'Page']
// Group headings (dropdown and the full results page).
export const GROUP = { Shipment: 'Shipments', 'WMS fulfilment': 'WMS fulfilment', Bag: 'Bags & manifests', Trip: 'Trips', 'Run sheet': 'Run sheets', Pickup: 'Pickups', Merchant: 'Merchants', Vehicle: 'Vehicles', Crew: 'Crew', Exception: 'Exceptions', Return: 'Returns', Transfer: 'Stock transfers', Hub: 'Hubs', Page: 'Menu pages' }
const PER_TYPE = 6
const MAX = 18
const ALL = 400 // full results page

const low = (s) => String(s ?? '').toLowerCase()
const compact = (s) => low(s).replace(/[\s\-/·.,]+/g, '')
const digits = (s) => String(s ?? '').replace(/\D/g, '')
// same as deliveryColumns.deliveryId (kept local so the header does not pull the page's column file)
const deliveryId = (o) => `DL${o.id.replace(/\D/g, '').padStart(7, '0').slice(-7)}`
const place = (k) => STATIONS[k]?.name ?? FCS[k]?.name ?? HUBS[k]?.name ?? k
const cityOf = (k) => STATIONS[k]?.city ?? FCS[k]?.city ?? (HUBS[k] ? k : '')

/**
 * Score one record against the query: 100 exact code, 80 code prefix, 60 code contains,
 * 40 word prefix in a text field, 20 text contains. `codes` are IDs (matched without spaces),
 * `texts` are names / places, `phone` matches on 4+ digits.
 */
function score(q, { codes = [], texts = [], phone }) {
  const qc = compact(q)
  const ql = low(q).trim()
  let best = 0
  for (const c of codes) {
    const cc = compact(c)
    if (!cc) continue
    if (cc === qc) return 100
    if (cc.startsWith(qc)) best = Math.max(best, 80)
    else if (qc.length >= 3 && cc.includes(qc)) best = Math.max(best, 60)
  }
  const qd = digits(q)
  if (phone && qd.length >= 4 && qd.length === qc.replace(/^\+/, '').length && digits(phone).includes(qd)) best = Math.max(best, 70)
  for (const t of texts) {
    const tl = low(t)
    if (!tl) continue
    if (tl === ql) best = Math.max(best, 90)
    else if (tl.startsWith(ql) || tl.includes(` ${ql}`)) best = Math.max(best, 40)
    else if (ql.length >= 3 && tl.includes(ql)) best = Math.max(best, 20)
  }
  return best
}

// pv: what the signed-in role may see (usePriv): nm(o) = name as shown, ph(o) = phone visible. Hidden fields are
// neither shown nor searchable, so a masked name or phone cannot be found by typing it.
const PV_ALL = { nm: (o) => o.cust, ph: () => true }
function* records(pv = PV_ALL) {
  for (const o of NETWORK.orders) {
    yield {
      type: 'Shipment',
      key: `o:${o.id}`,
      title: `${o.awb || o.id} · ${pv.nm(o)}`,
      sub: `${ST[o.st]?.[0] ?? o.st} · ${o.id} · ${deliveryId(o)} · ${o.ref} · ${place(o.stn)} · PIN ${o.pin}`,
      go: `/delivery-management/all-deliveries/${encodeURIComponent(o.id)}`,
      match: { codes: [o.awb, o.id, deliveryId(o), o.ref, o.inv, o.pin], texts: [pv.nm(o) === o.cust ? o.cust : '', o.item], phone: pv.ph(o) ? o.phone : '' },
    }
  }
  for (const o of NETWORK.orders) {
    const ff = `FF-${o.id.slice(-6)}`
    yield {
      type: 'WMS fulfilment',
      key: `f:${o.id}`,
      title: ff,
      sub: `${o.awb || o.id} · ${ST[o.st]?.[0] ?? o.st} · ${place(o.fc)}`,
      go: `/delivery-management/all-deliveries/${encodeURIComponent(o.id)}`,
      match: { codes: [ff] },
    }
  }
  for (const m of MFS) {
    yield {
      type: 'Bag',
      key: `m:${m.id}`,
      title: `${m.id} · ${bagOf(m)}`,
      sub: `${place(m.fc)} → ${place(m.to)} · ${m.ids.length} shipments · seal ${m.seal} · ${m.st}`,
      go: '/courier-bags/bag-dashboard',
      city: cityOf(m.fc),
      prep: () => (BAG_UI.sel = m.id),
      match: { codes: [m.id, bagOf(m), m.seal, m.trip] },
    }
  }
  for (const t of NETWORK.trips) {
    yield {
      type: 'Trip',
      key: `t:${t.id}`,
      title: `${t.id} · ${t.veh}`,
      sub: `${t.kind} · ${place(t.from)} → ${place(t.to)} · ${t.vt} · ${t.drv} · ${t.st}`,
      city: cityOf(t.from),
      // this page lists line-haul and feeder trips in every state; open it on the trip's own tab
      go: '/transport-management/line-haul-and-feeder-trips',
      prep: () => (TM_UI.lhTab = t.st),
      match: { codes: [t.id, t.veh, t.seal], texts: [t.drv] },
    }
  }
  for (const d of NETWORK.drs) {
    yield {
      type: 'Run sheet',
      key: `d:${d.id}`,
      title: `${d.id} · ${d.rider}`,
      sub: `${place(d.stn)} · ${d.ids.length} shipments · ${d.st}`,
      city: cityOf(d.stn),
      go: d.st === 'Open' ? '/lastmile-dispatch/riders-on-run' : '/cod-finance/crew-cash-custody',
      match: { codes: [d.id], texts: [d.rider] },
    }
  }
  for (const p of PICKUPS) {
    yield {
      type: 'Pickup',
      key: `p:${p.id}`,
      title: `${p.id} · ${p.mer}`,
      sub: `${place(p.stn)} · ${p.pk} parcels · ${p.st}`,
      go: `/pickup-management/${{ Picked: 'first-mile-collection', Failed: 'failed-pickups', Cancelled: 'pickup-dashboard' }[p.st] ?? 'pickup-requests'}`,
      city: cityOf(p.stn),
      match: { codes: [p.id], texts: [p.mer] },
    }
  }
  for (const [i, m] of MER.entries()) {
    const id = `MER-${1001 + i}`
    yield {
      type: 'Merchant',
      key: `mer:${id}`,
      title: `${id} · ${m}`,
      sub: 'Merchant account',
      go: '/pickup-management/merchant-readiness',
      match: { codes: [id], texts: [m] },
    }
  }
  for (const f of FLEET) {
    yield {
      type: 'Vehicle',
      key: `v:${f.id}`,
      title: f.id,
      sub: `${f.t} · ${place(f.base)}${f.who ? ` · ${f.who}` : ''} · ${f.st}`,
      go: '/fleet-management/vehicle-details',
      city: cityOf(f.base),
      prep: () => Object.assign(FLEET_UI, { vd: f.id, vdT: 'Overview' }),
      match: { codes: [f.id] },
    }
  }
  for (const c of LZ.crew?.() ?? []) {
    yield {
      type: 'Crew',
      key: `c:${c.id}`,
      title: `${c.id} · ${c.n}`,
      sub: `${c.r} · ${place(c.stn)}`,
      go: '/crew-management/crew-profile',
      city: cityOf(c.stn),
      prep: () => LZ.CR_UI && Object.assign(LZ.CR_UI, { p: c.id, tab: 'Overview' }),
      match: { codes: [c.id], texts: [c.n] },
    }
  }
  if (LZ.ex) {
    LZ.ex.excSync() // cases are opened lazily from NDRs and hub discrepancies, as on the exception screens
    for (const x of LZ.ex.EXC) {
      const o = fo(x.o)
      yield {
        type: 'Exception',
        key: `x:${x.id}`,
        title: `${x.id} · ${x.type}`,
        sub: `${o?.awb || x.o} · ${x.st}`,
        go: `/exceptions-ndr/exception-cases/${encodeURIComponent(x.id)}`,
        city: o ? cityOf(o.stn) : '',
        match: { codes: [x.id] },
      }
    }
  }
  for (const r of NETWORK.returns) {
    yield {
      type: 'Return',
      key: `r:${r.id}`,
      title: `${r.id} · ${r.type}`,
      sub: `${pv.nm({ ...fo(r.ord), cust: r.cust })} · ${r.st}`,
      go: `/delivery-management/labels-and-documents?doc=rev&id=${encodeURIComponent(r.id)}`,
      city: cityOf(r.stn),
      match: { codes: [r.id, r.rawb, r.ord] },
    }
  }
  for (const x of NETWORK.transfers) {
    yield {
      type: 'Transfer',
      key: `sto:${x.id}`,
      title: x.id,
      sub: `${place(x.from)} → ${place(x.to)} · ${x.st}`,
      go: '/hub-operations/stock-transfers',
      city: cityOf(x.from),
      match: { codes: [x.id] },
    }
  }
  const hubs = [...Object.keys(FCS), ...Object.keys(HUBS), ...Object.keys(STATIONS)]
  for (const k of hubs) {
    const kind = STATIONS[k] ? 'Delivery station' : FCS[k] ? 'Fulfilment centre' : 'Gateway hub'
    yield {
      type: 'Hub',
      key: `h:${k}`,
      title: place(k),
      sub: `${kind} · ${k} · ${CITIES[cityOf(k)] ?? cityOf(k)}${STATIONS[k] ? ` · PIN ${STATIONS[k].pins.join(', ')}` : ''}`,
      go: '/hub-operations/hub-dashboard',
      city: cityOf(k),
      prep: () => (HUB_UI.hub = k),
      match: { codes: [k, ...(STATIONS[k]?.pins ?? [])], texts: [place(k), STATIONS[k]?.area] },
    }
  }
  for (const m of ALL_MODULES) {
    for (const s of m.subs) {
      yield {
        type: 'Page',
        key: `s:${s.path}`,
        title: s.name,
        sub: `${m.groupName} › ${m.name}`,
        go: s.path,
        match: { texts: [s.name, m.name, `${m.name} ${s.name}`] },
      }
    }
  }
}

/**
 * Best matches for `q`, grouped by type in TYPES order (at most PER_TYPE each, MAX in all).
 * `all`: every match (up to ALL), for the full results page.
 */
export function search(q, canOpen = () => true, all = false, pv = PV_ALL) {
  if (q.trim().length < 2) return []
  const hits = []
  for (const r of records(pv)) {
    if (!canOpen(r.go.split('/')[1])) continue
    const s = score(q, r.match)
    if (s) hits.push({ ...r, s })
  }
  hits.sort((a, b) => b.s - a.s || a.title.localeCompare(b.title))
  if (all) return TYPES.flatMap((t) => hits.filter((h) => h.type === t)).slice(0, ALL)
  const out = []
  // one kind of hit only (e.g. "dashboard" → pages): show up to MAX of it, not just PER_TYPE
  const cap = new Set(hits.map((h) => h.type)).size === 1 ? MAX : PER_TYPE
  for (const t of TYPES) out.push(...hits.filter((h) => h.type === t).slice(0, cap))
  // keep groups in TYPES order but trim the weakest when over MAX
  if (out.length > MAX) {
    const keep = new Set([...out].sort((a, b) => b.s - a.s).slice(0, MAX))
    return out.filter((h) => keep.has(h))
  }
  return out
}
