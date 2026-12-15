import { fo } from '@/data/hub.js'
import { Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { finQc, rfGo } from './services/returns.js'
import { RLink, Sub, useRR } from './components/parts.jsx'

export default function FinancialRecon({ readOnly }) {
  const { R, user } = useRR()
  const toast = useToast()
  const L = R.filter((r) => r.type === 'Return' && ['Received at FC', 'Return closed'].includes(r.st))

  return (
    <>
      <PageHead title="Financial reconciliation" sub="Refund eligibility sent to OMS once the return is received and passes QC, with the Vault payment reference." />
      <Card title="Returns">
        <Sub>The DMS confirms eligibility; OMS issues the refund and Vault returns the payment reference.</Sub>
        {L.length ? (
          <Table cols={['Reverse ID', 'Order value#', 'QC', 'Refund eligibility', 'Vault reference', '']}>
            {L.map((r) => {
              const qc = finQc(r)
              const el = qc === 'Pass'
              return (
                <tr key={r.id}>
                  <Td><RLink r={r} /></Td><Td num>{inr(fo(r.ord)?.val ?? 0)}</Td>
                  <Td>{qc}</Td>
                  <Td>{el ? <span className="text-ok">Eligible</span> : qc === 'Fail' ? <span className="font-semibold text-accent">Not eligible</span> : 'Waiting for QC'}</Td>
                  <Td className="font-mono">{r.vlt || '—'}</Td>
                  <Td>{el && !r.vlt && !readOnly && <Button small variant="primary" onClick={() => toast(`Sent to OMS · ${rfGo(r, user.name)}`)}>Send to OMS</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No received returns yet</Empty>}
      </Card>
    </>
  )
}
