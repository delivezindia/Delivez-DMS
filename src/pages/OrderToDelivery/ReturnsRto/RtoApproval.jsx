import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { rtoNo, rtoOk } from './services/returns.js'
import { useRR } from './components/parts.jsx'

export default function RtoApproval({ readOnly }) {
  const { orders, user } = useRR()
  const toast = useToast()
  const L = orders.filter((o) => o.st === 'NDR')

  return (
    <>
      <PageHead title="RTO approval" sub="Delivery attempts, customer refusal and the reason before a shipment is returned to origin." />
      <Card title="Candidates">
        {L.length ? (
          <Table cols={['Shipment', 'Attempts#', 'Last reason', 'Refused', '']}>
            {L.map((o) => (
              <tr key={o.id}>
                <Td><AwbLink o={o} /><br /><small className="text-muted">{o.cust}</small></Td>
                <Td num>{o.att || 1} of {RULE.maxAtt}</Td>
                <Td>{o.ndr?.r ?? '—'}</Td>
                <Td>{/refus/i.test(o.ndr?.r || '') ? <Badge tone="r">Yes</Badge> : 'No'}</Td>
                <Td className="whitespace-nowrap">{!readOnly && (
                  <div className="flex gap-1.5">
                    <Button small onClick={() => { rtoNo(o); toast('Back in the dispatch queue') }}>Reattempt</Button>
                    <Button small variant="red" onClick={() => { const r = rtoOk(o, user); toast(r.err || r.msg, !!r.err) }}>Approve RTO</Button>
                  </div>
                )}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No shipments waiting for an RTO decision</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Returns to origin before the attempt limit need supervisor approval.</p>
      </Card>
    </>
  )
}
