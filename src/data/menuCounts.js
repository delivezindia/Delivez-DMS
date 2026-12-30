// Work-queue counts shown as sidebar badges, keyed by sub-menu path. Counted by the DMS backend from the live
// data in the user's scope (GET /menu-counts), with the same services the screens use, so a badge and its screen
// agree. A closed menu group shows the sum of its sub-menu badges; a menu with no live data yet has no badge.
// One shared copy for every sidebar: loaded when a sidebar mounts, again on page change (at most every 10 s),
// when the tab comes back into view, every 60 s while it is open, and just after any change saved on the server.
import { useEffect, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router-dom'
import { USE_API } from '@/config/env.js'
import { DMS_WRITE, menuApi } from '@/services/dmsApi.js'
import { onUserReset } from '@/services/userReset.js'

const EVERY_MS = 60_000
const MIN_GAP_MS = 10_000
let counts = {}
let at = 0
let busy = null
let again = false // a forced load asked for while one was running: it may have counted before the change
let gen = 0 // bumped at sign-out: a load started for the previous user is dropped
const subs = new Set()

export const refreshMenuCounts = () => load(true) // after an action that changes a queue
const load = (force = false) => {
  if (!USE_API) return Promise.resolve() // demo build: no backend, no live counts (and no sign-out on the missing token)
  if (busy) {
    if (force) again = true
    return busy
  }
  if (!force && Date.now() - at < MIN_GAP_MS) return busy
  const g = gen
  busy = menuApi
    .counts()
    .then((d) => {
      if (g !== gen) return
      counts = d?.counts && typeof d.counts === 'object' ? d.counts : {}
      at = Date.now()
      subs.forEach((f) => f())
    })
    .catch(() => {}) // a failed load keeps the last counts; the next one tries again
    .finally(() => {
      busy = null
      if (again) { again = false; load(true) }
    })
  return busy
}

let timer = 0
let soon = 0
const onShow = () => document.visibilityState === 'visible' && load()
// a burst of saves (a scan run, a bulk action) loads the counts once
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
const snapshot = () => counts

// sign-out: the next user starts with no badges; a load still running for the last user is not kept
export function reset() {
  gen++
  counts = {}
  at = 0
  again = false
  subs.forEach((f) => f())
  // still on screen (another account took over the tab): load for the new user once the screens have updated
  setTimeout(() => subs.size && load(true), 0)
}
onUserReset(reset)

// Returns count(path) for the sidebar; re-renders when the counts change.
export function useMenuCount() {
  const c = useSyncExternalStore(subscribe, snapshot)
  const { pathname } = useLocation()
  useEffect(() => { load() }, [pathname]) // an action on one screen shows on the badges after moving on
  return (path) => Number(c[path]) || 0
}
