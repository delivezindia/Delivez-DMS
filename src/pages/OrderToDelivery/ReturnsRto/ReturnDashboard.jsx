import { Badge, Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { HO, requests, rStage } from './services/returns.js'
import { RLink, useRR } from './components/parts.jsx'

const P = '/returns-rto/'

export default function ReturnDashboard() {
  const { R, rtos, orders } = useRR()
  const ids = new Set(orders.map((o) => o.id))
  const Q = requests().filter((x) => x.st === 'Requested' && ids.has(x.o))
  const n = (s) => R.filter((r) => rStage(r) === s).length

  return (
    <>
      <PageHead title="Return dashboard" sub="Customer returns and returns to origin, each with its own reverse tracking ID linked to the forward shipment." />
      <Kpis items={[
        { v: Q.length, l: 'Requested', to: `${P}return-authorisation` },
        { v: n('Approved'), l: 'Approved', to: `${P}reverse-pickup` },
        { v: n('Collected'), l: 'Collected' },
        { v: n('In transit'), l: 'In transit', to: `${P}return-routing` },
        { v: n('Received'), l: 'Received', to: `${P}return-receiving` },
        { v: rtos.length, l: 'RTO in progress', to: `${P}rto-approval` },
      ]} />
      <Card title="Reverse shipments">
        {R.length || rtos.length ? (
          <Table cols={['Reverse ID', 'Type', 'Customer', 'Reason', 'Stage']}>
            {R.map((r) => <tr key={r.id}><Td><RLink r={r} /></Td><Td>{r.type}</Td><Td>{r.cust}</Td><Td>{r.reason}</Td><Td><Badge tone={rStage(r) === 'Received' || rStage(r) === 'Closed' ? 'g' : 'b'}>{rStage(r)}</Badge></Td></tr>)}
            {rtos.map((o) => (
              <tr key={o.id}>
                <Td><span className="font-mono">R{o.awb}</span><br /><small className="text-muted">linked to {o.awb}</small></Td>
                <Td>RTO</Td><Td>{o.cust}</Td><Td>{o.ndr?.r ?? 'Undeliverable'}</Td>
                <Td><Badge tone={HO[o.id] || o.rtoRecv ? 'g' : 'b'}>{HO[o.id] || o.rtoRecv ? 'Received' : 'In transit'}</Badge></Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No reverse shipments</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Forward and reverse legs keep separate tracking IDs so each can be tracked and billed on its own.</p>
      </Card>
    </>
  )
}
