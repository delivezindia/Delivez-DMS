import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { FLEET } from '@/data/fleet.js'
import { HMASTER, bayOf, zoneOf } from '@/data/hub.js'
import { Card, PageHead, Table, Td } from '@/components/ui'
import { CAPS, crewOf, h01, stationVehiclesFree } from './services/hubOps.js'
import { Bar, useHub } from './components/parts.jsx'

export default function HubCapacity() {
  const { orders, stations, cityOK } = useHub()
  const fcs = Object.keys(FCS).filter((k) => cityOK(FCS[k].city))
  return (
    <>
      <PageHead title="Hub capacity" sub="Storage, staging, crew and vehicle availability at every facility in scope." />
      <Card title="Delivery stations">
        <Table cols={['Station', 'Storage', 'Sorting bays', 'Crew', 'Vehicles']}>
          {stations.map((k) => {
            const st = orders.filter((o) => o.stn === k && ['INB', 'DS', 'HOLD', 'NDR'].includes(o.st)).length
            const bays = new Set(orders.filter((o) => o.stn === k && o.st === 'DS').map(bayOf)).size
            const [pres, tot] = crewOf(k)
            const [free, n] = stationVehiclesFree(k)
            return (
              <tr key={k}>
                <Td><b>{STATIONS[k].name}</b><br /><small className="font-mono text-muted">{HMASTER[k].code}</small></Td>
                <Td className="min-w-[140px]"><Bar pct={(st / CAPS.stn.store) * 100} /><small>{st} / {CAPS.stn.store}</small></Td>
                <Td className="min-w-[120px]"><Bar pct={(bays / CAPS.stn.stage) * 100} /><small>{bays} / {CAPS.stn.stage}</small></Td>
                <Td>{pres} of {tot} present</Td>
                <Td>{free} of {n} free</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
      <Card title="Fulfilment centres">
        <Table cols={['FC', 'Storage', 'Staging zones', 'Dock crew', 'Trucks']}>
          {fcs.map((k) => {
            const st = orders.filter((o) => o.fc === k && ['NEW', 'RTD', 'MAN'].includes(o.st)).length + Math.round(800 + h01(k + 'st') * 900)
            const zones = new Set(orders.filter((o) => o.fc === k && ['RTD', 'MAN'].includes(o.st)).map(zoneOf)).size
            const trucks = FLEET.filter((f) => STATIONS[f.base]?.city === FCS[k].city && f.cap >= 600)
            return (
              <tr key={k}>
                <Td><b>{FCS[k].name}</b><br /><small className="font-mono text-muted">{HMASTER[k].code}</small></Td>
                <Td className="min-w-[140px]"><Bar pct={(st / CAPS.fc.store) * 100} /><small>{st.toLocaleString('en-IN')} / {CAPS.fc.store.toLocaleString('en-IN')}</small></Td>
                <Td className="min-w-[120px]"><Bar pct={(zones / CAPS.fc.stage) * 100} /><small>{zones} / {CAPS.fc.stage}</small></Td>
                <Td>{10 + Math.floor(h01(k + 'dc') * 6)} of 16 present</Td>
                <Td>{trucks.filter((f) => f.st === 'Active').length} of {trucks.length} free</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">FC storage includes inventory held in WMS.</p>
      </Card>
    </>
  )
}
