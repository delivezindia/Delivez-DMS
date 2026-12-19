import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { AILOG, AIN, AIQ, aiQno, aiQok } from './services/ai.js'
import { say, useRn, useUn } from './components/shared.jsx'

/* ---------- Approval queue ---------- */
export default function ApprovalQueue({ readOnly }) {
  useNetwork()
  const rn = useRn()
  const un = useUn()
  const toast = useToast()
  const Q = AIQ.slice().reverse()
  return (
    <>
      <PageHead title="Approval queue" sub="High-risk AI recommendations wait here for a person to approve or reject. Nothing high-risk is applied automatically." />
      <Kpis items={[{ v: Q.filter((q) => q.st === 'Pending').length, l: 'Pending', tone: 'r' }, { v: Q.filter((q) => q.st === 'Approved').length, l: 'Approved', tone: 'g' }, { v: Q.filter((q) => q.st === 'Rejected').length, l: 'Rejected' }]} />
      <Card title="Requests">
        <Table empty cols={['Raised', 'Engine', 'Recommendation', 'Why', 'Status', '']}>
          {Q.map((q) => (
            <tr key={q.id}>
              <Td className="whitespace-nowrap">{fT(q.t)}</Td><Td>{AIN[q.eng] ?? q.eng}</Td><Td><b>{q.r.title}</b></Td><Td className="text-[13px]">{q.r.why.map((w, i) => <div key={i}>{w}</div>)}</Td>
              <Td><Badge tone={q.st === 'Approved' ? 'g' : q.st === 'Rejected' ? 'n' : 'y'}>{q.st}</Badge>{q.by && <><br /><small className="text-muted">{q.by}</small></>}</Td>
              <Td className="whitespace-nowrap">{q.st === 'Pending' && !readOnly && <><Button small variant="primary" onClick={() => say(toast, aiQok(q, rn, un))}>Approve</Button> <Button small onClick={() => aiQno(q, rn)}>Reject</Button></>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Audit log">
        <Table empty cols={['Time', 'Engine', 'Action', 'By']}>{AILOG.slice(-25).reverse().map((l, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(l.t)}</Td><Td>{AIN[l.eng] ?? '—'}</Td><Td className="text-[14px]">{l.txt}</Td><Td>{l.by}</Td></tr>)}</Table>
      </Card>
    </>
  )
}
