import { STATIONS } from '@/config/scope.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { trSet } from '@/pages/WorkforceFleet/CrewManagement/services/crew.js'
import { TRREQ, courseName, trainingRows } from './services/quality.js'

/* ---------- Training requirements ---------- */
export default function TrainingReq({ readOnly }) {
  const { stations } = useNetwork()
  const toast = useToast()
  const R = trainingRows(stations)
  const gap = R.filter((r) => r.st !== 'Certified')
  return (
    <>
      <PageHead title="Training requirements" sub="Mandatory training for each role, who is due, and scheduling refresher sessions. Records are shared with Crew management › Training." />
      <Kpis items={[{ v: R.filter((r) => r.st === 'Certified').length, l: 'Certified' }, { v: R.filter((r) => r.st === 'Expiring').length, l: 'Expiring in 30 days' }, { v: R.filter((r) => r.st === 'Expired').length, l: 'Expired', tone: 'r' }, { v: R.filter((r) => r.st === 'Not trained').length, l: 'Not trained', tone: 'r' }, { v: R.filter((r) => r.st === 'Enrolled').length, l: 'Session booked' }]} />
      <Card title="Required by role">
        <Table cols={['Role', 'Mandatory training']}>{Object.entries(TRREQ).map(([r, L]) => <tr key={r}><Td><b>{r}</b></Td><Td>{L.map(courseName).join(', ')}</Td></tr>)}</Table>
      </Card>
      <Card title={`Gaps · ${gap.length}`}>
        {gap.length ? (
          <Table cols={['Employee', 'Training', 'Status', '']}>
            {gap.slice(0, 80).map(({ c, k, n, t, st }) => <tr key={c.id + k}><Td><b>{c.n}</b><br /><small className="text-muted">{c.r} · {STATIONS[c.stn].name}</small></Td><Td>{n}</Td><Td><Badge tone={st === 'Expired' ? 'r' : st === 'Enrolled' ? 'b' : 'y'}>{st === 'Enrolled' ? 'Session booked' : st}</Badge>{t.exp && <><br /><small className="text-muted">{st === 'Expired' ? 'Expired' : 'Expires'} {fD(t.exp)}</small></>}{t.at && <><br /><small className="text-muted">Session {fD(t.at)}</small></>}</Td><Td className="whitespace-nowrap">{!readOnly && <>{st !== 'Enrolled' && <Button small onClick={() => toast(trSet(c, k, false))}>Book session</Button>} <Button small variant="primary" onClick={() => toast(trSet(c, k, true))}>Mark passed</Button></>}</Td></tr>)}
          </Table>
        ) : <Empty>Everyone is certified</Empty>}
      </Card>
    </>
  )
}
