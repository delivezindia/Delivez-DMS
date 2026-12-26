import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { USE_API } from '@/config/env.js'
import { LiveStaging } from './components/LiveHub.jsx'
import { HUBS } from '@/data/network.js'
import { bagOf, dest, fo, hubKind } from '@/data/hub.js'
import { Badge, Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { fT } from '@/utils/format.js'
import { zoneOf } from './services/hubOps.js'
import { HubSelect, UBar, useHub } from './components/parts.jsx'

const hrs = (t) => (Date.now() - t) / 3600e3
// Artifact lcAgo: minutes under an hour, hours under two days, then days.
const wait = (t) => {
  const h = hrs(t)
  return h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} d`
}

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function Staging(props) {
  return USE_API ? <LiveStaging {...props} /> : <SampleStaging {...props} />
}

function SampleStaging() {
  const { hub: k, cityOK, orders, MF } = useHub()
  const kd = hubKind(k)
  let items
  if (kd === 'ds') {
    items = orders.filter((o) => o.stn === k && o.st === 'DS').map((o) => ({
      id: o.id, o, zone: zoneOf(o).replace('STG', 'BAY'), dest: o.pin, ready: !!o.awb && !o.dapp && !o.hold, why: o.dapp ? 'Awaiting dispatch approval' : o.hold ? 'On hold' : '', since: o.ev.at(-1).t, sla: o.sla,
    }))
  } else {
    const bags = MF.filter((m) => (kd === 'fc' ? m.fc === k : FCS[m.fc]?.city === k) && ['Closed', 'Ready to seal', 'Open'].includes(m.st) && !m.trip)
    items = bags.map((m) => {
      const os = m.ids.map(fo).filter(Boolean)
      const ewbOk = os.every((o) => o.val <= 50000 || o.ewb)
      return { id: m.id, m, zone: `STG-${String.fromCharCode(65 + (Math.abs([...Object.keys(STATIONS), ...Object.keys(HUBS)].indexOf(m.to)) % 6))}`, dest: dest(m.to), ready: m.st === 'Closed' && ewbOk, why: m.st !== 'Closed' ? 'Not sealed' : ewbOk ? '' : 'E-way bill missing', since: m.ct || m.t, sla: Math.min(...os.map((o) => o.sla)) }
    })
  }
  items.sort((a, b) => a.since - b.since)
  const zones = {}
  items.forEach((x) => (zones[x.zone] ??= []).push(x))
  const cap = kd === 'ds' ? 6 : 4

  return (
    <>
      <PageHead title="Staging" sub="Shipments and bags in each staging zone, whether they are ready to go out, and how long they have waited." actions={<HubSelect cityOK={cityOK} value={k} />} />
      <Kpis items={[{ v: items.length, l: 'In staging' }, { v: items.filter((x) => x.ready).length, l: 'Ready' }, { v: items.filter((x) => !x.ready).length, l: 'Not ready' }, { v: items.filter((x) => hrs(x.since) > 4).length, l: 'Waiting over 4 h', tone: items.some((x) => hrs(x.since) > 4) ? 'r' : '' }]} />
      <Card title="Zones">
        {items.length ? (
          <Table cols={['Zone', 'Items#', 'Ready#', 'Longest wait', 'Utilisation']}>
            {Object.entries(zones).sort().map(([z, L]) => (
              <tr key={z}><Td className="font-mono font-bold">{z}</Td><Td num>{L.length}</Td><Td num>{L.filter((x) => x.ready).length}</Td><Td>{wait(Math.min(...L.map((x) => x.since)))}</Td><Td className="min-w-[120px]"><UBar u={Math.min(100, Math.round((L.length / cap) * 100))} /></Td></tr>
            ))}
          </Table>
        ) : <Empty>Nothing in staging</Empty>}
      </Card>
      <Card title="Items">
        {items.length > 0 && (
          <Table cols={['Item', 'Zone', 'Destination', 'Readiness', 'Waiting', 'SLA']}>
            {items.map((x) => (
              <tr key={x.id}>
                <Td>{x.o ? <ShipLink o={x.o} /> : <span className="font-mono">{bagOf(x.m)}</span>}</Td>
                <Td className="font-mono">{x.zone}</Td>
                <Td>{x.dest}</Td>
                <Td>{x.ready ? <Badge tone="g">Ready</Badge> : <Badge tone="y">{x.why}</Badge>}</Td>
                <Td className={hrs(x.since) > 4 ? 'font-semibold text-accent' : ''}>{wait(x.since)}</Td>
                <Td className="whitespace-nowrap">{fT(x.sla)}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  )
}
