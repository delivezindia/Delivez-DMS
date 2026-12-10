import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { STATIONS } from '@/config/scope.js'
import { NETWORK } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { Badge, Empty } from '@/components/ui'
// Loads Network planning so Planning uses its station capacity (PLAN_HOOKS.cap).
import '@/pages/OrderToDelivery/NetworkPlanning/services/networkPlan.js'
import { PLAN_UI, cgCls, day0, i2d, inPlanning, next7, oxy } from '../services/planning.js'

// Planning shipments at the stations in scope + the shared station/date selection.
// Planning is physical work at a station, so every shipment there counts regardless of the
// header's business and date-range filters (those only narrow reporting screens).
export function usePlanning() {
  const net = useNetwork()
  const L = NETWORK.orders.filter((o) => net.stations.includes(o.stn) && inPlanning(o))
  if (!net.stations.includes(PLAN_UI.stn)) {
    PLAN_UI.stn = net.stations.find((k) => L.some((o) => o.stn === k && o.st === 'DS')) || net.stations[0] || ''
    PLAN_UI.route = ''
    PLAN_UI.result = null
  }
  if (PLAN_UI.date < day0()) PLAN_UI.date = day0()
  return { ...net, L, stn: PLAN_UI.stn, date: PLAN_UI.date }
}

// Shown instead of a station screen when the header scope has no delivery station (e.g. an FC).
export const NoStations = () => <Empty>No delivery station in this scope. Pick a city or a delivery station in the header; fulfilment centres do not run last-mile planning.</Empty>

const selCls = 'min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px]'
export function StationSelect({ stations, value, onChange, all }) {
  return (
    <label className="flex flex-col gap-1 text-[13.5px] text-muted">
      Station
      <select className={selCls} value={value ?? ''} disabled={!stations.length} onChange={(e) => (onChange ? onChange(e.target.value) : ((PLAN_UI.stn = e.target.value), (PLAN_UI.result = null), (PLAN_UI.route = ''), bump()))}>
        {(all || !stations.length) && <option value="">{stations.length ? 'All stations' : 'No station in scope'}</option>}
        {stations.map((k) => <option key={k} value={k}>{STATIONS[k].name}</option>)}
      </select>
    </label>
  )
}
export function DateSelect({ value }) {
  const days = next7()
  if (!days.includes(value)) days.push(value)
  return (
    <label className="flex min-w-[150px] flex-col gap-1 text-[13.5px] text-muted">
      Date
      <select className={selCls} value={value} onChange={(e) => { PLAN_UI.date = +e.target.value; PLAN_UI.result = null; bump() }}>
        {days.sort((a, b) => a - b).map((d) => <option key={d} value={d}>{i2d(d)}</option>)}
      </select>
    </label>
  )
}

// Number input that commits (clamped to min–max; empty means min) when it changes: on blur or Enter.
export function NumIn({ value, min, max, onCommit, disabled, className = '' }) {
  const [txt, setTxt] = useState(null)
  // Reads the field itself, so a value typed just before blur/Enter is never lost.
  const commit = (raw) => {
    setTxt(null)
    const n = Math.min(max, Math.max(min, Math.round(+raw) || min))
    if (n !== value) onCommit(n)
  }
  return (
    <input
      type="number" min={min} max={max} disabled={disabled}
      className={`min-h-10 rounded-lg border-[1.5px] border-line px-2 text-ink ${className}`}
      value={txt ?? value}
      onChange={(e) => setTxt(e.target.value)}
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && commit(e.target.value)}
    />
  )
}

export function CargoBadge({ cg }) {
  const c = cgCls(cg)
  return <Badge tone={c === 'DG' ? 'r' : c === 'TEMP' ? 'b' : 'n'}>{cg}</Badge>
}
export const CLASS_LABEL = { GEN: ['General', 'n'], DG: ['Dangerous goods', 'r'], TEMP: ['Temperature-controlled', 'b'] }

// Stops around the station (DS at centre). `ghost` draws a previous order dashed.
export function RouteMap({ orders, late = [], ghost }) {
  const S = 300
  const c = S / 2
  const pts = orders.map(oxy)
  const max = Math.max(1, ...pts.map((p) => Math.hypot(p[0], p[1])))
  const xy = (p) => [c + (p[0] / max) * 130, c + (p[1] / max) * 130]
  const line = (os) => [[c, c], ...os.map((o) => xy(oxy(o))), [c, c]].map((p) => p.join(',')).join(' ')
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="mx-auto block h-auto w-full max-w-[360px]" role="img" aria-label="Route map">
      <circle cx={c} cy={c} r="140" fill="none" stroke="#e2e1d9" strokeDasharray="4 4" />
      {ghost && <polyline points={line(ghost)} fill="none" stroke="#9a9a93" strokeWidth="1.5" strokeDasharray="5 4" />}
      <polyline points={line(orders)} fill="none" stroke="#D40511" strokeWidth="2" />
      {orders.map((o, i) => {
        const [x, y] = xy(oxy(o))
        const bad = late.includes(o.id)
        return (
          <g key={o.id}>
            <circle cx={x} cy={y} r="9" fill={bad ? '#D40511' : '#FFCC00'} stroke="#111" strokeWidth="1.5" />
            <text x={x} y={y + 3.5} textAnchor="middle" className={`text-[10px] font-bold ${bad ? 'fill-white' : 'fill-ink'}`}>{i + 1}</text>
          </g>
        )
      })}
      <rect x={c - 11} y={c - 11} width="22" height="22" fill="#111" />
      <text x={c} y={c + 4} textAnchor="middle" className="fill-brand text-[10px] font-bold">DS</text>
    </svg>
  )
}

export const Head = ({ children }) => <div className="flex flex-wrap items-end gap-2">{children}</div>
