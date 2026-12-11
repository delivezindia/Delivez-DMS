import { useNetwork } from '@/hooks/useNetwork.js'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { dest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Card } from '@/components/ui'
import { Sel, Steps } from '@/pages/OrderToDelivery/OutboundDispatch/components/parts.jsx'
import { CBK, RA_UI, raDrvOk, raTrips, raVehOk } from '../services/resource.js'

export { KV, UBar } from '@/pages/OrderToDelivery/OutboundDispatch/components/parts.jsx'

export function useRA() {
  const net = useNetwork()
  const T = raTrips(net.cityOK)
  const t = T.find((x) => x.id === RA_UI.rat) ?? T[0]
  if (t) RA_UI.rat = t.id
  return { ...net, T, t }
}
export const hubLabel = (fc) => FCS[fc]?.name ?? fc

export const TripSelect = ({ T, t }) => (T.length ? <Sel label="Trip" value={t.id} onChange={(v) => { RA_UI.rat = v; bump() }} options={T.map((x) => [x.id, `${x.id} · ${hubLabel(x.fc)} → ${dest(x.to)}`])} /> : null)

export function Pipeline({ T, cur }) {
  const steps = [
    ['1', 'Vehicle matching', `${T.filter(raVehOk).length} of ${T.length} matched`, '/resource-assignment/vehicle-matching'],
    ['2', 'Driver assignment', `${T.filter(raDrvOk).length} of ${T.length} assigned`, '/resource-assignment/driver-assignment'],
    ['3', 'AWB / carrier booking', `${CBK.filter((b) => b.st === 'Booked').length} booked · ${CBK.filter((b) => b.st === 'Handed over').length} handed over`, '/resource-assignment/awb-carrier-booking'],
  ]
  return <Card title="Assignment flow"><Steps steps={steps} cur={cur} /></Card>
}
