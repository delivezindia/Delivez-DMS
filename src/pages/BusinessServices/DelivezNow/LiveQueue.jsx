import { bump } from '@/data/store.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { lcAgo } from '@/pages/OrderToDelivery/CourierBags/components/parts.jsx'
import { Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { CATS, NOWO, NOW_UI, cat, isOpen, nowDue, nowM } from './services/now.js'
import { St, hm, useNow } from './components/shared.jsx'

/* ---------- Live order queue ---------- */
export default function LiveQueue() {
  useNow()
  const f = NOW_UI.f
  const L = NOWO.filter((o) => f === 'All' || cat(o) === f).sort((a, b) => nowDue(a) - nowDue(b))
  return (
    <>
      <PageHead title="Delivez Now · live order queue" sub="Orders from food, grocery, pharmacy and other local stores, delivered straight from merchant to customer with no warehouse or hub scans." />
      <Kpis items={CATS.map((c) => ({ v: NOWO.filter((o) => cat(o) === c && isOpen(o)).length, l: c }))} />
      <Segment value={f} onChange={(k) => { NOW_UI.f = k; bump() }} items={[['All', 'All'], ...CATS.map((c) => [c, c])]} />
      <Card title="Orders">
        <Table cols={['Order', 'Merchant', 'Customer', 'Placed', 'Status', 'Promised by']}>
          {L.map((o) => (
            <tr key={o.id}>
              <Td className="font-mono">{o.id}</Td>
              <Td>{nowM(o)[0]}<br /><small className="text-muted">{cat(o)} · {nowM(o)[1]}</small></Td>
              <Td>{o.cust}<br /><small className="text-muted">{o.items} items · {inr(o.val)}</small></Td>
              <Td className="whitespace-nowrap">{lcAgo(o.t)} ago</Td><Td><St o={o} /></Td>
              <Td className="whitespace-nowrap">{hm(nowDue(o))}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
