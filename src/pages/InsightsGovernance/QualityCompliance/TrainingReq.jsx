import { STATIONS } from '@/config/scope.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { TRREQ, courseName, trSchedule, trainingRows } from './services/quality.js'

/* ---------- Training requirements ---------- */
export default function TrainingReq({ readOnly }) {
  const { stations } = useNetwork()
  const toast = useToast()
  const rows = trainingRows(stations)
  const gap = rows.filter((r) => r.t.st !== 'Certified')
  return (
    <>
      <PageHead title="Training requirements" sub="Mandatory training for each role, who is due, and scheduling refresher sessions." />
      <Kpis items={[{ v: rows.length - gap.length, l: 'Certified' }, { v: gap.filter((r) => r.t.st === 'Expired').length, l: 'Expired', tone: 'r' }, { v: gap.filter((r) => r.t.st !== 'Expired' && r.t.st !== 'Scheduled').length, l: 'Not trained' }, { v: gap.filter((r) => r.t.st === 'Scheduled').length, l: 'Scheduled' }]} />
      <Card title="Required by role">
        <Table cols={['Role', 'Required training']}>{Object.entries(TRREQ).map(([r, L]) => <tr key={r}><Td>{r}</Td><Td>{L.map(courseName).join(', ')}</Td></tr>)}</Table>
      </Card>
      <Card title="Gaps">
        {gap.length ? (
          <Table cols={['Employee', 'Training', 'Status', '']}>
            {gap.map(({ c, k, n, t }) => <tr key={c.id + k}><Td>{c.n}<br /><small className="text-muted">{c.r} · {STATIONS[c.stn].name}</small></Td><Td>{n}</Td><Td><Badge tone={t.st === 'Expired' ? 'r' : t.st === 'Scheduled' ? 'b' : 'y'}>{t.st}</Badge>{t.d && <><br /><small className="text-muted">{fD(t.d)}</small></>}</Td><Td>{t.st !== 'Scheduled' && !readOnly && <Button small onClick={() => toast(`Session scheduled for ${fD(trSchedule(c, k))}`)}>Schedule session</Button>}</Td></tr>)}
          </Table>
        ) : <Empty>Everyone is certified</Empty>}
      </Card>
    </>
  )
}
