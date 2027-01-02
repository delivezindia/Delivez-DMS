import { STATIONS } from '@/config/scope.js'
import { NETWORK, RIDERS } from '@/data/network.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import CityMap from '@/pages/Overview/ControlTower/components/CityMap.jsx'
import { rLoad } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Card, PageHead, Table, Td } from '@/components/ui'
import { CITY, h01 } from './services/tracking.js'
import { USE_API } from '@/config/env.js'
import { LiveCrewLocation } from './components/LiveCrew.jsx'

export default function CrewLocation(props) {
  return USE_API ? <LiveCrewLocation {...props} /> : <SampleCrewLocation {...props} />
}

function SampleCrewLocation() {
  const { scope, stations, orders } = useNetwork()
  const R = stations.flatMap((k) => RIDERS[k].map((r) => [r, k]))
  const out = R.filter(([r, k]) => rLoad(r, k) > 0).length
  const h = scope.city || STATIONS[stations[0]]?.city || 'BLR'

  return (
    <>
      <PageHead title={`${out} of ${R.length} riders on the road`} sub="Last known position of each rider from the rider app, relative to their station." />
      <div className="mb-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] [&>section]:mb-0">
        <Card title="Riders">
          <Table cols={['Rider', 'Station', 'Status', 'Last ping', 'Position', 'Speed', 'Battery', 'Next stop']}>
            {R.map(([r, k]) => {
              const on = rLoad(r, k) > 0
              const hh = h01(r + k)
              const nx = NETWORK.orders.find((o) => o.st === 'OFD' && o.rider === r && o.stn === k)
              return (
                <tr key={r + k}>
                  <Td><b>{r}</b></Td><Td>{STATIONS[k].name}</Td>
                  <Td>{on ? <Badge tone="y">On run</Badge> : <Badge>At station</Badge>}</Td>
                  <Td className="whitespace-nowrap">{on ? `${Math.round(1 + hh * 6)} min ago` : '—'}</Td>
                  <Td className="whitespace-nowrap">{on ? `${(1 + hh * 5).toFixed(1)} km ${['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.floor((hh * 360) / 45)]}` : 'Station'}</Td>
                  <Td className="whitespace-nowrap">{on ? `${Math.round(8 + hh * 22)} km/h` : '0'}</Td>
                  <Td>{Math.round(35 + hh * 60)}%</Td>
                  <Td>{nx ? <AwbLink o={nx} /> : '—'}</Td>
                </tr>
              )
            })}
          </Table>
        </Card>
        <Card title={`Live map · ${CITY[h]}`}>
          <p className="mb-2 text-[13.5px] text-muted">Schematic map refreshed every 20 seconds.</p>
          <CityMap city={h} orders={orders} name={CITY[h]} />
        </Card>
      </div>
    </>
  )
}
