import { useAuth } from '@/context/AuthContext.jsx'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { AILOG, AIN, AIQ, aiQno, aiQok } from './services/ai.js'
import { say } from './components/shared.jsx'

/* ---------- Approval queue ---------- */
export default function ApprovalQueue({ readOnly }) {
  useNetwork()
  const { user } = useAuth()
  const toast = useToast()
  const Q = AIQ.slice().reverse()
  return (
    <>
      <PageHead title="Approval queue" sub="High-risk AI recommendations wait here for a person to approve or reject. The person who raised a request cannot approve it, and every action is re-checked against the record before it runs." />
      <Kpis items={[{ v: Q.filter((q) => q.st === 'Pending').length, l: 'Pending', tone: 'r' }, { v: Q.filter((q) => q.st === 'Approved').length, l: 'Approved' }, { v: Q.filter((q) => q.st === 'Rejected').length, l: 'Rejected' }, { v: Q.filter((q) => q.st === 'Could not apply').length, l: 'Could not apply' }]} />
      <Card title="Requests">
        {Q.length ? (
          <Table cols={['Raised', 'Engine', 'Recommendation', 'Why', 'Status', '']}>
            {Q.map((q) => (
              <tr key={q.id}>
                <Td className="whitespace-nowrap">{fT(q.t)}<br /><small className="text-muted">{q.raised}</small></Td><Td>{AIN[q.eng] ?? q.eng}</Td><Td><b>{q.r.title}</b></Td><Td className="text-[13px]">{q.r.why.map((w, i) => <div key={i}>{w}</div>)}</Td>
                <Td><Badge tone={q.st === 'Approved' ? 'g' : q.st === 'Pending' ? 'y' : q.st === 'Could not apply' ? 'r' : 'n'}>{q.st}</Badge>{q.by && <><br /><small className="text-muted">{q.by}</small></>}{q.note && <><br /><small className="text-accent">{q.note}</small></>}</Td>
                <Td className="whitespace-nowrap">{q.st === 'Pending' && !readOnly && <><Button small variant="primary" onClick={() => say(toast, aiQok(q, user))}>Approve</Button> <Button small onClick={() => say(toast, aiQno(q, user))}>Reject</Button></>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No requests yet. High-risk recommendations sent from the engine pages appear here.</Empty>}
      </Card>
      <Card title="Audit log">
        {AILOG.length ? <Table cols={['Time', 'Engine', 'Action', 'By']}>{AILOG.slice(-25).reverse().map((l, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(l.t)}</Td><Td>{AIN[l.eng] ?? '—'}</Td><Td className="text-[14px]">{l.txt}</Td><Td>{l.by}</Td></tr>)}</Table> : <Empty>No AI actions yet</Empty>}
      </Card>
    </>
  )
}
