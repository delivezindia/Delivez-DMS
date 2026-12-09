// Alerts derived from the scoped network, plus the user's actions on them (saved on this device).
import { useCallback, useMemo, useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { CITIES, STATIONS } from '@/config/scope.js'
import { NOW, HOUR, stationCity, fcCity } from '@/data/network.js'
import { systemHealth } from '@/data/integrations.js'
import { inr } from '@/utils/format.js'

export const SEV_MIN = { P1: 30, P2: 120, P3: 360, P4: 1440 } // minutes to escalation
export const ESCALATION = ['Owner', 'Regional ops head', 'National control tower']
export const TEAMS = ['Line-haul control', 'Customer care', 'Finance & COD', 'IT on-call', 'Security & loss prevention', ...Object.values(CITIES).map((c) => `City ops · ${c}`)]

const KEY = 'dms_alerts'
const read = () => {
  try {
    return { state: {}, manual: [], ...JSON.parse(localStorage.getItem(KEY)) }
  } catch {
    return { state: {}, manual: [] }
  }
}

function derive({ orders, trips, drs, transfers, stations }) {
  const A = []
  const add = (id, sev, title, ent, own, t, go) => A.push({ id, sev, title, ent, own, t, go })
  const open = (o) => !['DEL', 'RTO'].includes(o.st)

  orders.filter((o) => open(o) && o.sla < NOW).forEach((o) =>
    add(`SLA-${o.id}`, ['Same day', 'Express', 'Appointment'].includes(o.opt) ? 'P1' : 'P2', `SLA breached · ${o.opt}`, o.awb || o.id, `City ops · ${CITIES[o.city]}`, o.sla, { order: o.id }),
  )
  orders.filter((o) => ['NEW', 'RTD', 'MAN'].includes(o.st) && o.sla >= NOW && o.sla < NOW + 12 * HOUR).forEach((o) =>
    add(`RISK-${o.id}`, 'P3', 'SLA at risk: not yet on the road', o.awb || o.id, `City ops · ${CITIES[fcCity(o.fc)]}`, NOW - HOUR, { order: o.id }),
  )
  trips.filter((t) => t.st === 'Departed' && t.eta < NOW).forEach((t) =>
    add(`TRIP-${t.id}`, 'P2', 'Trip delayed past ETA', `${t.id} ${t.from}→${t.to}`, 'Line-haul control', t.eta, { to: '/transport-management' }),
  )
  trips.filter((t) => t.sealOk === false).forEach((t) =>
    add(`SEAL-${t.id}`, 'P1', 'Seal mismatch on arrival', `${t.id} · ${t.veh}`, 'Security & loss prevention', t.arr, { to: '/transport-management' }),
  )
  stations.forEach((k) => {
    const n = orders.filter((o) => o.stn === k && ['INB', 'DS'].includes(o.st)).length
    if (n >= 3) add(`BKL-${k}`, n >= 6 ? 'P2' : 'P3', `Station backlog: ${n} shipments not out`, STATIONS[k].name, `City ops · ${CITIES[stationCity(k)]}`, NOW - 2 * HOUR, { to: '/lastmile-dispatch' })
  })
  drs.filter((d) => d.st === 'Closed' && d.cash < d.cashExp).forEach((d) =>
    add(`CASH-${d.id}`, 'P2', `COD cash short ${inr(d.cashExp - d.cash)}`, `${d.id} · ${d.rider}`, 'Finance & COD', d.ct, { to: '/cod-finance' }),
  )
  orders.filter((o) => o.st === 'NDR').forEach((o) =>
    o.att >= 2
      ? add(`NDR-${o.id}`, 'P3', `${o.att} failed attempts`, o.awb, 'Customer care', o.ndr.t, { order: o.id })
      : add(`NDR1-${o.id}`, 'P4', `Failed delivery: ${o.ndr.r}`, o.awb, 'Customer care', o.ndr.t, { order: o.id }),
  )
  transfers.filter((x) => x.st === 'Received with variance').forEach((x) =>
    add(`STO-${x.id}`, 'P3', 'Transfer received short', x.id, 'Finance & COD', x.arr, { to: '/hub-operations' }),
  )
  systemHealth().filter((h) => h.status !== 'Operational').forEach((h) =>
    add(`SYS-${h.name}`, 'P2', `${h.name} degraded`, `${h.ms} ms response`, 'IT on-call', NOW - 40 * 60e3, null),
  )
  return A
}

export function useAlerts() {
  const net = useNetwork()
  const [store, setStore] = useState(read)

  const save = useCallback((fn) => {
    setStore((prev) => {
      const next = fn(prev)
      localStorage.setItem(KEY, JSON.stringify(next))
      return next
    })
  }, [])

  const alerts = useMemo(() => {
    const all = [...derive(net), ...store.manual]
    return all
      .map((a) => {
        const s = store.state[a.id] ?? {}
        const base = s.et || a.t || NOW
        return { ...a, own: s.own || a.own, st: s.st || 'Open', lvl: s.lvl || 0, note: s.note || '', rt: s.rt, due: base + SEV_MIN[a.sev] * 60e3 }
      })
      .sort((x, y) => (x.st === 'Resolved') - (y.st === 'Resolved') || x.sev.localeCompare(y.sev) || x.due - y.due)
  }, [net, store])

  const update = useCallback((id, patch) => save((p) => ({ ...p, state: { ...p.state, [id]: { ...p.state[id], ...patch } } })), [save])
  const raise = useCallback((a) => save((p) => ({ ...p, manual: [...p.manual, { ...a, id: `MAN-${Date.now()}`, t: Date.now(), go: null }] })), [save])

  return { alerts, update, raise }
}
