import { fo } from '@/data/hub.js'
import { Badge, Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { refundState, rfGo } from './services/returns.js'
import { useRR } from './components/parts.jsx'

export default function FinancialRecon({ readOnly }) {
  const { R } = useRR()
  const toast = useToast()
  const L = R.filter((r) => r.type === 'Return' && ['Received at FC', 'Return closed', 'QC failed'].includes(r.st))

  return (
    <>
      <PageHead title="Financial reconciliation" sub="Refund eligibility sent to OMS once the return is received and passes QC, with the Vault payment reference." />
      <Card title="Returns">
        {L.length ? (
          <Table cols={['Reverse ID', 'Order value#', 'QC', 'Refund eligibility', 'Vault reference', '']}>
            {L.map((r) => {
              const [st, tone] = refundState(r)
              return (
                <tr key={r.id}>
                  <Td className="font-mono">{r.rawb}</Td><Td num>{inr(fo(r.ord)?.val)}</Td>
                  <Td>{r.qc2?.res ?? (r.st === 'QC failed' ? 'Fail' : 'Pending')}</Td>
                  <Td><Badge tone={tone}>{st}</Badge></Td>
                  <Td className="font-mono">{r.vlt ?? '—'}</Td>
                  <Td>{st === 'Eligible' && !r.vlt && !readOnly && <Button small variant="primary" onClick={() => toast(`Sent to OMS · ${rfGo(r)}`)}>Send to OMS</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No received returns yet</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">The DMS confirms eligibility; OMS issues the refund and Vault returns the payment reference. Run Return quality check first.</p>
      </Card>
    </>
  )
}
