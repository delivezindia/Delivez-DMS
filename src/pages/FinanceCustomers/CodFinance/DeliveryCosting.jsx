import { ServiceChips } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { SIMK, costOf, finO, revOf } from './services/finance.js'
import { Bar, Money, useFin } from './components/parts.jsx'
import { pct } from './components/shared.jsx'

/* ---------- Delivery costing ---------- */
export default function DeliveryCosting() {
  const { orders } = useFin()
  const L = finO(orders).map((o) => ({ o, c: costOf(o), r: revOf(o) }))
  const n = Math.max(1, L.length)
  const avg = (k) => L.reduce((a, x) => a + x.c[k], 0) / n
  const ac = avg('tot')
  const ar = L.reduce((a, x) => a + x.r, 0) / n
  const loss = L.filter((x) => x.r < x.c.tot)
  return (
    <>
      <PageHead title="Delivery costing" sub="Actual cost of executing each delivered or returned shipment: crew time, vehicle, hub handling, line-haul share, technology and overhead." />
      <Kpis items={[{ v: inr(ac), l: 'Average cost per shipment' }, { v: inr(ar), l: 'Average revenue' }, { v: `${pct(ar - ac, ar)}%`, l: 'Contribution margin', tone: ar < ac ? 'r' : undefined }, { v: loss.length, l: 'Loss-making shipments', tone: 'r' }]} />
      <Card title="Average cost build-up">
        <Table cols={['Component', 'Per shipment#', 'Share']}>
          {SIMK.map(([k, l]) => <tr key={k}><Td>{l}</Td><Td num>{inr(avg(k))}</Td><Td><Bar p={(avg(k) / ac) * 100} /></Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Crew: rider day cost over 40 drops, times attempts. Vehicle: km to the stop at the per-km rate. Hub: station costs over its daily volume. Line-haul: the trip’s cost shared by weight.</p>
      </Card>
      <Card title="Shipments">
        <Table cols={['Shipment', 'Service', 'Attempts#', 'Crew#', 'Vehicle#', 'Hub#', 'Line-haul#', 'Tech + overhead#', 'Cost#', 'Revenue#', 'Margin#']}>
          {L.sort((a, b) => a.r - a.c.tot - (b.r - b.c.tot)).slice(0, 40).map(({ o, c, r }) => (
            <tr key={o.id} className={r < c.tot ? '[&>td]:bg-[#fdeff0]' : ''}>
              <Td><AwbLink o={o} /></Td><Td><ServiceChips o={o} /></Td><Td num>{1 + (o.att || 0)}</Td><Td num>{inr(c.crew)}</Td><Td num>{inr(c.veh)}</Td><Td num>{inr(c.hub)}</Td><Td num>{inr(c.lh)}</Td><Td num>{inr(c.tech + c.ovh)}</Td><Td num>{inr(c.tot)}</Td><Td num>{inr(r)}</Td><Td num><Money v={r - c.tot} sign /></Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
