// Alerts derived from the scoped network, plus the user's actions on them (saved on this device).
import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { CITIES, STATIONS } from '@/config/scope.js'
import { CLOSED, HOUR, stationCity, fcCity } from '@/data/network.js'
import { inr } from '@/utils/format.js'
import { useNow } from '../components/shared.jsx'

export const SEVS = ['P1', 'P2', 'P3', 'P4']
export const SEV_MIN = { P1: 30, P2: 120, P3: 360, P4: 1440 } // minutes to the escalation deadline
export const STATUSES = ['Open', 'Acknowledged', 'In progress', 'Resolved']
export const ESCALATION = ['Owner', 'Regional ops head', 'National control tower']
export const TEAMS = ['Line-haul control', 'Customer care', 'Finance & COD', 'IT on-call', 'Security & loss prevention', ...Object.values(CITIES).map((c) => `City ops · ${c}`)]

// One store for every screen that shows alerts (alert centre and war room stay in step).
const KEY = 'dms_alerts'
const read = () => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY))
    return { state: s?.state && typeof s.state === 'object' ? s.state : {}, manual: Array.isArray(s?.manual) ? s.manual.filter((a) => a && SEV_MIN[a.sev] && a.title) : [] }
  } catch {
    return { state: {}, manual: [] }
  }
}
let store = read()
const subs = new Set()
const subscribe = (f) => (subs.add(f), () => subs.delete(f))
const save = (fn) => {
  store = fn(store)
  localStorage.setItem(KEY, JSON.stringify(store))
  subs.forEach((f) => f())
}

// Service health the alert centre watches (the artifact's fixed demo list; only degraded services raise an alert).
const HEALTH = [['OMS order feed', 'Operational', 120], ['WMS order feed', 'Operational', 95], ['AWB & label service', 'Operational', 60], ['Tracking API', 'Operational', 140], ['SMS / WhatsApp gateway', 'Degraded', 2400], ['UPI COD collections', 'Operational', 310]]

function derive({ orders, trips, drs, transfers }, now) {
  const A = []
  const add = (id, sev, title, ent, own, t, go) => A.push({ id, sev, title, ent, own, t, go })
  const open = (o) => !CLOSED.includes(o.st)

  orders.filter((o) => open(o) && o.sla < now).forEach((o) =>
    add(`SLA-${o.id}`, ['Same day', 'Express', 'Appointment'].includes(o.opt) ? 'P1' : 'P2', `SLA breached · ${o.opt}`, o.awb || o.id, `City ops · ${CITIES[o.city]}`, o.sla, { order: o.id }),
  )
  orders.filter((o) => ['NEW', 'RTD', 'MAN'].includes(o.st) && o.sla >= now && o.sla < now + 12 * HOUR).forEach((o) =>
    add(`RISK-${o.id}`, 'P3', 'SLA at risk: not yet on the road', o.awb || o.id, `City ops · ${CITIES[fcCity(o.fc)]}`, now - HOUR, { order: o.id }),
  )
  trips.filter((t) => t.st === 'Departed' && t.eta < now).forEach((t) =>
    add(`TRIP-${t.id}`, 'P2', 'Trip delayed past ETA', `${t.id} ${t.from}→${t.to}`, 'Line-haul control', t.eta, { to: '/transport-management/line-haul-and-feeder-trips' }),
  )
  trips.filter((t) => t.sealOk === false).forEach((t) =>
    add(`SEAL-${t.id}`, 'P1', 'Seal mismatch on arrival', `${t.id} · ${t.veh}`, 'Security & loss prevention', t.arr, { to: '/transport-management/line-haul-and-feeder-trips' }),
  )
  // Every station in the network is checked against the scoped orders (a Bengaluru FC feeds stations in other cities).
  Object.keys(STATIONS).forEach((k) => {
    const n = orders.filter((o) => o.stn === k && ['INB', 'DS'].includes(o.st)).length
    if (n >= 3) add(`BKL-${k}`, n >= 6 ? 'P2' : 'P3', `Station backlog: ${n} shipments not out`, STATIONS[k].name, `City ops · ${CITIES[stationCity(k)]}`, now - 2 * HOUR, { to: '/lastmile-dispatch/manual-dispatch' })
  })
  drs.filter((d) => d.st === 'Closed' && d.cash < d.cashExp).forEach((d) =>
    add(`CASH-${d.id}`, 'P2', `COD cash short ${inr(d.cashExp - d.cash)}`, `${d.id} · ${d.rider}`, 'Finance & COD', d.ct, { to: '/lastmile-dispatch/manual-dispatch' }),
  )
  orders.filter((o) => o.st === 'NDR').forEach((o) => {
    if (o.att >= 2) add(`NDR-${o.id}`, 'P3', `${o.att} failed attempts`, o.awb, 'Customer care', o.ndr?.t ?? now, { to: '/exceptions-ndr/failed-deliveries' })
    else add(`NDR1-${o.id}`, 'P4', `Failed delivery: ${o.ndr?.r ?? 'reason not recorded'}`, o.awb, 'Customer care', o.ndr?.t ?? now, { to: '/exceptions-ndr/failed-deliveries' })
  })
  transfers.filter((x) => x.st === 'Received with variance').forEach((x) =>
    add(`STO-${x.id}`, 'P3', 'Transfer received short', x.id, 'Finance & COD', x.arr, { to: '/hub-operations/stock-transfers' }),
  )
  HEALTH.filter((h) => h[1] !== 'Operational').forEach(([name, , ms]) =>
    add(`SYS-${name}`, 'P2', `${name} degraded`, `${ms} ms response`, 'IT on-call', now - 40 * 60e3, null),
  )
  return A
}

export function useAlerts() {
  const net = useNetwork()
  const now = useNow(30e3)
  const st = useSyncExternalStore(subscribe, () => store, () => store)

  const alerts = useMemo(() => {
    const all = [...derive(net, now), ...st.manual]
    return all
      .map((a) => {
        const s = st.state[a.id] ?? {}
        const base = s.et || a.t || now
        return { ...a, own: s.own || a.own, st: STATUSES.includes(s.st) ? s.st : 'Open', lvl: s.lvl || 0, note: s.note || '', at: s.at, rt: s.rt, due: base + SEV_MIN[a.sev] * 60e3 }
      })
      .sort((x, y) => (x.st === 'Resolved') - (y.st === 'Resolved') || x.sev.localeCompare(y.sev) || x.due - y.due)
  }, [net, st, now])

  const update = useCallback((id, patch) => save((p) => ({ ...p, state: { ...p.state, [id]: { ...p.state[id], ...patch } } })), [])
  const raise = useCallback((a) => save((p) => ({ ...p, manual: [...p.manual, { ...a, id: `MAN-${Date.now()}`, t: Date.now(), go: null }] })), [])

  // Deadlines are checked against the moment of rendering, so an alert whose deadline is "now" already counts as overdue.
  return { alerts, update, raise, now: Date.now() }
}
