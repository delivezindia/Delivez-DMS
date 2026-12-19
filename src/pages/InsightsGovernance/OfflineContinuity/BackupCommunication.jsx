import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { channels, commTest } from './services/offline.js'
import { say } from './components/shared.jsx'

/* ---------- Backup communication ---------- */
export default function BackupCommunication({ readOnly }) {
  useNetwork()
  const toast = useToast()
  return (
    <>
      <PageHead title="Backup communication channels" sub="How crews and hubs stay in touch when the main network fails." />
      <Card title="Channels">
        <Table cols={['Channel', 'Status', 'Used for', '']}>
          {channels().map((c) => <tr key={c[0]} className={c[1] === 'Down' ? '[&>td]:bg-[#fde8ea]' : ''}><Td className="font-semibold">{c[0]}</Td><Td><Badge tone={c[1] === 'Up' ? 'g' : 'r'}>{c[1]}</Badge></Td><Td>{c[2]}</Td><Td>{!readOnly && <Button small onClick={() => say(toast, commTest(c))}>Test</Button>}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
