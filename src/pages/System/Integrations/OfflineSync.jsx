import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { phoneSync, phones } from '@/pages/InsightsGovernance/OfflineContinuity/services/offline.js'
import { ago, say, useMe } from './components/shared.jsx'

/* ---------- Offline sync ---------- */
export default function OfflineSync({ readOnly }) {
  const { stations } = useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const L = phones(stations)
  return (
    <>
      <PageHead title="Offline synchronisation" sub="The crew app keeps working without network: scans, POD and cash are stored on the phone and synced in order when it reconnects." />
      <Kpis items={[{ v: L.filter((x) => !x.down).length, l: 'Online', tone: 'g' }, { v: L.filter((x) => x.down).length, l: 'Offline', tone: 'r', to: '/offline-continuity/offline-operations' }, { v: L.reduce((a, x) => a + x.q, 0), l: 'Events waiting on phones' }]} />
      <Card title="Crew phones">
        <Table cols={['Rider', 'Station', 'Connection', 'Events queued#', 'Last sync', '']}>
          {L.map((x) => <tr key={x.r} className={x.q ? 'bg-accent/5' : ''}><Td className="font-semibold">{x.r}</Td><Td>{x.k}</Td><Td><Badge tone={x.down ? 'r' : 'g'}>{x.down ? 'Offline' : 'Online'}</Badge></Td><Td num>{x.q}</Td><Td>{ago(x.last)}</Td><Td>{!readOnly && x.q > 0 && <Button small disabled={x.down} onClick={() => say(toast, phoneSync(x, by))}>Sync now</Button>}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Events are timestamped on the phone, replayed in order and checked for conflicts. The same queue is shown in Offline &amp; Continuity › Offline operations.</p>
      </Card>
    </>
  )
}
