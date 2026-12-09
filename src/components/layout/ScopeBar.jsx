// Scope filters (business, region, city, hub, date range). Closed by default: the header's Filters
// button shows the current scope and opens this panel under the header.
import { useEffect, useRef, useState } from 'react'
import { ChevronDown, SlidersHorizontal, X } from 'lucide-react'
import { BUSINESSES, CITIES, DATE_RANGES, REGIONS, hubsForCity } from '@/config/scope.js'
import { useScope } from '@/context/ScopeContext.jsx'
import { systemHealth } from '@/data/integrations.js'
import { useStoreVersion } from '@/data/store.js'
import { Dot } from './HeaderPanels.jsx'

function ScopeSelect({ label, k, options, disabled }) {
  const { scope, setScope } = useScope()
  return (
    <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-muted last:col-span-2 sm:last:col-span-1">
      <span>{label}</span>
      <span className="relative block">
        <select
          value={scope[k]}
          disabled={disabled}
          onChange={(e) => setScope(k, e.target.value)}
          aria-label={label}
          className="h-[42px] w-full cursor-pointer appearance-none rounded-full border-[1.5px] border-line bg-panel pl-[18px] pr-10 text-[15px] font-semibold text-ink outline-none hover:border-ink focus-visible:border-ink focus-visible:ring-3 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-50"
        >
          {options.map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3.5 top-3 size-[18px] text-muted" />
      </span>
    </label>
  )
}

function Clock() {
  const [t, setT] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setT(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return t.toLocaleTimeString('en-IN', { hour12: false })
}

/** Header button: current scope on wide screens, a dot when the scope is not the default. */
export function ScopeButton({ open, onToggle }) {
  const { label, isDefault } = useScope()
  return (
    <button
      data-scope-trigger
      onClick={onToggle}
      aria-expanded={open}
      aria-controls="dms-scope"
      title="Filters: business, region, city, hub and date range"
      className={`relative flex h-9 shrink-0 items-center gap-2 rounded-[10px] border px-2.5 text-[14px] font-semibold md:h-10 ${
        open ? 'border-brand bg-brand text-ink' : 'border-brand/60 text-brand hover:bg-brand/10'
      }`}
    >
      <SlidersHorizontal className="size-[18px]" strokeWidth={1.9} />
      <span className="hidden max-w-[230px] truncate xl:inline">{label}</span>
      <span className="hidden sm:inline xl:hidden">Filters</span>
      {!isDefault && <i className="absolute -right-1 -top-1 size-3 rounded-full border-2 border-shell bg-accent" aria-label="Filters applied" />}
      <ChevronDown className={`hidden size-4 opacity-70 transition-transform md:block ${open ? 'rotate-180' : ''}`} />
    </button>
  )
}

/** Filters panel, dropped under the header; closes on ✕, Escape or a click outside. */
export default function ScopeBar({ onClose }) {
  const { scope, label, isDefault, resetScope } = useScope()
  useStoreVersion()
  const ref = useRef(null)
  const SYSTEM_HEALTH = systemHealth()
  const degraded = SYSTEM_HEALTH.filter((h) => h.status !== 'Operational').length
  const cities = Object.keys(CITIES).filter((c) => !scope.reg || REGIONS[scope.reg].cities.includes(c))

  useEffect(() => {
    const down = (e) => !ref.current?.contains(e.target) && !e.target.closest('[data-scope-trigger]') && onClose()
    const key = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    ref.current?.querySelector('select')?.focus()
    return () => {
      document.removeEventListener('mousedown', down)
      document.removeEventListener('keydown', key)
    }
  }, [onClose])

  return (
    <div ref={ref} id="dms-scope" role="dialog" aria-label="Filters" className="absolute inset-x-0 top-full z-50 border-b border-line border-t-[3px] border-t-brand bg-white px-3 pb-3.5 pt-3 text-ink shadow-[0_18px_40px_rgba(0,0,0,.22)] lg:px-[1.6vw]">
      <div className="mb-2 flex items-center justify-between gap-2">
        <b className="flex items-center gap-2 font-display text-[20px] font-bold"><span className="grid size-7 place-items-center rounded-lg bg-brand"><SlidersHorizontal className="size-4" /></span>Filters</b>
        <span className="flex items-center gap-1">
          {!isDefault && (
            <button onClick={resetScope} className="rounded-lg px-2.5 py-1.5 text-[13.5px] font-semibold text-accent hover:bg-panel-2">
              Reset
            </button>
          )}
          <button onClick={onClose} aria-label="Close filters" className="grid size-9 place-items-center rounded-[10px] hover:bg-panel-2">
            <X className="size-5" />
          </button>
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-5">
        <ScopeSelect label="Business" k="biz" options={BUSINESSES} />
        <ScopeSelect
          label="Country & region"
          k="reg"
          options={[['', 'India · All regions'], ...Object.entries(REGIONS).map(([k, v]) => [k, `India · ${v.name}`])]}
        />
        <ScopeSelect label="City" k="city" options={[['', 'All cities'], ...cities.map((c) => [c, CITIES[c]])]} />
        <ScopeSelect label="Hub" k="hub" options={[['', 'All hubs'], ...hubsForCity(scope.city)]} disabled={!scope.city} />
        <ScopeSelect label="Date range" k="rng" options={DATE_RANGES} />
      </div>
      <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-line pt-2.5 text-[13.5px] text-muted">
        <span>
          <Dot warn={degraded > 0} />
          Demo network online{degraded ? ` · ${degraded} service degraded` : ''} · synced <Clock />
        </span>
        <span className="font-semibold text-ink">{label}</span>
      </div>
    </div>
  )
}
