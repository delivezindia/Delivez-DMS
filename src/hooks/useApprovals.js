// Notifications, approvals and tasks for the current scope. One source for the header inboxes and for
// Control Tower › Notifications & approvals, so both always show the same items and the same decisions.
// Decisions act on the shared store (RTO, reattempt, write-offs) and are kept on this device.
import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { CITIES, FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HOUR, fcCity, stationCity } from '@/data/network.js'
import { MFS } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { inr } from '@/utils/format.js'

/* ---------- decisions and read state (shared by every component, saved on this device) ---------- */
const KEY = 'dms_approvals'
const SEEN_KEY = 'dms_notif_seen'
const load = () => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY))
    // entries saved by an older version (no kind / text) cannot be shown, so they are dropped
    return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x?.kind && x?.d)) : {}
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
// Each approval: id, kind, sev, own (who decides), t, text, question, yes / no labels, to (where to look), order, city.
function approvalsOf({ orders, trips, drs, returns, transfers }) {
  const L = []
  const LH = '/transport-management/line-haul-and-feeder-trips'
  trips
    .filter((t) => t.sealOk === false && !t.sealRev)
    .forEach((t) =>
      L.push({
        id: `SEAL:${t.id}`, kind: 'Seal exception', sev: 'P1', own: 'Security & loss prevention', t: t.arr, city: STATIONS[t.to] ? stationCity(t.to) : t.to,
        text: `${t.id} arrived at ${t.to} with a seal that does not match ${t.seal}`, yes: 'Accept load', no: 'Hold for investigation', to: LH, ent: t,
      }),
    )
  transfers
    .filter((x) => x.st === 'Received with variance' && !x.wo && !x.woRej)
    .forEach((x) =>
      L.push({
        id: `STO:${x.id}`, kind: 'Transfer write-off', sev: 'P3', own: 'Finance & COD', t: x.arr, city: fcCity(x.to),
        text: `${x.id}: write off ${x.short ?? 'the'} units short or damaged (${x.from} → ${x.to})`, yes: 'Write off', no: 'Investigate', to: '/hub-operations/stock-transfers', ent: x,
      }),
    )
  drs
    .filter((d) => d.st === 'Closed' && d.cash < d.cashExp && !d.cashWo && !d.cashRecover)
    .forEach((d) =>
      L.push({
        id: `CASH:${d.id}`, kind: 'COD cash short', sev: 'P2', own: 'Finance & COD', t: d.ct, city: stationCity(d.stn),
        text: `${d.id} · ${d.rider} deposited ${inr(d.cash)} of ${inr(d.cashExp)}. Write off ${inr(d.cashExp - d.cash)}?`, yes: 'Write off', no: 'Recover from rider', to: '/cod-finance/crew-cash-custody', ent: d,
      }),
    )
  orders
    .filter((o) => o.st === 'NDR' && o.att >= 2)
    .forEach((o) =>
      L.push({
        id: `RTO:${o.id}:${o.att}`, kind: 'RTO approval', sev: 'P3', own: 'Customer care', t: o.ndr?.t, city: o.city,
        text: `${o.awb}: ${o.att} failed attempts (${o.ndr?.r ?? 'reason not recorded'}). Approve return to origin?`, yes: 'Approve RTO', no: 'Reattempt', to: '/returns-rto/rto-approval', order: o.id, ent: o,
      }),
    )
  returns
    .filter((r) => r.st === 'QC failed' && !r.refund)
    .forEach((r) =>
      L.push({
        id: `QC:${r.id}`, kind: 'Refund rejection', sev: 'P3', own: 'Customer care', t: r.t, city: stationCity(r.stn),
        text: `${r.id}: doorstep QC failed. Confirm refund rejection to OMS?`, yes: 'Reject refund', no: 'Refund anyway', to: '/returns-rto/return-quality-check', ent: r,
      }),
    )
  return L.sort((a, b) => (b.t || 0) - (a.t || 0))
}

