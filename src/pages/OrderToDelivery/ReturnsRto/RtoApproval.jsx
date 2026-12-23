import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { rtoNo, rtoOk } from './services/returns.js'
import { Sub, useRR } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveRtoApproval } from '@/pages/OrderToDelivery/ExceptionsNdr/components/LiveNdr.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function RtoApproval(props) {
  return USE_API ? <LiveRtoApproval {...props} /> : <SampleRtoApproval {...props} />
}

function SampleRtoApproval({ readOnly }) {
  const { orders, user } = useRR()
  const toast = useToast()
  const L = orders.filter((o) => o.st === 'NDR')

  return (
    <>
      <PageHead title="RTO approval" sub="Delivery attempts, customer refusal and the reason before a shipment is returned to origin." />
      <Card title="Candidates">
        <Sub>Returns to origin before the attempt limit need supervisor approval.</Sub>
        {L.length ? (
          <Table cols={['Shipment', 'Attempts#', 'Last reason', 'Refused', '', '']}>
            {L.map((o) => (
              <tr key={o.id}>
                <Td><AwbLink o={o} /><br /><small className="text-muted">{o.cust}</small></Td>
                <Td num>{o.att || 1} of {RULE.maxAtt}</Td>
                <Td>{o.ndr?.r || ''}</Td>
                <Td>{/refus/i.test(o.ndr?.r || '') ? <Badge tone="r">Yes</Badge> : 'No'}</Td>
                <Td>{!readOnly && <Button small onClick={() => { rtoNo(o, user.name); toast('Back in the dispatch queue') }}>Reattempt</Button>}</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => { const r = rtoOk(o, user); if (r) toast(r.msg) }}>Approve RTO</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No shipments waiting for an RTO decision</Empty>}
      </Card>
    </>
  )
}
