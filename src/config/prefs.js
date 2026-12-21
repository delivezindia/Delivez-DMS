// Header › Settings: per-device preferences (remember scope, compact tables, start page).
import { DEFAULT_SCOPE } from '@/config/scope.js'

const KEY = 'dms_prefs'
const SCOPE_KEY = 'dms_scope'
const DEFAULTS = { remember: true, compact: false, home: '/control-tower' }

export function readPrefs() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) }
  } catch {
    return { ...DEFAULTS }
  }
}

export const applyCompact = (on) => document.documentElement.classList.toggle('cpt', !!on)

export function savePrefs(next) {
  localStorage.setItem(KEY, JSON.stringify(next))
  applyCompact(next.compact)
}

export const homePage = () => readPrefs().home || '/control-tower'

// Runs once before the first render.
export function bootPrefs() {
  const p = readPrefs()
  applyCompact(p.compact)
  if (!p.remember) localStorage.setItem(SCOPE_KEY, JSON.stringify(DEFAULT_SCOPE))
}
