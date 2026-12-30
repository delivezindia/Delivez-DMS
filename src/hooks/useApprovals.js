// Notifications, approvals and tasks for the signed-in user's scope: one source for the header inboxes (approval,
// task and notification panels) and for Control Tower › Notifications & approvals.
// Live from the DMS backend (GET /inbox): approvals wait until someone decides them (saved for everyone;
// approving an RTO approval returns the shipment to origin), tasks are open work per step, and the
// notifications are the last 48 h of trip departures, hub arrivals, deliveries, failed attempts and RTOs.
// Loaded when a header mounts, again on page change (at most every 10 s), when the tab comes back into view,
// after a decision or any change saved on the server, and every 60 s while it is open. The read mark stays on this device.
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router-dom'
import { USE_API } from '@/config/env.js'
import { DMS_WRITE, inboxApi } from '@/services/dmsApi.js'
import { refreshMenuCounts } from '@/data/menuCounts.js'
import { onUserReset } from '@/services/userReset.js'

const SEEN_KEY = 'dms_notif_seen'
localStorage.removeItem('dms_approvals') // decisions kept on the device by earlier builds: decisions are on the server now
const EVERY_MS = 60_000
const MIN_GAP_MS = 10_000

/* ---------- one shared copy for every component ---------- */
let data = { approvals: [], tasks: {}, events: [] }
let seen = +localStorage.getItem(SEEN_KEY) || 0
let ver = 0
let at = 0
let busy = null
let again = false // a forced load asked for while one was running: it may have read the inbox before the change
let gen = 0 // bumped at sign-out: a load started for the previous user is dropped
const subs = new Set()
const emit = () => {
  ver++
  subs.forEach((f) => f())
}
const ms = (v) => (v ? new Date(v).getTime() : 0)

const load = (force = false) => {
  if (!USE_API) return Promise.resolve() // demo build: no backend, the inbox stays empty (and no sign-out on the missing token)
  if (busy) {
    if (force) again = true
    return busy
  }
  if (!force && Date.now() - at < MIN_GAP_MS) return busy
  const g = gen
  busy = inboxApi
    .get()
    .then((d) => {
      if (g !== gen) return
      data = {
        approvals: (d?.approvals || []).map((a) => ({ ...a, t: ms(a.t) })),
        tasks: d?.tasks || {},
        events: (d?.events || []).map((e) => ({ ...e, t: ms(e.t) })),
      }
      at = Date.now()
      emit()
    })
    .catch(() => {}) // a failed load keeps the last inbox; the next one tries again
    .finally(() => {
      busy = null
      if (again) { again = false; load(true) }
    })
  return busy
}

// sign-out: the next user starts with an empty inbox and no read mark of the previous user's
export function reset() {
  gen++
  data = { approvals: [], tasks: {}, events: [] }
  seen = 0
  localStorage.removeItem(SEEN_KEY)
  at = 0
  again = false
  emit()
  // still on screen (another account took over the tab): load for the new user once the screens have updated
  setTimeout(() => subs.size && load(true), 0)
}
onUserReset(reset)

let timer = 0
let soon = 0
const onShow = () => document.visibilityState === 'visible' && load()
// a change saved anywhere (a decision on a page, an RTO, a dispatch) reloads the inbox once per burst
const onWrite = () => { clearTimeout(soon); soon = setTimeout(() => load(true), 400) }
const subscribe = (f) => {
  subs.add(f)
  if (subs.size === 1) {
    load(true)
    timer = setInterval(() => document.visibilityState === 'visible' && load(true), EVERY_MS)
    document.addEventListener('visibilitychange', onShow)
    window.addEventListener(DMS_WRITE, onWrite)
  }
  return () => {
    subs.delete(f)
    if (!subs.size) {
      clearInterval(timer)
      clearTimeout(soon)
      document.removeEventListener('visibilitychange', onShow)
      window.removeEventListener(DMS_WRITE, onWrite)
    }
  }
}
const useInboxVersion = () => useSyncExternalStore(subscribe, () => ver, () => ver)

/* ---------- tasks ---------- */
export const TASK_DEFS = [
  // api mode: new orders are only in the live list (the sample list has none of them)
  ['awb', 'Generate AWBs and labels for new orders', USE_API ? '/delivery-management/all-deliveries?live=incoming' : '/delivery-management/all-deliveries'],
  ['bag', 'Bag ready shipments into manifests', '/courier-bags/bag-filling'],
  ['plan', 'Plan vehicles for closed manifests', '/transport-management/line-haul-and-feeder-trips'],
  ['dep', 'Depart planned trips', '/transport-management/line-haul-and-feeder-trips'],
  ['inb', 'Inbound-scan shipments at stations', '/lastmile-dispatch/manual-dispatch'],
  ['sort', 'Sort shipments and issue run sheets', '/lastmile-dispatch/manual-dispatch'],
  ['close', 'Close completed run sheets and reconcile cash', '/lastmile-dispatch/manual-dispatch'],
  ['ndr', 'Decide on undelivered shipments', '/exceptions-ndr/failed-deliveries'],
  ['rev', 'Assign riders to reverse pickups', '/returns-rto/returns-and-exchanges'],
  ['sto', 'Dispatch draft stock transfers', '/hub-operations/stock-transfers'],
]

export function useInbox() {
  const v = useInboxVersion()
  const { pathname } = useLocation()
  useEffect(() => { load() }, [pathname]) // an action on one screen shows in the inboxes after moving on

  // `v` re-renders this hook when the inbox loads or a decision is made anywhere (header or page).
  const { approvals: pending, events } = data
  const tasks = useMemo(() => TASK_DEFS.map(([k, text, go]) => ({ k, text, go, count: Number(data.tasks[k]) || 0 })), [v]) // eslint-disable-line react-hooks/exhaustive-deps

  // Approve or reject. Returns an error message, or '' when done.
  const decide = useCallback(async (a, d) => {
    try {
      await inboxApi.decide(a.id, d)
    } catch (e) {
      load(true)
      return e?.message || 'Cannot reach the server. Check your connection and try again.' // the API's own wording
    }
    data = { ...data, approvals: data.approvals.filter((x) => x.id !== a.id) }
    emit()
    load(true)
    refreshMenuCounts() // an approved RTO leaves the NDR queue
    return ''
  }, [])
  const markAllRead = useCallback(() => {
    seen = Date.now()
    localStorage.setItem(SEEN_KEY, String(seen))
    emit()
  }, [])

  return { pending, decide, events, unread: events.filter((e) => e.t > seen).length, seen, markAllRead, tasks, version: v }
}
