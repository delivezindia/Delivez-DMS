import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Empty, Grid, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { COMMLOG, channels, commTest } from './services/offline.js'
import { say, useBy } from './components/shared.jsx'

/* ---------- Backup communication ---------- */
export default function BackupCommunication({ readOnly }) {
  useNetwork()
  const by = useBy()
  const toast = useToast()
  const C = channels()
  return (
    <>
      <PageHead title="Backup communication channels" sub="How crews and hubs stay in touch when the main network fails." />
      <Kpis items={[{ v: C.filter((c) => c[1] === 'Up').length, l: 'Up', tone: 'g' }, { v: C.filter((c) => c[1] === 'Degraded').length, l: 'Degraded', tone: 'y' }, { v: C.filter((c) => c[1] === 'Down').length, l: 'Down', tone: 'r' }]} />
      <Grid cols="g21">
        <Card title="Channels">
          <Table cols={['Channel', 'Status', 'Used for', '']}>
            {C.map((c) => <tr key={c[0]} className={c[1] === 'Down' ? 'bg-accent/5' : ''}><Td>{c[0]}</Td><Td><Badge tone={c[1] === 'Up' ? 'g' : c[1] === 'Down' ? 'r' : 'y'}>{c[1]}</Badge></Td><Td>{c[2]}</Td><Td>{!readOnly && <Button small onClick={() => say(toast, commTest(c, by))}>Test</Button>}</Td></tr>)}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">SMS and WhatsApp follow the gateway status in Security › Business continuity; mobile data and broadband go down with offline mode.</p>
        </Card>
        <Card title="Test log">
          {COMMLOG.length ? (
            <Table cols={['When', 'Channel', 'Result']}>
              {COMMLOG.slice(-12).reverse().map((x, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(x.t)}</Td><Td>{x.c}</Td><Td>{x.r}</Td></tr>)}
            </Table>
          ) : <Empty>No tests yet</Empty>}
        </Card>
      </Grid>
    </>
  )
}
