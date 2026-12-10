import { bagOf, hubKind } from '@/data/hub.js'
import { Badge, Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { fT } from '@/utils/format.js'
import { capOf, stagingItems } from './services/hubOps.js'
import { Bar, HubSelect, useHub } from './components/parts.jsx'

const hrs = (t) => (Date.now() - t) / 3600e3
const wait = (t) => {
  const h = hrs(t)
  return h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${h.toFixed(1)} h` : `${Math.round(h / 24)} d`
}

export default function Staging() {
  const { hub: k, cityOK, orders } = useHub()
  const kd = hubKind(k)
  const items = stagingItems(k, orders).sort((a, b) => a.since - b.since)
  const zones = {}
  items.forEach((x) => (zones[x.zone] ??= []).push(x))
  const zoneCap = Math.max(1, Math.round(capOf(k).stage / (kd === 'ds' ? 12 : 6)))

  return (
    <>
      <PageHead title="Staging" sub={kd === 'ds' ? 'Shipments on each sorting bay waiting to go out with a rider, whether they are ready and how long they have waited.' : 'Bags in each staging zone waiting to be loaded, whether they are ready to go out and how long they have waited.'} actions={<HubSelect cityOK={cityOK} value={k} />} />
      <Kpis items={[{ v: items.length, l: 'In staging' }, { v: items.filter((x) => x.ready).length, l: 'Ready' }, { v: items.filter((x) => !x.ready).length, l: 'Not ready' }, { v: items.filter((x) => hrs(x.since) > 4).length, l: 'Waiting over 4 h', tone: items.some((x) => hrs(x.since) > 4) ? 'r' : '' }]} />
      <Card title={kd === 'ds' ? 'Bays' : 'Zones'}>
        {items.length ? (
          <Table cols={[kd === 'ds' ? 'Bay' : 'Zone', 'Items#', 'Ready#', 'Longest wait', 'Utilisation']}>
            {Object.entries(zones).sort(([a], [b]) => a.localeCompare(b)).map(([z, L]) => (
              <tr key={z}><Td className="font-mono font-bold">{z}</Td><Td num>{L.length}</Td><Td num>{L.filter((x) => x.ready).length}</Td><Td>{wait(Math.min(...L.map((x) => x.since)))}</Td><Td className="min-w-[120px]"><Bar pct={(L.length / zoneCap) * 100} /><small>{L.length} of {zoneCap}</small></Td></tr>
            ))}
          </Table>
        ) : <Empty>Nothing in staging</Empty>}
      </Card>
      {items.length > 0 && (
        <Card title="Items" scroll>
          <Table cols={['Item', kd === 'ds' ? 'Bay' : 'Zone', 'Destination', 'Readiness', 'Waiting', 'SLA']}>
            {items.map((x) => (
              <tr key={x.id}>
                <Td>{x.o ? <ShipLink o={x.o} /> : <span className="font-mono">{bagOf(x.m)}</span>}</Td>
                <Td className="font-mono">{x.zone}</Td>
                <Td>{x.dest}</Td>
                <Td>{x.ready ? <Badge tone="g">Ready</Badge> : <Badge tone="y">{x.why}</Badge>}</Td>
                <Td className={hrs(x.since) > 4 ? 'font-semibold text-accent' : ''}>{wait(x.since)}</Td>
                <Td className="whitespace-nowrap">{x.sla ? fT(x.sla) : '—'}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  )
}
