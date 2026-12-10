import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { FLEET } from '@/data/fleet.js'
import { HUBS, NETWORK } from '@/data/network.js'
import { HMASTER, MFS, bayOf, gt, hubName, zoneOf } from '@/data/hub.js'
import { Badge, Card, Empty, PageHead, Table, Td } from '@/components/ui'
import { CAPS, atGateway, crewOf, h01, stationVehiclesFree } from './services/hubOps.js'
import { Bar, useHub } from './components/parts.jsx'

const WARN = 85 // % at which a facility is "getting full"
const pc = (a, b) => Math.round((a / Math.max(1, b)) * 100)

// Physical occupancy: every shipment in the building, whatever the header date range or business.
export default function HubCapacity() {
  const { stations, cityOK, scope } = useHub()
  const os = NETWORK.orders
  const fcs = Object.keys(FCS).filter((k) => (scope.hub ? k === scope.hub : cityOK(FCS[k].city)))
  const gws = Object.keys(HUBS).filter((k) => !scope.hub && cityOK(k))
  const busyTrucks = new Set(NETWORK.trips.filter((t) => t.st !== 'Arrived').map((t) => t.veh))

  const S = stations.map((k) => {
    const st = os.filter((o) => o.stn === k && !o.hl && ((o.st === 'INB' && !atGateway(o)) || ['DS', 'HOLD', 'NDR'].includes(o.st))).length
    const bays = new Set(os.filter((o) => o.stn === k && o.st === 'DS' && !o.hl).map(bayOf)).size
    return { k, st, bays, crew: crewOf(k), veh: stationVehiclesFree(k) }
  })
  const F = fcs.map((k) => {
    const wms = Math.round(800 + h01(k + 'st') * 900)
    const st = os.filter((o) => o.fc === k && ['NEW', 'RTD', 'MAN'].includes(o.st)).length + wms
    const zones = new Set(os.filter((o) => o.fc === k && ['RTD', 'MAN'].includes(o.st)).map(zoneOf)).size
    const trucks = FLEET.filter((v) => STATIONS[v.base]?.city === FCS[k].city && v.cap >= 600)
    const crewT = 4 + HMASTER[k].docks * 2
    return { k, st, wms, zones, crew: [Math.min(crewT, Math.round(crewT * (0.75 + h01(k + 'dc') * 0.25))), crewT], trucks: [trucks.filter((v) => v.st === 'Active' && !busyTrucks.has(v.id)).length, trucks.length] }
  })
  const G = gws.map((k) => {
    const st = os.filter((o) => atGateway(o) && gt(o.trip)?.to === k).length
    const bags = MFS.filter((m) => m.to === k && m.st === 'Received' && !m.xd && !m.deb).length
    return { k, st, bags }
  })
  const warn = [
    ...S.flatMap((x) => [pc(x.st, CAPS.stn.store) >= WARN && `${STATIONS[x.k].name}: storage ${pc(x.st, CAPS.stn.store)}%`, pc(x.bays, CAPS.stn.bays) >= WARN && `${STATIONS[x.k].name}: sorting bays ${pc(x.bays, CAPS.stn.bays)}%`]),
    ...F.flatMap((x) => [pc(x.st, CAPS.fc.store) >= WARN && `${FCS[x.k].name}: storage ${pc(x.st, CAPS.fc.store)}%`, pc(x.zones, CAPS.fc.zones) >= WARN && `${FCS[x.k].name}: staging ${pc(x.zones, CAPS.fc.zones)}%`]),
    ...G.map((x) => pc(x.st, CAPS.gw.store) >= WARN && `${hubName(x.k)}: storage ${pc(x.st, CAPS.gw.store)}%`),
  ].filter(Boolean)

  return (
    <>
      <PageHead title="Hub capacity" sub="Storage, staging, crew and vehicle availability at every facility in scope." />
      {warn.length > 0 ? (
        <div className="mb-4 rounded-lg border-[1.5px] border-accent bg-[#fde8ea] px-4 py-3">
          <b className="text-accent">Getting full (over {WARN}%)</b>
          <ul className="mt-1 list-disc pl-5 text-sm">{warn.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      ) : <p className="mb-4 text-sm"><Badge tone="g">No facility over {WARN}%</Badge></p>}
      <Card title="Delivery stations">
        {S.length ? (
          <Table cols={['Station', 'Storage', 'Sorting bays', 'Crew', 'Vehicles']}>
            {S.map(({ k, st, bays, crew, veh }) => (
              <tr key={k}>
                <Td><b>{STATIONS[k].name}</b><br /><small className="font-mono text-muted">{HMASTER[k].code}</small></Td>
                <Td className="min-w-[140px]"><Bar pct={pc(st, CAPS.stn.store)} /><small>{st} / {CAPS.stn.store}</small></Td>
                <Td className="min-w-[120px]"><Bar pct={pc(bays, CAPS.stn.bays)} /><small>{bays} / {CAPS.stn.bays} bays in use</small></Td>
                <Td>{crew[0]} of {crew[1]} present</Td>
                <Td>{veh[0]} of {veh[1]} free</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No delivery stations in this scope</Empty>}
      </Card>
      {G.length > 0 && (
        <Card title="Gateway hubs">
          <Table cols={['Gateway', 'Storage', 'Bags waiting#', 'Docks#']}>
            {G.map(({ k, st, bags }) => (
              <tr key={k}>
                <Td><b>{hubName(k)}</b><br /><small className="font-mono text-muted">{HMASTER[k].code}</small></Td>
                <Td className="min-w-[140px]"><Bar pct={pc(st, CAPS.gw.store)} /><small>{st.toLocaleString('en-IN')} / {CAPS.gw.store.toLocaleString('en-IN')}</small></Td>
                <Td num>{bags}</Td>
                <Td num>{HMASTER[k].docks}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
      <Card title="Fulfilment centres">
        {F.length ? (
          <Table cols={['FC', 'Storage', 'Staging zones', 'Dock crew', 'Trucks']}>
            {F.map(({ k, st, zones, crew, trucks }) => (
              <tr key={k}>
                <Td><b>{FCS[k].name}</b><br /><small className="font-mono text-muted">{HMASTER[k].code}</small></Td>
                <Td className="min-w-[140px]"><Bar pct={pc(st, CAPS.fc.store)} /><small>{st.toLocaleString('en-IN')} / {CAPS.fc.store.toLocaleString('en-IN')}</small></Td>
                <Td className="min-w-[120px]"><Bar pct={pc(zones, CAPS.fc.zones)} /><small>{zones} / {CAPS.fc.zones}</small></Td>
                <Td>{crew[0]} of {crew[1]} present</Td>
                <Td>{trucks[0]} of {trucks[1]} free</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No fulfilment centres in this scope</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">FC storage includes inventory held in WMS (sample). Trucks free = active trucks not on a trip that is still running.</p>
      </Card>
    </>
  )
}
