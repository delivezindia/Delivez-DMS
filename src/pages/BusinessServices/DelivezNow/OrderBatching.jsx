import { Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { batchCands, batches, nowM, nw } from './services/now.js'
import { say, useNow } from './components/shared.jsx'

/* ---------- Order batching ---------- */
export default function OrderBatching({ readOnly }) {
  useNow()
  const toast = useToast()
  const C = batchCands()
  const B = Object.entries(batches())
  return (
    <>
      <PageHead title="Order batching" sub="Combine compatible orders from the same merchant when the extra detour and delivery deadlines allow." />
      <Card title="Candidate batches">
        <p className="-mt-1.5 mb-2.5 text-[13.5px] text-muted">Limits: up to 2 km extra detour and at least 15 minutes left on every order.</p>
        {C.length ? (
          <Table cols={['Merchant', 'Orders', 'Detour#', 'Tightest deadline', 'Compatible', '']}>
            {C.map((x) => (
              <tr key={x.L[0].id}>
                <Td>{nowM(x.L[0])[0]}</Td><Td className="font-mono text-[13px]">{x.L.map((o) => o.id).join(', ')}</Td><Td num>{x.d.toFixed(1)} km</Td>
                <Td>{Math.round(x.slack)} min left</Td>
                <Td>{x.ok ? <span className="font-semibold text-ok">Yes</span> : <span className="font-semibold text-accent">{x.d > 2 ? 'Detour over 2 km' : 'Deadline too close'}</span>}</Td>
                <Td>{x.ok && !readOnly && <Button small variant="primary" onClick={() => say(toast, nw.batch(x.L))}>Batch</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No orders can be batched right now</Empty>}
      </Card>
      <Card title="Batches">
        {B.length ? <Table cols={['Batch', 'Orders']}>{B.map(([b, ids]) => <tr key={b}><Td className="font-mono">{b}</Td><Td className="font-mono text-[13px]">{ids.join(', ')}</Td></tr>)}</Table> : <Empty>No batches</Empty>}
      </Card>
    </>
  )
}
