import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { UBar } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fbComplaint, ratingOf, tickets } from './services/cx.js'
import { RED, usePriv } from './components/shared.jsx'

/* ---------- Customer feedback ---------- */
export default function Feedback({ readOnly }) {
  const { orders } = useNetwork()
  const { by } = usePriv()
  const toast = useToast()
  const D = orders.filter((o) => o.st === 'DEL').map((o) => ({ o, r: ratingOf(o) }))
  const n = D.length || 1
  const avg = D.reduce((a, x) => a + x.r.s, 0) / n
  const det = D.filter((x) => x.r.s <= 3).length
  const nps = Math.round(((D.filter((x) => x.r.s === 5).length - det) / n) * 100)
  return (
    <>
      <PageHead title="Customer feedback" sub="Ratings and comments after every delivery. Low ratings turn into complaints automatically." />
      <Kpis items={[{ v: `${avg.toFixed(2)} ★`, l: 'Average rating' }, { v: nps, l: 'NPS' }, { v: D.length, l: 'Responses' }, { v: det, l: 'Ratings of 3 or below', tone: 'r' }]} />
      <Card title="Ratings by score">
        <Table empty cols={['Score', 'Responses#', 'Share']}>
          {[5, 4, 3, 2, 1].map((s) => {
            const c = D.filter((x) => x.r.s === s).length
            return <tr key={s}><Td>{'★'.repeat(s)}</Td><Td num>{c}</Td><Td className="min-w-[140px]"><UBar u={Math.round((c / n) * 100)} /></Td></tr>
          })}
        </Table>
      </Card>
      <Card title="Recent feedback">
        <Table empty cols={['Shipment', 'Rider', 'Rating', 'Comment', '']}>
          {D.slice(-25).reverse().map(({ o, r }) => (
            <tr key={o.id} className={r.s <= 3 ? RED : ''}>
              <Td><AwbLink o={o} /></Td><Td>{o.pod?.rider || 'Counter'}</Td><Td>{'★'.repeat(r.s)}</Td><Td><small>{r.c}</small></Td>
              <Td>{r.s <= 3 && !readOnly && !tickets().some((t) => t.o === o.id) && <Button small onClick={() => toast(fbComplaint(o, by))}>Create complaint</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
