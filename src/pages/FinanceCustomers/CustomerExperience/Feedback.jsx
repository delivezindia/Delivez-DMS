import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { ratingOf, tickets, tkNew } from './services/cx.js'

/* ---------- Feedback ---------- */
export default function Feedback({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const L = orders.filter((o) => o.st === 'DEL').slice(-40).reverse().map((o) => ({ o, r: ratingOf(o) }))
  const avg = L.length ? (L.reduce((a, x) => a + x.r.s, 0) / L.length).toFixed(2) : '—'
  const nps = L.length ? Math.round(((L.filter((x) => x.r.s === 5).length - L.filter((x) => x.r.s <= 3).length) / L.length) * 100) : 0
  const hasTk = (o) => tickets().some((t) => t.o === o.id && t.ch === 'Feedback')
  return (
    <>
      <PageHead title="Customer feedback" sub="Ratings and comments after delivery. Low ratings become complaints so someone follows up." />
      <Kpis items={[{ v: avg, l: 'Average rating' }, { v: nps, l: 'NPS' }, { v: L.filter((x) => x.r.s <= 3).length, l: 'Ratings of 3 or less', tone: 'r' }]} />
      <Card title="Recent ratings">
        <Table cols={['Shipment', 'Customer', 'Rider', 'Rating', 'Comment', '']}>
          {L.map(({ o, r }) => (
            <tr key={o.id}>
              <Td><AwbLink o={o} /></Td><Td>{o.cust}</Td><Td>{o.pod?.rider ?? o.rider ?? '—'}</Td>
              <Td className={r.s <= 3 ? 'font-semibold text-accent' : ''}>{'★'.repeat(r.s)}{'☆'.repeat(5 - r.s)}</Td><Td className="text-[13.5px]">{r.c}</Td>
              <Td>{r.s <= 3 && !readOnly && (hasTk(o) ? <Badge tone="b">Complaint raised</Badge> : <Button small onClick={() => { const t = tkNew(o, `Low rating · ${r.c}`, r.s <= 2 ? 'P1' : 'P2', 'Feedback'); toast(`${t.id} created`) }}>Create complaint</Button>)}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
