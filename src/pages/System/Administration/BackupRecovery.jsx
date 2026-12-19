import { useNetwork } from '@/hooks/useNetwork.js'
import { fT } from '@/utils/format.js'
import { Badge, Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { BKP, restoreTest, verTxt } from './services/admin.js'
import { AdTabs, say, useMe } from './components/shared.jsx'

/* ---------- Backup and recovery (artifact ad-bkp) ---------- */
export default function BackupRecovery({ readOnly }) {
  useNetwork()
  const { by, role } = useMe()
  const toast = useToast()
  return (
    <>
      <AdTabs />
      <PageHead title="Backup and recovery" sub="Daily backups with weekly full copies, stored in a second region. A restore is tested regularly to prove backups work." actions={!readOnly && role === 'super_admin' && <Button variant="yellow" onClick={() => say(toast, restoreTest(by))}>Run restore test</Button>} />
      <Card title="Backup history">
        <Table cols={['Time', 'Type', 'Size', 'Result', 'Recovery verification']}>
          {BKP.map((b) => <tr key={b.t}><Td>{fT(b.t)}</Td><Td>{b.ty}</Td><Td>{b.sz}</Td><Td><Badge tone={/Failed/.test(b.st) ? 'y' : 'g'}>{b.st}</Badge></Td><Td><small>{verTxt(b)}</small></Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
