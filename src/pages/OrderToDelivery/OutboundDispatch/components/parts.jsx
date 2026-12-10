import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { MFS } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Card } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { OB_UI, departedToday, obBags, obO, obOk, obOrigins, obTrips } from '../services/outbound.js'

export function useOutbound() {
  const net = useNetwork()
  return { ...net, k: obO(net.cityOK) }
}

export function OriginSelect({ cityOK, k }) {
  return (
    <label className="flex flex-col gap-1 text-[13.5px] text-muted">
      Origin hub
      <select className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" value={k} onChange={(e) => { OB_UI.obo = e.target.value; OB_UI.obt = ''; bump() }}>
        {obOrigins(cityOK).map((x) => <option key={x} value={x}>{FCS[x].name}</option>)}
      </select>
    </label>
  )
}

export function Pipeline({ k, orders, cur }) {
  const R = orders.filter((o) => o.fc === k && o.st === 'RTD')
  const B = obBags(k)
  const T = obTrips(k)
  const steps = [
    ['1', 'Dispatch planning', `${plural(R.length, 'shipment')} to bag`, 'dispatch-planning'],
    ['2', 'Bag management', `${plural(B.filter((m) => !m.trip).length, 'bag')} unassigned`, 'bag-management'],
    ['3', 'Load management', `${plural(T.length, 'trip')} loading`, 'load-management'],
    ['4', 'Dispatch readiness', `${T.filter(obOk).length} of ${T.length} ready`, 'dispatch-readiness'],
    ['5', 'Dispatch execution', `${plural(departedToday(k).length, 'departure')} today`, 'dispatch-execution'],
  ]
  return (
    <Card title="Outbound flow">
      <div className="flex flex-wrap items-stretch gap-2">
        {steps.map(([n, l, v, to], i) => (
          <span key={n} className="contents">
            {i > 0 && <i className="self-center text-xl not-italic text-muted">→</i>}
            <Link to={`/outbound-dispatch/${to}`} className={`flex min-w-[140px] flex-1 flex-col gap-0.5 rounded-lg border p-3 ${to === cur ? 'border-brand bg-brand/10' : 'border-line bg-panel-2'}`}>
              <small className="text-muted">{n}</small><b className="text-[15px]">{l}</b><span className="text-[13px]">{v}</span>
            </Link>
          </span>
        ))}
      </div>
    </Card>
  )
}

export const LoadBar = ({ w, cap }) => {
  const p = (w / cap) * 100
  return (
    <div className="min-w-[110px]">
      <div className="h-2.5 overflow-hidden rounded-[5px] bg-panel-2"><i className="block h-full" style={{ width: `${Math.min(100, p)}%`, background: p > 100 ? '#D40511' : '#FFCC00' }} /></div>
      <small>{w} of {cap.toLocaleString('en-IN')} kg</small>
    </div>
  )
}
export const bagsOf = (t) => (t.mfs || []).map((id) => MFS.find((m) => m.id === id)).filter(Boolean)
