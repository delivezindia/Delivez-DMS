// Work-queue counts shown as sidebar badges, keyed by sub-menu path. Counted by the DMS backend from the live
// data in the user's scope (GET /menu-counts), with the same services the screens use, so a badge and its screen
// agree. A closed menu group shows the sum of its sub-menu badges; a menu with no live data yet has no badge.
// One shared copy for every sidebar: loaded when a sidebar mounts, again on page change (at most every 10 s),
// when the tab comes back into view, and every 60 s while it is open.
import { useEffect, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router-dom'
import { menuApi } from '@/services/dmsApi.js'

const EVERY_MS = 60_000
const MIN_GAP_MS = 10_000
let counts = {}
let at = 0
let busy = null
const subs = new Set()

export const refreshMenuCounts = () => load(true) // after an action that changes a queue
const load = (force = false) => {
  if (busy || (!force && Date.now() - at < MIN_GAP_MS)) return busy
  busy = menuApi
    .counts()
    .then((d) => {
      counts = d?.counts && typeof d.counts === 'object' ? d.counts : {}
      at = Date.now()
      subs.forEach((f) => f())
    })
    .catch(() => {}) // a failed load keeps the last counts; the next one tries again
    .finally(() => { busy = null })
  return busy
}

let timer = 0
const onShow = () => document.visibilityState === 'visible' && load()
const subscribe = (f) => {
  subs.add(f)
  if (subs.size === 1) {
    load(true)
    timer = setInterval(() => document.visibilityState === 'visible' && load(true), EVERY_MS)
    document.addEventListener('visibilitychange', onShow)
  }
  return () => {
    subs.delete(f)
    if (!subs.size) {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onShow)
    }
  }
}
const snapshot = () => counts

// Returns count(path) for the sidebar; re-renders when the counts change.
export function useMenuCount() {
  const c = useSyncExternalStore(subscribe, snapshot)
  const { pathname } = useLocation()
  useEffect(() => { load() }, [pathname]) // an action on one screen shows on the badges after moving on
  return (path) => Number(c[path]) || 0
}
