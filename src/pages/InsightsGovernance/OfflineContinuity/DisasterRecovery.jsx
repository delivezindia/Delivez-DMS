import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { drDrill, drTargets, lastDrill } from './services/offline.js'
import { say, useBy } from './components/shared.jsx'

/* ---------- Disaster recovery ---------- */
const PROTECT = [
  ['Database replication to the standby region (Hyderabad)', 'Live · a few seconds behind'],
  ['Point-in-time backups', 'Every 5 min · kept 35 days'],
  ['Scheduled backups', 'Daily incremental at 02:00 · weekly full on Sunday'],
  ['Object storage (POD photos, documents)', 'Cross-region copy · versioned'],
  ['Crew app offline store', 'Per device, encrypted'],
  ['Restore test', 'Monthly · from the latest full backup'],
]

export default function DisasterRecovery({ readOnly }) {
  useNetwork()
  const by = useBy()
  const toast = useToast()
  const { rto, rpo } = drTargets()
  const d = lastDrill()
  const old = Date.now() - d > 90 * 864e5
  return (
    <>
      <PageHead title="Disaster recovery" sub="Backups, the standby region and recovery tests. Runbooks for each scenario are in Security › Business continuity." actions={!readOnly && <Button onClick={() => say(toast, drDrill(by))}>Record failover drill</Button>} />
      <Kpis items={[{ v: rpo, l: 'Recovery point target (data loss)' }, { v: rto, l: 'Recovery time target' }, { v: fT(d), l: old ? 'Last failover drill · over 90 days' : 'Last failover drill', tone: old ? 'r' : 'g', to: '/security-risk/business-continuity' }]} />
      <Card title="Protection">
        <Table cols={['Layer', 'Setting']}>
          {PROTECT.map(([a, b]) => <tr key={a}><Td>{a}</Td><Td>{b}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Targets and drill history are the &quot;Cloud region failure&quot; plan in <Link className="font-semibold underline" to="/security-risk/business-continuity">Security › Business continuity</Link>, so both screens always agree.</p>
      </Card>
    </>
  )
}
