import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { fT } from '@/utils/format.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { BKP, lastVerified, restoreTest } from './services/admin.js'
import { say, useMe } from './components/shared.jsx'

/* ---------- Backup and recovery ---------- */
export default function BackupRecovery({ readOnly }) {
  useNetwork()
  const { by, role } = useMe()
  const toast = useToast()
  const lv = lastVerified()
  return (
    <>
      <PageHead title="Backup and recovery" sub="Daily backups with weekly full copies, stored in a second region. A restore is tested regularly to prove backups work." actions={!readOnly && role === 'super_admin' && <Button variant="yellow" onClick={() => say(toast, restoreTest(by, role))}>Run restore test</Button>} />
      <Kpis items={[{ v: fT(BKP[0].t), l: 'Latest backup' }, { v: lv ? fT(lv.ver.t) : '—', l: 'Last verified restore', tone: lv ? 'g' : 'r' }, { v: BKP.filter((b) => /Failed/.test(b.st)).length, l: 'Retried backups (8 days)', tone: 'y' }]} />
      <Card title="Backup history">
        <Table cols={['Time', 'Type', 'Size#', 'Result', 'Recovery verification']}>
          {BKP.map((b) => <tr key={b.t}><Td>{fT(b.t)}</Td><Td>{b.ty}</Td><Td num>{b.gb} GB</Td><Td><Badge tone={/Failed/.test(b.st) ? 'y' : 'g'}>{b.st}</Badge></Td><Td className="text-[13.5px]">{b.ver ? `${fT(b.ver.t)} · ${b.ver.r} · ${b.ver.by}` : '—'}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Recovery targets and drills: <Link className="font-semibold underline" to="/offline-continuity/disaster-recovery">Offline & Continuity › Disaster recovery</Link>.</p>
      </Card>
    </>
  )
}
