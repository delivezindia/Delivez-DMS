// Alerts derived from the scoped network, plus the user's actions on them (saved on this device).
// Each alert has a severity, an owner and an acknowledgement clock: if nobody acknowledges it within
// ACK_MIN it escalates on its own (Owner → Regional ops head → National control tower).
import { useCallback, useMemo, useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { CITIES, FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { CLOSED, HOUR, NETWORK, NOW, fcCity, stationCity } from '@/data/network.js'
import { systemHealth } from '@/data/integrations.js'
import { CAPS, h01 } from '@/pages/OrderToDelivery/HubOperations/services/hubOps.js'
import { inr } from '@/utils/format.js'
import { useNow } from '../components/shared.jsx'

export const SEVS = ['P1', 'P2', 'P3', 'P4']
export const SEV_LABEL = { P1: 'Critical', P2: 'High', P3: 'Medium', P4: 'Low' }
export const ACK_MIN = { P1: 10, P2: 15, P3: 60, P4: 240 } // minutes to acknowledge before the alert escalates a level
export const SEV_MIN = { P1: 30, P2: 120, P3: 360, P4: 1440 } // minutes to resolve once acknowledged
export const ESCALATION = ['Owner', 'Regional ops head', 'National control tower']
const HUB_MGR = [...Object.values(FCS).map((f) => f.name), ...Object.values(STATIONS).map((s) => s.name)].map((n) => `Hub manager · ${n}`)
export const TEAMS = [
  'Line-haul control', 'Customer care', 'Finance & COD', 'IT on-call', 'Security & loss prevention',
  ...Object.values(CITIES).map((c) => `City ops · ${c}`),
  ...HUB_MGR,
]

const KEY = 'dms_alerts'
const read = () => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY)) ?? {}
    return { state: s.state ?? {}, manual: Array.isArray(s.manual) ? s.manual : [] }
  } catch {
    return { state: {}, manual: [] }
  }
}

// Storage used now at a hub, as on Hub operations › Hub capacity.
export function hubLoad(k) {
  if (FCS[k]) {
    const n = NETWORK.orders.filter((o) => o.fc === k && ['NEW', 'RTD', 'MAN'].includes(o.st)).length + Math.round(800 + h01(k + 'st') * 900)
    return [n, CAPS.fc.store]
  }
  return [NETWORK.orders.filter((o) => o.stn === k && ['INB', 'DS', 'HOLD', 'NDR'].includes(o.st)).length, CAPS.stn.store]
}

function derive({ orders, trips, drs, transfers, stations, cityOK, scope }, now) {
  const A = []
  const add = (id, sev, title, ent, own, t, go, city = null) => A.push({ id, sev, title, ent, own, t, go, city })
  const open = (o) => !CLOSED.includes(o.st)
  const tripCity = (k) => (STATIONS[k] ? stationCity(k) : k)
  const LH = '/transport-management/line-haul-and-feeder-trips'

  orders.filter((o) => open(o) && o.sla < now).forEach((o) =>
    add(`SLA-${o.id}`, ['Same day', 'Express', 'Appointment'].includes(o.opt) ? 'P1' : 'P2', `SLA breached · ${o.opt}`, o.awb || o.id, `City ops · ${CITIES[o.city]}`, o.sla, { order: o.id }, o.city),
  )
  orders.filter((o) => ['NEW', 'RTD', 'MAN'].includes(o.st) && o.sla >= now && o.sla < now + 12 * HOUR).forEach((o) =>
    add(`RISK-${o.id}`, 'P3', 'SLA at risk: not yet on the road', o.awb || o.id, `City ops · ${CITIES[fcCity(o.fc)]}`, Math.max(o.created, o.sla - 12 * HOUR), { order: o.id }, fcCity(o.fc)),
  )
  trips.filter((t) => t.st === 'Departed' && t.eta < now).forEach((t) =>
    add(`TRIP-${t.id}`, 'P2', 'Trip delayed past ETA', `${t.id} ${t.from}→${t.to}`, 'Line-haul control', t.eta, { to: LH }, tripCity(t.to)),
  )
  trips.filter((t) => t.sealOk === false && t.sealRev?.d !== 'Load accepted').forEach((t) =>
    add(`SEAL-${t.id}`, 'P1', 'Seal mismatch on arrival', `${t.id} · ${t.veh}`, 'Security & loss prevention', t.arr ?? NOW, { to: LH }, tripCity(t.to)),
  )
  stations.forEach((k) => {
    const n = orders.filter((o) => o.stn === k && ['INB', 'DS'].includes(o.st)).length
    if (n >= 3) add(`BKL-${k}`, n >= 6 ? 'P2' : 'P3', `Station backlog: ${n} shipments not out`, STATIONS[k].name, `City ops · ${CITIES[stationCity(k)]}`, NOW - 2 * HOUR, { to: '/lastmile-dispatch/dispatch-workspace' }, stationCity(k))
  })
  // Hub capacity: over 90% of storage raises a High alert to the hub manager.
  const fcs = Object.keys(FCS).filter((k) => (scope.hub ? k === scope.hub : cityOK(FCS[k].city)))
  ;[...fcs, ...stations].forEach((k) => {
    const [n, cap] = hubLoad(k)
    const u = Math.round((n / cap) * 100)
    const name = FCS[k]?.name ?? STATIONS[k].name
    if (u > 90) add(`HCAP-${k}`, u >= 100 ? 'P1' : 'P2', `Hub over 90% capacity (${u}%)`, `${name} · ${n} of ${cap}`, `Hub manager · ${name}`, NOW, { to: '/hub-operations/hub-capacity' }, FCS[k]?.city ?? stationCity(k))
  })
  drs.filter((d) => d.st === 'Closed' && d.cash < d.cashExp && !d.cashWo).forEach((d) =>
    add(`CASH-${d.id}`, 'P2', `COD cash short ${inr(d.cashExp - d.cash)}`, `${d.id} · ${d.rider}`, 'Finance & COD', d.ct || NOW, { to: '/cod-finance/crew-cash-custody' }, stationCity(d.stn)),
  )
  orders.filter((o) => o.st === 'NDR').forEach((o) =>
    o.att >= 2
      ? add(`NDR-${o.id}`, 'P3', `${o.att} failed attempts`, o.awb, 'Customer care', o.ndr?.t ?? NOW, { order: o.id }, o.city)
      : add(`NDR1-${o.id}`, 'P4', `Failed delivery: ${o.ndr?.r ?? 'reason not recorded'}`, o.awb, 'Customer care', o.ndr?.t ?? NOW, { order: o.id }, o.city),
  )
  transfers.filter((x) => x.st === 'Received with variance' && !x.wo).forEach((x) =>
    add(`STO-${x.id}`, 'P3', `Transfer received short${x.short ? ` · ${x.short} units` : ''}`, `${x.id} · ${x.from} → ${x.to}`, 'Finance & COD', x.arr ?? NOW, { to: '/hub-operations/stock-transfers' }, fcCity(x.to)),
  )
  systemHealth().filter((h) => h.status !== 'Operational').forEach((h) =>
    add(`SYS-${h.name}`, h.status === 'Down' ? 'P1' : 'P2', `${h.name} ${h.status.toLowerCase()}`, `${h.ms} ms response`, 'IT on-call', NOW - 40 * 60e3, { to: '/integrations/monitoring-centre' }),
  )
  return A
}

