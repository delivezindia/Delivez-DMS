import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Card, PageHead, Table, Td } from '@/components/ui'
import { h01, vnum } from './services/cx.js'
import { hm } from './components/shared.jsx'

/* ---------- Contact masking ---------- */
export default function ContactMasking() {
  const { orders } = useNetwork()
  const now = Date.now()
  const L = orders.filter((o) => ['OFD', 'DEL'].includes(o.st)).slice(-20).reverse()
  const live = (o) => o.st === 'OFD' || (o.pod && now - o.pod.t < 2 * 36e5)
  return (
    <>
      <PageHead title="Contact masking" sub="Customers and riders call each other through temporary virtual numbers. Neither sees the other's real number, and the number stops working 2 hours after delivery." />
      <Card title="Virtual numbers">
        <Table empty cols={['Shipment', 'Customer sees', 'Rider sees', 'Calls#', 'Last call', 'Valid']}>
          {L.map((o) => {
            const n = Math.floor(h01(`${o.id}cl`) * 3)
            return (
              <tr key={o.id}>
                <Td><AwbLink o={o} /></Td><Td className="font-mono">{vnum(o, 'c')}</Td><Td className="font-mono">{vnum(o, 'r')}</Td><Td num>{n}</Td>
                <Td className="whitespace-nowrap">{n ? `${Math.round(20 + h01(o.id) * 140)} s · ${hm(now - h01(`${o.id}lc`) * 3 * 36e5)}` : '—'}</Td>
                <Td>{live(o) ? <Badge tone="g">Active</Badge> : <Badge>Expired</Badge>}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Calls are recorded for 30 days for quality and disputes, with a consent announcement at the start.</p>
      </Card>
    </>
  )
}
