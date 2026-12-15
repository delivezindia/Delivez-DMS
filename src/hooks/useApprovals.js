// Notifications, approvals and tasks for the current scope: one source for the header inboxes (approval,
// task and notification panels) and for Control Tower › Notifications & approvals.
// Approval decisions are kept on this device; approving an RTO approval returns the shipment to origin.
import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { HOUR } from '@/data/network.js'
import { MFS } from '@/data/hub.js'
import { inr } from '@/utils/format.js'

/* ---------- decisions and read state (shared by every component, saved on this device) ---------- */
const KEY = 'dms_approvals'
const SEEN_KEY = 'dms_notif_seen'
const load = () => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY))
    return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x?.d)) : {}
  } catch {
    return {}
  }
}
let decisions = load()
let seen = +localStorage.getItem(SEEN_KEY) || 0
let ver = 0
const subs = new Set()
const emit = () => {
  ver++
  subs.forEach((f) => f())
}
const subscribe = (f) => {
  subs.add(f)
  return () => subs.delete(f)
}
const useInboxVersion = () => useSyncExternalStore(subscribe, () => ver, () => ver)

/* ---------- what can be decided ---------- */
// Each approval: id (decision key), ref (the record), kind, t, text, to (where to look), order.
function approvalsOf({ orders, trips, drs, returns, transfers }) {
  const L = []
  trips
    .filter((t) => t.sealOk === false)
    .forEach((t) => L.push({ id: `SEAL:${t.id}`, ref: t.id, kind: 'Seal exception', t: t.arr, text: `${t.id} arrived at ${t.to} with seal ${t.sealIn || '?'} instead of ${t.seal}`, to: '/transport-management/line-haul-and-feeder-trips' }))
  transfers
    .filter((x) => x.st === 'Received with variance')
    .forEach((x) => L.push({ id: `STO:${x.id}`, ref: x.id, kind: 'Transfer write-off', t: x.arr, text: `${x.id}: write off ${x.short ?? 0} units short or damaged (${x.from} → ${x.to})`, to: '/hub-operations/stock-transfers' }))
  drs
    .filter((d) => d.st === 'Closed' && d.cash < d.cashExp)
    .forEach((d) => L.push({ id: `CASH:${d.id}`, ref: d.id, kind: 'COD cash short', t: d.ct, text: `${d.id} · ${d.rider} deposited ${inr(d.cash)} of ${inr(d.cashExp)}`, to: '/lastmile-dispatch/manual-dispatch' }))
  orders
    .filter((o) => o.st === 'NDR' && o.att >= 2)
    .forEach((o) =>
      L.push({ id: `RTO:${o.id}:${o.att}`, ref: o.awb || o.id, kind: 'RTO approval', t: o.ndr?.t, text: `${o.awb}: ${o.att} failed attempts (${o.ndr?.r ?? '—'}). Approve return to origin?`, to: '/exceptions-ndr/failed-deliveries', order: o.id, ent: o }),
    )
  returns
    .filter((r) => r.st === 'QC failed')
    .forEach((r) => L.push({ id: `QC:${r.id}`, ref: r.id, kind: 'Refund rejection', t: r.t, text: `${r.id}: doorstep QC failed. Confirm refund rejection to OMS`, to: '/returns-rto/returns-and-exchanges' }))
  return L.sort((a, b) => (b.t || 0) - (a.t || 0))
}

/* ---------- notifications ---------- */
// Status changes only: a note logged while the status stays the same is not a new event.
const eventsOf = (orders, now) =>
  orders
    .flatMap((o) => o.ev.filter((e, i, a) => ['DEL', 'NDR', 'RTO', 'LH', 'INB'].includes(e.s) && (i === 0 || a[i - 1].s !== e.s) && now - e.t < 48 * HOUR).map((e) => ({ ...e, o })))
    .sort((a, b) => b.t - a.t)
    .slice(0, 20)

/* ---------- tasks ---------- */
export const TASK_DEFS = [
  ['awb', 'Generate AWBs and labels for new orders', '/delivery-management/labels-and-documents'],
  ['bag', 'Bag ready shipments into manifests', '/courier-bags/bag-filling'],
  ['plan', 'Plan vehicles for closed manifests', '/outbound-dispatch/dispatch-planning'],
  ['dep', 'Depart planned trips', '/transport-management/line-haul-and-feeder-trips'],
  ['inb', 'Inbound-scan shipments at stations', '/hub-operations/inbound-and-outbound-scanning'],
  ['sort', 'Sort shipments and issue run sheets', '/lastmile-dispatch/manual-dispatch'],
  ['close', 'Close completed run sheets and reconcile cash', '/lastmile-dispatch/riders-on-run'],
  ['ndr', 'Decide on undelivered shipments', '/exceptions-ndr/failed-deliveries'],
  ['rev', 'Assign riders to reverse pickups', '/returns-rto/reverse-pickup'],
  ['sto', 'Dispatch draft stock transfers', '/hub-operations/stock-transfers'],
]

export function useInbox() {
  const net = useNetwork()
  const { user } = useAuth()
  const v = useInboxVersion()

  const all = useMemo(() => approvalsOf(net), [net])
  const events = useMemo(() => eventsOf(net.orders, Date.now()), [net])
  // `v` re-renders this hook when a decision is made anywhere (header or page).
  const pending = all.filter((a) => !decisions[a.id])
  const tasks = useMemo(() => {
    const c = (st) => net.orders.filter((o) => o.st === st).length
    const ids = new Set(net.orders.map((o) => o.id))
    const st = Object.fromEntries(net.orders.map((o) => [o.id, o.st]))
    const n = {
      awb: c('NEW'),
      bag: c('RTD'),
      plan: MFS.filter((m) => !m.trip && FCS[m.fc] && m.ids.some((i) => ids.has(i))).length,
      dep: net.trips.filter((t) => t.st === 'Planned').length,
      inb: c('INB'),
      sort: c('DS'),
      close: net.drs.filter((d) => d.st === 'Open' && d.ids.every((i) => st[i] !== 'OFD')).length,
      ndr: c('NDR'),
      rev: net.returns.filter((r) => r.st === 'Pickup scheduled').length,
      sto: net.transfers.filter((x) => x.st === 'Draft').length,
    }
    return TASK_DEFS.map(([k, text, go]) => ({ k, text, go, count: n[k] }))
  }, [net])

  // Approve or reject. Returns an error message, or '' when done.
  const decide = useCallback(
    async (a, d) => {
      if (d === 'Approved' && a.kind === 'RTO approval' && a.ent?.st === 'NDR') {
        // Artifact apOk: the approval inbox returns the shipment to origin directly.
        const { rto } = await import('@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js')
        rto(a.ent, 'RTO approved from approval inbox')
      }
      decisions = { ...decisions, [a.id]: { d, t: Date.now(), by: user?.name || 'Demo user' } }
      localStorage.setItem(KEY, JSON.stringify(decisions))
      emit()
      return ''
    },
    [user],
  )
  const markAllRead = useCallback(() => {
    seen = Date.now()
    localStorage.setItem(SEEN_KEY, String(seen))
    emit()
  }, [])

  return { pending, decide, events, unread: events.filter((e) => e.t > seen).length, seen, markAllRead, tasks, version: v }
}
