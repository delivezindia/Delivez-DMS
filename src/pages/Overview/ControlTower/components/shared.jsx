import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useScope } from '@/context/ScopeContext.jsx'
import { Note, Tabs } from '@/components/ui'
import { CITIES, DATE_RANGES, FULFILMENT_CENTRES as FCS, REGIONS, STATIONS } from '@/config/scope.js'
import { CLOSED, NETWORK, VCAP, fcCity, tripCost } from '@/data/network.js'
import { tripOrders } from '@/data/hub.js'
import { rangeOK, useNetwork } from '@/hooks/useNetwork.js'

// Control-tower view of the scoped network, built the way the command centre counts:
// trips are the ones carrying at least one shipment in scope (any date, any lane), and stock
// transfers follow the date range and, when a hub is picked, that hub.
export function useTower() {
  const net = useNetwork()
  return useMemo(() => {
    const ids = new Set(net.orders.map((o) => o.id))
    const { scope, cityOK } = net
    const T = NETWORK.trips.filter((t) => tripOrders(t).some((o) => ids.has(o.id)))
    const STO =
      scope.biz && scope.biz !== 'ful'
        ? []
        : NETWORK.transfers.filter((x) => rangeOK(scope.rng, x.t) && (scope.hub ? x.from === scope.hub || x.to === scope.hub : cityOK(fcCity(x.from)) || cityOK(fcCity(x.to))))
    return { ...net, T, STO }
  }, [net])
}

// Line-haul cost carried by a trip's shipments: trip cost times their share of the vehicle's weight capacity.
export const tripWtOf = (t) => tripOrders(t).reduce((a, o) => a + o.wt, 0)
export const allocOf = (t) => tripCost(t) * Math.min(1, tripWtOf(t) / (VCAP[t.vt] || 5000))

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

// "Open" from one dashboard row into another, as the artifact's ccCity / ccBiz do.
// City: only picks the dashboard's city; the header city is never changed (a city set in the header wins,
// and the page says "City set in header"). Business: a business set in the header (other than Fulfilment)
// moves to the opened one, so the business page shows it.
export function useOpenIn() {
  const { scope, setScope } = useScope()
  const navigate = useNavigate()
  const city = useCallback((h) => navigate(`/control-tower/city-dashboard?city=${h}`), [navigate])
  const biz = useCallback(
    (k) => {
      if (scope.biz && scope.biz !== 'ful' && scope.biz !== k) setScope('biz', k)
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

// Tab row above the national, regional, city, business and hub dashboards.
export const CcTabs = () => (
  <Tabs
    items={[
      ['/control-tower/national-dashboard', 'National'],
      ['/control-tower/regional-dashboard', 'Regional'],
      ['/control-tower/city-dashboard', 'City'],
      ['/control-tower/business-dashboard', 'Business'],
      ['/control-tower/hub-dashboard', 'Hub'],
      ['/control-tower/operations-war-room', 'War room'],
    ]}
  />
)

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
