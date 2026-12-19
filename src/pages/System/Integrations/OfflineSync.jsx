import { useNetwork } from '@/hooks/useNetwork.js'
import { STATIONS } from '@/config/scope.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { lcAgo, offSync, offl } from './services/integrations.js'
import { Cap, od, say, useMe } from './components/shared.jsx'

/* ---------- Offline synchronisation ---------- */
export default function OfflineSync({ readOnly }) {
  const { stations } = useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const L = offl(stations)
  return (
    <>
      <PageHead title="Offline synchronisation" sub="Crew app keeps working without network: scans, POD and cash are stored on the phone and synced in order when it reconnects." />
      <Kpis items={[{ v: L.filter((x) => x.on).length, l: 'Online', tone: 'g' }, { v: L.filter((x) => !x.on).length, l: 'Offline', tone: 'r' }, { v: L.reduce((a, x) => a + x.q, 0), l: 'Events waiting on devices' }]} />
      <Card title="Devices">
        <Table cols={['Rider', 'Station', 'Connection', 'Events queued#', 'Last sync', '']}>
          {L.map((x) => (
            <tr key={x.r} className={od(x.q)}>
              <Td className="font-semibold">{x.r}</Td><Td>{STATIONS[x.k].name}</Td>
              <Td>{x.on ? <Badge tone="g">Online</Badge> : <Badge tone="r">Offline {lcAgo(x.since)}</Badge>}</Td>
              <Td num>{x.q}</Td><Td className="whitespace-nowrap">{lcAgo(x.last)} ago</Td>
              <Td>{!readOnly && x.q > 0 && <Button small onClick={() => say(toast, offSync(x, by))}>Sync now</Button>}</Td>
            </tr>
          ))}
        </Table>
        <Cap>Events are timestamped on the device, replayed in order, and checked for conflicts (for example a shipment cancelled while the rider was offline).</Cap>
      </Card>
    </>
  )
}
