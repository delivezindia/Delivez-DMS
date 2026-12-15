import { fo } from '@/data/hub.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { raNo, raOk, rEl, requests } from './services/returns.js'
import { Sub, useRR } from './components/parts.jsx'

export default function ReturnAuthorisation({ readOnly }) {
  const { user } = useRR()
  const toast = useToast()
  const L = requests()

  return (
    <>
      <PageHead title="Return authorisation" sub="Customer return requests from OMS, checked for eligibility before a reverse pickup is created." />
      <Card title="Requests">
        <Sub>Approving creates the reverse pickup with a new reverse AWB, linked to the original order.</Sub>
        <Table empty cols={['Request', 'Original order', 'Item', 'Reason', 'Eligibility', 'Status', '']}>
          {L.map((x) => {
            const o = fo(x.o)
            const [ok, why] = rEl(x)
            return (
              <tr key={x.id}>
                <Td className="font-mono">{x.id}</Td>
                <Td><AwbLink o={o} /><br /><small className="text-muted">{o.ref}</small></Td>
                <Td><small>{o.items[0]?.n}</small></Td><Td>{x.reason}</Td>
                <Td className={ok ? 'text-ok' : 'font-semibold text-accent'}>{why}</Td>
                <Td><Badge tone={x.st === 'Approved' ? 'g' : x.st === 'Rejected' ? 'r' : 'y'}>{x.st}</Badge>{x.rv && <><br /><small className="font-mono">{x.rv}</small></>}</Td>
                <Td className="whitespace-nowrap">{x.st === 'Requested' && !readOnly && (
                  <div className="flex gap-1.5">
                    <Button small variant="primary" disabled={!ok} onClick={() => { const r = raOk(x, user.name); if (r) toast(`Approved · reverse AWB ${r.rawb} linked to ${r.awb}`) }}>Approve</Button>
                    <Button small onClick={() => raNo(x, user.name)}>Reject</Button>
                  </div>
                )}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}
