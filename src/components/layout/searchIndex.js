// Universal search over the live dummy data (not a fixed list): shipments, bags / manifests, trips,
// run sheets, pickups, hubs and every menu page. Each hit opens the exact record or screen.
import { ALL_MODULES } from '@/config/modules.js'
import { CITIES, FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, NETWORK, ST } from '@/data/network.js'
import { MFS, bagOf } from '@/data/hub.js'
import { PICKUPS } from '@/data/pickups.js'
import { BAG_UI } from '@/pages/OrderToDelivery/CourierBags/services/bags.js'
import { HUB_UI } from '@/pages/OrderToDelivery/HubOperations/services/hubOps.js'
import { TM_UI } from '@/pages/OrderToDelivery/TransportManagement/services/transport.js'

export const TYPES = ['Shipment', 'Bag', 'Trip', 'Run sheet', 'Pickup', 'Hub', 'Page']
const PER_TYPE = 6
const MAX = 18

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

function* records() {
  for (const o of NETWORK.orders) {
    yield {
      type: 'Shipment',
      key: `o:${o.id}`,
      title: `${o.awb || o.id} · ${o.cust}`,
      sub: `${ST[o.st]?.[0] ?? o.st} · ${o.id} · ${deliveryId(o)} · ${o.ref} · ${place(o.stn)} · PIN ${o.pin}`,
      go: `/delivery-management/all-deliveries/${encodeURIComponent(o.id)}`,
      match: { codes: [o.awb, o.id, deliveryId(o), o.ref, o.inv, o.pin], texts: [o.cust, o.item], phone: o.phone },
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

/** Best matches for `q`, grouped by type in TYPES order (at most PER_TYPE each, MAX in all). */
export function search(q, canOpen = () => true) {
  if (q.trim().length < 2) return []
  const hits = []
  for (const r of records()) {
    if (!canOpen(r.go.split('/')[1])) continue
    const s = score(q, r.match)
    if (s) hits.push({ ...r, s })
  }
  hits.sort((a, b) => b.s - a.s || a.title.localeCompare(b.title))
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
