import { USE_API } from '@/config/env.js'
import { LiveHubCapacity } from './components/LiveHub.jsx'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { NETWORK } from '@/data/network.js'
import { bayOf, zoneOf } from '@/data/hub.js'
import { Card, PageHead, Td } from '@/components/ui'
import { attOf, crew } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { FLEET } from '@/data/fleet.js'
import { fUse } from '@/pages/WorkforceFleet/FleetManagement/services/fleet.js'
import { CAPS, h01, ymd2 } from './services/hubOps.js'
import { HT, Sub, UBar, useHub } from './components/parts.jsx'

function Row({ n, k, store, cs, stage, cst, crewP, crewN, vf, vn }) {
  return (
    <tr>
      <Td><b>{n}</b><br /><small className="font-mono text-muted">{k}</small></Td>
      <Td className="min-w-[120px]"><UBar u={Math.round((store / cs) * 100)} /><small>{store} / {cs}</small></Td>
      <Td className="min-w-[120px]"><UBar u={Math.round((stage / cst) * 100)} /><small>{stage} / {cst}</small></Td>
      <Td>{crewP} of {crewN} present</Td>
      <Td>{vf} of {vn} free</Td>
    </tr>
  )
}

export default function HubCapacity(props) {
  return USE_API ? <LiveHubCapacity {...props} /> : <SampleHubCapacity {...props} />
}

function SampleHubCapacity() {
  const { stns, cityOK } = useHub()
  const fcs = Object.keys(FCS).filter((k) => cityOK(FCS[k].city))
  // Artifact fScope(): station vehicles of the scoped stations, hub vehicles of the scoped cities.
  const F = FLEET.filter((f) => (STATIONS[f.base] ? stns.includes(f.base) : cityOK(f.base)))
  const free = (V) => V.filter((f) => !fUse(f) && f.st === 'Active').length
  return (
    <>
      <PageHead title="Hub capacity" sub="Storage, staging, crew and vehicle availability at every facility in scope." />
      <Card title="Delivery stations">
        <HT cols={['Station', 'Storage', 'Sorting bays', 'Crew', 'Vehicles']}>
          {stns.map((k) => {
            const os = NETWORK.orders.filter((o) => o.stn === k && ['INB', 'DS', 'HOLD', 'NDR'].includes(o.st))
            const bays = new Set(os.filter((o) => o.st === 'DS').map(bayOf)).size
            const C = crew().filter((c) => c.stn === k)
            const V = F.filter((f) => f.base === k)
            return <Row key={k} n={STATIONS[k].name} k={k} store={os.length} cs={CAPS.stn.store} stage={bays} cst={CAPS.stn.stage} crewP={C.filter((c) => ['Present', 'Late'].includes(attOf(c))).length} crewN={C.length} vf={free(V)} vn={V.length} />
          })}
        </HT>
      </Card>
      <Card title="Fulfilment centres">
        <Sub>FC storage includes inventory held in WMS.</Sub>
        <HT cols={['FC', 'Storage', 'Staging zones', 'Dock crew', 'Trucks']}>
          {fcs.map((k) => {
            const os = NETWORK.orders.filter((o) => o.fc === k && ['NEW', 'RTD', 'MAN'].includes(o.st))
            const zn = new Set(os.filter((o) => o.zone || o.st !== 'NEW').map(zoneOf)).size
            const V = F.filter((f) => f.base === FCS[k].city)
            return <Row key={k} n={FCS[k].name} k={k} store={os.length + Math.round(800 + h01(k) * 900)} cs={CAPS.fc.store} stage={zn} cst={CAPS.fc.stage} crewP={10 + Math.floor(h01(k + ymd2(Date.now())) * 6)} crewN={16} vf={free(V)} vn={V.length} />
          })}
        </HT>
      </Card>
    </>
  )
}
