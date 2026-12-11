import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { NETWORK } from '@/data/network.js'
import { MFS } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Card, inputCls } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { OB_UI, departedToday, obBags, obO, obOk, obOrigins, obTrips } from '../services/outbound.js'

export function useOutbound() {
  const net = useNetwork()
  return { ...net, k: obO(net.cityOK) }
}

// Plain select with an accessible name, as in the page header of the reference screens.
export const Sel = ({ label, value, onChange, options, disabled }) => (
  <select aria-label={label} className={`${inputCls} w-auto`} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
    {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
  </select>
)

export const OriginSelect = ({ cityOK, k }) => (
  <Sel label="Origin hub" value={k} onChange={(v) => { OB_UI.obo = v; OB_UI.obt = ''; bump() }} options={obOrigins(cityOK).map((x) => [x, FCS[x].name])} />
)

// Step cards joined by arrows; the current step is highlighted.
export function Steps({ steps, cur }) {
  return (
    <div className="flex flex-wrap items-stretch gap-2">
      {steps.map(([n, l, v, to], i) => (
        <span key={n} className="contents">
          {i > 0 && <i className="self-center text-xl not-italic text-muted">→</i>}
          <Link to={to} className={`flex min-w-[140px] flex-1 flex-col gap-0.5 rounded-xl border p-3 ${to.endsWith(`/${cur}`) && cur ? 'border-brand bg-[rgba(255,204,0,.12)]' : 'border-line bg-panel-2'}`}>
            <small className="text-muted">{n}</small><b className="text-[15px]">{l}</b><span className="text-[13px]">{v}</span>
          </Link>
        </span>
      ))}
    </div>
  )
}

export function Pipeline({ k, cur }) {
  const R = NETWORK.orders.filter((o) => o.fc === k && o.st === 'RTD')
  const B = obBags(k)
  const T = obTrips(k)
  const steps = [
    ['1', 'Dispatch planning', `${plural(R.length, 'shipment')} to bag`, '/outbound-dispatch/dispatch-planning'],
    ['2', 'Bag management', `${plural(B.filter((m) => !m.trip).length, 'bag')} unassigned`, '/outbound-dispatch/bag-management'],
    ['3', 'Load management', `${plural(T.length, 'trip')} loading`, '/outbound-dispatch/load-management'],
    ['4', 'Dispatch readiness', `${T.filter(obOk).length} of ${T.length} ready`, '/outbound-dispatch/dispatch-readiness'],
    ['5', 'Dispatch execution', `${plural(departedToday(k).length, 'departure')} today`, '/outbound-dispatch/dispatch-execution'],
  ]
  return <Card title="Outbound flow"><Steps steps={steps} cur={cur} /></Card>
}

// Utilisation bar with the percentage beside it: orange above 85 %, red above 100 %.
export const UBar = ({ u }) => (
  <div className="grid grid-cols-[minmax(40px,1fr)_46px] items-center gap-1.5">
    <div className="h-2.5 overflow-hidden rounded-[5px] bg-panel-2">
      <i className="block h-full" style={{ width: `${Math.min(100, u)}%`, background: u > 100 ? '#D40511' : u > 85 ? '#e06a00' : '#FFCC00' }} />
    </div>
    <b className="text-right text-[13px]">{u}%</b>
  </div>
)

export const KV = ({ rows }) => (
  <dl className="mb-3.5 grid grid-cols-[130px_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 text-[14.5px]">
    {rows.filter(Boolean).map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="min-w-0">{v}</dd></div>)}
  </dl>
)

// Error line inside a dialog.
export const Err = ({ children }) => <p className="mt-1.5 min-h-[1.2em] font-semibold text-accent" role="alert">{children}</p>

export const bagsOf = (t) => (t.mfs || []).map((id) => MFS.find((m) => m.id === id)).filter(Boolean)
export const OD = '[&>td]:bg-[#fde8ea]'
