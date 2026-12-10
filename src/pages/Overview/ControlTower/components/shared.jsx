import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useScope } from '@/context/ScopeContext.jsx'
import { Note } from '@/components/ui'
import { CITIES, DATE_RANGES, FULFILMENT_CENTRES as FCS, REGIONS, STATIONS } from '@/config/scope.js'
import { CLOSED } from '@/data/network.js'

export const countBy = (L) => L.reduce((c, o) => ((c[o.st] = (c[o.st] || 0) + 1), c), {})
// Still on its way: not delivered, returned, cancelled, consolidated or split.
export const isOpen = (o) => !CLOSED.includes(o.st)

// Current time that moves on its own, so deadlines and "overdue" stay true while a screen is left open.
export function useNow(ms = 30e3) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

// "Open" from one dashboard row into another: moves the header filter too, so the target page shows that row.
export function useOpenIn() {
  const { scope, setScope } = useScope()
  const navigate = useNavigate()
  const city = useCallback(
    (h) => {
      if (scope.reg && !REGIONS[scope.reg].cities.includes(h)) setScope('reg', '')
      if (scope.city && scope.city !== h) setScope('city', h)
      navigate(`/control-tower/city-dashboard?city=${h}`)
    },
    [scope.reg, scope.city, setScope, navigate],
  )
  const biz = useCallback(
    (k) => {
      if (scope.biz && scope.biz !== k) setScope('biz', k)
      navigate(`/control-tower/business-dashboard?biz=${k}`)
    },
    [scope.biz, setScope, navigate],
  )
  return { city, biz }
}

// Header scope in the words the control tower uses: "Bengaluru · All hubs".
export function useScopeLabel() {
  const { scope } = useScope()
  const place = scope.city ? CITIES[scope.city] : scope.reg ? `${REGIONS[scope.reg]?.name} region` : 'All India'
  const hub = scope.hub ? (STATIONS[scope.hub]?.name ?? FCS[scope.hub]?.name ?? scope.hub) : 'All hubs'
  return `${place} · ${hub}`
}

export function ScopeNote() {
  const { scope } = useScope()
  const label = useScopeLabel()
  const range = (DATE_RANGES.find(([k]) => k === scope.rng)?.[1] ?? 'All time').toLowerCase()
  return (
    <Note>
      Figures follow the header filters ({label}, {range}). Revenue and cost use standard Delivez rate and per-km cost tables on sample data.
    </Note>
  )
}

// Small select used in page headers (region / city / hub pickers).
export const HeadSelect = ({ value, onChange, options, label }) => (
  <select
    value={value}
    onChange={(e) => onChange(e.target.value)}
    aria-label={label}
    className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px]"
  >
    {options.map(([v, l]) => (
      <option key={v} value={v}>
        {l}
      </option>
    ))}
  </select>
)

export const SetInHeader = ({ what }) => <span className="rounded-full bg-[#e7edff] px-2.5 py-1 text-[12.5px] font-bold text-info">{what} set in header</span>