/**
 * Effective state of one alert at time `now`.
 * - Not acknowledged: escalates one level every ACK_MIN (from when it started, or from the last manual escalation);
 *   `due` is the next escalation, and it is overdue once the first acknowledgement window has passed.
 * - Acknowledged / in progress: escalation stops; `due` is the resolution target SEV_MIN after acknowledgement.
 */
function effective(a, s, now) {
  const ackMs = ACK_MIN[a.sev] * 60e3
  const st = s.st || 'New'
  const base = s.et || a.t || NOW
  if (st === 'New') {
    const auto = Math.max(0, Math.floor((now - base) / ackMs))
    const lvl = Math.min(2, (s.lvl || 0) + auto)
    return { st, lvl, auto: auto > 0, due: base + (auto + 1) * ackMs, overdue: now > base + ackMs }
  }
  const due = Math.max(s.at || base, s.et || 0) + SEV_MIN[a.sev] * 60e3
  return { st, lvl: s.lvl || 0, auto: false, due, overdue: st !== 'Resolved' && now > due }
}

export function useAlerts() {
  const net = useNetwork()
  const now = useNow(30e3)
  const [store, setStore] = useState(read)

  const save = useCallback((fn) => {
    setStore((prev) => {
      const next = fn(prev)
      localStorage.setItem(KEY, JSON.stringify(next))
      return next
    })
  }, [])

  const alerts = useMemo(() => {
    const manual = store.manual.filter((a) => !a.city || net.cityOK(a.city))
    return [...derive(net, now), ...manual]
      .filter((a) => SEV_LABEL[a.sev])
      .map((a) => {
        const s = store.state[a.id] ?? {}
        return { ...a, own: s.own || a.own, note: s.note || '', rt: s.rt, at: s.at, by: s.by, ...effective(a, s, now) }
      })
      .sort((x, y) => (x.st === 'Resolved') - (y.st === 'Resolved') || x.sev.localeCompare(y.sev) || x.due - y.due)
  }, [net, store, now])

  const update = useCallback((id, patch) => save((p) => ({ ...p, state: { ...p.state, [id]: { ...p.state[id], ...patch } } })), [save])
  // Acknowledging freezes the level reached so far and starts the resolution clock.
  const ack = useCallback((a, by) => update(a.id, { st: 'Acknowledged', at: Date.now(), by, lvl: a.lvl }), [update])
  // Manual escalation: one level up and the acknowledgement clock restarts for the new owner level. Status is unchanged.
  const escalate = useCallback((a) => update(a.id, { lvl: Math.min(2, a.lvl + 1), et: Date.now() }), [update])
  const raise = useCallback((a) => save((p) => ({ ...p, manual: [...p.manual, { ...a, id: `MAN-${Date.now()}`, t: Date.now(), go: null }] })), [save])

  return { alerts, update, ack, escalate, raise, now }
}