// Apply a decision to the shared store. Returns an error message, or '' when done.
async function apply(a, d, user) {
  const yes = d === 'Approved'
  const who = { by: user?.name || 'Unknown user', t: Date.now() }
  const x = a.ent
  if (a.kind === 'RTO approval') {
    const { rtoNo, rtoOk } = await import('@/pages/OrderToDelivery/ReturnsRto/services/returns.js')
    if (!yes) {
      rtoNo(x)
      return ''
    }
    const r = rtoOk(x, user || {})
    return r?.err || ''
  }
  if (a.kind === 'Seal exception') x.sealRev = { d: yes ? 'Load accepted' : 'Held for investigation', ...who }
  if (a.kind === 'Transfer write-off') {
    if (yes) x.wo = { units: x.short, ...who }
    else x.woRej = who
  }
  if (a.kind === 'COD cash short') {
    if (yes) x.cashWo = { amt: x.cashExp - x.cash, ...who }
    else x.cashRecover = who
  }
  if (a.kind === 'Refund rejection') x.refund = yes ? 'Rejection confirmed' : 'Refund approved'
  bump()
  return ''
}

/* ---------- notifications ---------- */
const EV_KINDS = ['DEL', 'NDR', 'RTO', 'LH', 'INB']
const EV_SEV = { RTO: 'P3', NDR: 'P4' }
// Status changes only: a note or edit logged while the status stays the same is not a new event.
const eventsOf = (orders, now) =>
  orders
    .flatMap((o) =>
      o.ev
        .filter((e, i, a) => EV_KINDS.includes(e.s) && (i === 0 || a[i - 1].s !== e.s) && now - e.t < 48 * HOUR)
        .map((e) => ({ ...e, o, sev: EV_SEV[e.s] ?? '', own: ['NDR', 'RTO'].includes(e.s) ? 'Customer care' : `City ops · ${CITIES[o.city]}` })),
    )
    .sort((a, b) => b.t - a.t)

/* ---------- tasks ---------- */
export const TASK_DEFS = [
  ['awb', 'Generate AWBs and labels for new orders', '/delivery-management/labels-and-documents'],
  ['bag', 'Bag ready shipments into manifests', '/courier-bags/bag-filling'],
  ['plan', 'Plan vehicles for closed manifests', '/outbound-dispatch/dispatch-planning'],
  ['inb', 'Inbound-scan shipments at stations', '/hub-operations/inbound-and-outbound-scanning'],
  ['ndr', 'Decide on undelivered shipments', '/exceptions-ndr/failed-deliveries'],
  ['rev', 'Assign riders to reverse pickups', '/returns-rto/reverse-pickup'],
]

export function useInbox() {
  const net = useNetwork()
  const { user } = useAuth()
  const v = useInboxVersion()

  const all = useMemo(() => approvalsOf(net), [net])
  const events = useMemo(() => eventsOf(net.orders, Date.now()), [net])
  const pending = all.filter((a) => !decisions[a.id])
  // `v` re-renders this hook when a decision is made anywhere (header or page).
  const decided = Object.entries(decisions)
    .map(([id, x]) => ({ id, ...x }))
    .filter((x) => !x.city || net.cityOK(x.city))
    .sort((a, b) => b.t - a.t)
  const tasks = useMemo(() => {
    const c = (st) => net.orders.filter((o) => o.st === st).length
    const n = {
      awb: c('NEW'),
      bag: c('RTD'),
      plan: MFS.filter((m) => m.st === 'Closed' && !m.trip && FCS[m.fc] && net.cityOK(FCS[m.fc].city)).length,
      inb: net.orders.filter((o) => o.st === 'INB' && net.stations.includes(o.stn)).length,
      ndr: c('NDR'),
      rev: net.returns.filter((r) => r.st === 'Pickup scheduled').length,
    }
    return TASK_DEFS.map(([k, text, go]) => ({ k, text, go, count: n[k] }))
  }, [net])

  const decide = useCallback(
    async (a, d, why = '') => {
      const err = await apply(a, d, user)
      if (err) return err
      decisions = { ...decisions, [a.id]: { d, why, t: Date.now(), by: user?.name || 'Unknown user', kind: a.kind, text: a.text, sev: a.sev, own: a.own, city: a.city ?? null } }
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

  return { pending, decided, decide, events, unread: events.filter((e) => e.t > seen).length, seen, markAllRead, tasks, version: v }
}
