import { Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { requests, rStage, rtoIn } from './services/returns.js'
import { RLink, RtoLink, Sub, useRR } from './components/parts.jsx'

const P = '/returns-rto/'

export default function ReturnDashboard() {
  const { R, rtos } = useRR()
  const Q = requests().filter((x) => x.st === 'Requested')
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
        <Sub>Forward and reverse legs keep separate tracking IDs so each can be tracked and billed on its own.</Sub>
        <Table empty cols={['Reverse ID', 'Type', 'Customer', 'Reason', 'Stage']}>
          {R.map((r) => <tr key={r.id}><Td><RLink r={r} /></Td><Td>{r.type}</Td><Td>{r.cust}</Td><Td>{r.reason}</Td><Td>{rStage(r)}</Td></tr>)}
          {rtos.map((o) => (
            <tr key={o.id}>
              <Td><RtoLink o={o} /></Td><Td>RTO</Td><Td>{o.cust}</Td><Td>{o.ndr?.r || 'Undeliverable'}</Td>
              <Td>{rtoIn(o) ? 'Received' : 'In transit'}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
