import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { dest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Card } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { CBK, RA_UI, raDrvOk, raTrips, raVehOk } from '../services/resource.js'

export function useRA() {
  const net = useNetwork()
  const T = raTrips(net.cityOK)
  const t = T.find((x) => x.id === RA_UI.rat) ?? T[0]
  return { ...net, T, t }
}
export const hubLabel = (fc) => FCS[fc]?.name ?? fc

export function TripSelect({ T, t }) {
  if (!T.length) return null
  return (
    <label className="flex flex-col gap-1 text-[13.5px] text-muted">
      Trip
      <select className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-ink" value={t?.id} onChange={(e) => { RA_UI.rat = e.target.value; bump() }}>
        {T.map((x) => <option key={x.id} value={x.id}>{x.id} · {hubLabel(x.fc)} → {dest(x.to)}</option>)}
      </select>
    </label>
  )
}

export function Pipeline({ T, cur }) {
  const steps = [
    ['1', 'Vehicle matching', `${T.filter(raVehOk).length} of ${T.length} matched`, 'vehicle-matching'],
    ['2', 'Driver assignment', `${T.filter(raDrvOk).length} of ${T.length} assigned`, 'driver-assignment'],
    ['3', 'AWB / carrier booking', `${CBK.filter((b) => b.st === 'Booked').length} booked · ${CBK.filter((b) => b.st === 'Handed over').length} handed over`, 'awb-carrier-booking'],
  ]
  return (
    <Card title="Assignment flow">
      <div className="flex flex-wrap items-stretch gap-2">
        {steps.map(([n, l, v, to], i) => (
          <span key={n} className="contents">
            {i > 0 && <i className="self-center text-xl not-italic text-muted">→</i>}
            <Link to={`/resource-assignment/${to}`} className={`flex min-w-[160px] flex-1 flex-col gap-0.5 rounded-xl border p-3 ${to === cur ? 'border-brand bg-brand/10' : 'border-line bg-panel-2'}`}>
              <small className="text-muted">{n}</small><b className="text-[15px]">{l}</b><span className="text-[13px]">{v}</span>
            </Link>
          </span>
        ))}
      </div>
    </Card>
  )
}
export const KV = ({ rows }) => (
  <dl className="grid grid-cols-[130px_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 text-[14.5px]">
    {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="min-w-0">{v}</dd></div>)}
  </dl>
)
export const plur = plural
