import { useNavigate } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { drDrill, lastDrill } from './services/offline.js'
import { say } from './components/shared.jsx'

/* ---------- Disaster recovery ---------- */
const PROTECT = [
  ['Database replication to standby region (Hyderabad)', 'Live · 3 s behind'],
  ['Point-in-time backups', 'Every 5 min · kept 35 days'],
  ['Daily full backup', 'Today 02:00 · verified'],
  ['Object storage (POD photos, documents)', 'Cross-region copy · versioned'],
  ['Crew app offline store', 'Per device, encrypted'],
  ['Restore test', 'Monthly · last passed'],
]

export default function DisasterRecovery({ readOnly }) {
  useNetwork()
  const toast = useToast()
  const nav = useNavigate()
  return (
    <>
      <PageHead title="Disaster recovery" sub="Backups, the standby region and recovery tests. Runbooks for each scenario are in Security › Business continuity." />
      <Kpis items={[{ v: '5 min', l: 'Recovery point target' }, { v: '1 h', l: 'Recovery time target' }, { v: fT(lastDrill()), l: 'Last failover test' }]} />
      <Card title="Protection">
        <Table cols={['Item', 'Status']}>
          {PROTECT.map(([a, b]) => <tr key={a}><Td>{a}</Td><Td>{b}</Td></tr>)}
        </Table>
      </Card>
      <div className="flex flex-wrap gap-2">
        {!readOnly && <Button variant="red" onClick={() => say(toast, drDrill())}>Run failover drill</Button>}
        <Button onClick={() => nav('/security-risk/business-continuity')}>Continuity runbooks</Button>
      </div>
    </>
  )
}
