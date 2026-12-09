import { fo } from '@/data/hub.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { raNo, raOk, rEl, requests } from './services/returns.js'
import { useRR } from './components/parts.jsx'

export default function ReturnAuthorisation({ readOnly }) {
  const { orders, user } = useRR()
  const toast = useToast()
  const ids = new Set(orders.map((o) => o.id))
  const Q = requests().filter((x) => ids.has(x.o))

  return (
    <>
      <PageHead title="Return authorisation" sub="Customer return requests from OMS, checked for eligibility before a reverse pickup is created." />
      <Card title="Requests">
        {Q.length ? (
          <Table cols={['Request', 'Original order', 'Item', 'Reason', 'Eligibility', 'Status', '']}>
            {Q.map((x) => {
              const o = fo(x.o)
              const [ok, why] = rEl(x)
              return (
                <tr key={x.id}>
                  <Td className="font-mono">{x.id}</Td>
                  <Td><AwbLink o={o} /><br /><small className="text-muted">{o.ref}</small></Td>
                  <Td>{o.items[0]?.n}</Td><Td>{x.reason}</Td>
                  <Td className={ok ? 'text-ok' : 'font-semibold text-accent'}>{why}</Td>
                  <Td><Badge tone={x.st === 'Approved' ? 'g' : x.st === 'Rejected' ? 'r' : 'y'}>{x.st}</Badge>{x.rv && <><br /><small className="font-mono">{x.rv}</small></>}</Td>
                  <Td className="whitespace-nowrap">{x.st === 'Requested' && !readOnly && (
                    <div className="flex gap-1.5">
                      <Button small variant="primary" disabled={!ok} onClick={() => { const r = raOk(x, user.name); if (r) toast(`Approved · reverse AWB ${r.rawb} linked to ${r.awb}`) }}>Approve</Button>
                      <Button small onClick={() => raNo(x)}>Reject</Button>
                    </div>
                  )}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No return requests</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Approving creates the reverse pickup with a new reverse AWB, linked to the original order.</p>
      </Card>
    </>
  )
}
