import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { vnum } from './services/cx.js'

/* ---------- Contact masking ---------- */
export default function ContactMasking() {
  const { orders } = useNetwork()
  const L = orders.filter((o) => ['OFD', 'DEL'].includes(o.st)).slice(-20).reverse()
  const live = (o) => o.st === 'OFD' || (o.pod && Date.now() - o.pod.t < 2 * 36e5)
  return (
    <>
      <PageHead title="Contact masking" sub="Riders and customers call each other through virtual numbers. Real numbers are never shown, and numbers expire 2 hours after delivery." />
      <Kpis items={[{ v: L.filter(live).length, l: 'Active virtual numbers' }, { v: L.filter((o) => !live(o)).length, l: 'Expired' }, { v: '100%', l: 'Calls masked' }]} />
      <Card title="Virtual numbers">
        <Table cols={['Shipment', 'Customer', 'Customer sees', 'Rider', 'Rider sees', 'Status']}>
          {L.map((o) => <tr key={o.id}><Td><AwbLink o={o} /></Td><Td>{o.cust}</Td><Td className="font-mono text-[13.5px]">{vnum(o, 'r')}</Td><Td>{o.rider || '—'}</Td><Td className="font-mono text-[13.5px]">{vnum(o, 'c')}</Td><Td>{live(o) ? <Badge tone="g">Active</Badge> : <Badge>Expired</Badge>}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Calls are recorded for 30 days for quality and dispute checks.</p>
      </Card>
    </>
  )
}
