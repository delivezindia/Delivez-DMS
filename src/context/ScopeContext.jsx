// Header scope (business, region, city, hub, date range). Every screen reads it via useScope().
import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { BUSINESSES, CITIES, DATE_RANGES, DEFAULT_SCOPE, REGIONS, STATIONS, hubName } from '@/config/scope.js'

const KEY = 'dms_scope'
const ScopeContext = createContext(null)

const read = () => {
  try {
    return { ...DEFAULT_SCOPE, ...JSON.parse(localStorage.getItem(KEY)) }
  } catch {
    return DEFAULT_SCOPE
  }
}

export function ScopeProvider({ children }) {
  const [scope, setScopeState] = useState(read)

  const commit = (next) => {
    localStorage.setItem(KEY, JSON.stringify(next))
    return next
  }

  // Changing a parent filter clears children that no longer fit.
  const setScope = useCallback((key, value) => {
    setScopeState((prev) => {
      const next = { ...prev, [key]: value }
      if (key === 'reg') {
        if (next.city && value && !REGIONS[value].cities.includes(next.city)) next.city = ''
        next.hub = ''
      }
      if (key === 'city') next.hub = ''
      return commit(next)
    })
  }, [])

  const resetScope = useCallback(() => setScopeState(commit(DEFAULT_SCOPE)), [])

  const value = useMemo(() => {
    const isDefault = Object.keys(DEFAULT_SCOPE).every((k) => scope[k] === DEFAULT_SCOPE[k])
    const place = scope.city ? CITIES[scope.city] : scope.reg ? `${REGIONS[scope.reg].name} region` : 'All India'
    const label = [
      place,
      scope.hub ? hubName(scope.hub) : 'All hubs',
      DATE_RANGES.find(([k]) => k === scope.rng)?.[1],
      scope.biz ? BUSINESSES.find(([k]) => k === scope.biz)?.[1].split(' · ')[0] : '',
    ]
      .filter(Boolean)
      .join(' · ')
    return { scope, setScope, resetScope, isDefault, label, isStation: !!STATIONS[scope.hub] }
  }, [scope, setScope, resetScope])

  return <ScopeContext.Provider value={value}>{children}</ScopeContext.Provider>
}

export const useScope = () => useContext(ScopeContext)
