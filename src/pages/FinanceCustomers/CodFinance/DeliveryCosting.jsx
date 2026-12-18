import { ServiceChips } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { STATIONS } from '@/config/scope.js'
import { inr } from '@/utils/format.js'
import { SIMK, costOf, finO, revOf } from './services/finance.js'
import { Bar, PL, RED, useFin } from './components/parts.jsx'

/* ---------- Delivery costing ---------- */
export default function DeliveryCosting() {
  const { orders } = useFin()
  const L = finO(orders).map((o) => ({ o, c: costOf(o), r: revOf(o) }))
  const n = Math.max(1, L.length)
  const avg = (k) => L.reduce((a, x) => a + x.c[k], 0) / n
  const sum = (k) => L.reduce((a, x) => a + x.c[k], 0)
  const ac = avg('tot')
  const R = L.reduce((a, x) => a + x.r, 0)
  const ar = R / n
  const loss = L.filter((x) => x.c.tot > x.r)
  const f0 = (v) => `₹${v.toFixed(0)}`
  return (
    <>
      <PageHead title="Delivery costing" sub="Actual cost of executing each delivered or returned shipment: crew time, vehicle, hub handling, line-haul share, technology and overhead." />
      <Kpis items={[{ v: inr(ac), l: 'Average cost per shipment' }, { v: inr(ar), l: 'Average revenue' }, { v: `${Math.round(((R - sum('tot')) / Math.max(1, R)) * 100)}%`, l: 'Contribution margin', tone: R > sum('tot') ? undefined : 'r' }, { v: loss.length, l: 'Loss-making shipments', tone: 'r' }]} />
      <Card title="Average cost build-up">
        <Table empty cols={['Component', 'Per shipment#', 'Share']}>
          {SIMK.map(([k, l]) => <tr key={k}><Td>{l}</Td><Td num>₹{avg(k).toFixed(2)}</Td><Td><Bar p={(sum(k) / Math.max(1, sum('tot'))) * 100} /></Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Crew: rider day cost over 40 drops, times attempts. Vehicle: per-km rate times route distance. Line-haul: the shipment's weight share of its trip cost at a standard 75% load, so empty space is not charged to customers.</p>
      </Card>
      <Card title="Shipments">
        <Table empty cols={['Shipment', 'Service', 'Attempts#', 'Crew#', 'Vehicle#', 'Hub#', 'Line-haul#', 'Tech + overhead#', 'Cost#', 'Revenue#', 'Margin#']}>
          {L.sort((a, b) => a.r - a.c.tot - (b.r - b.c.tot)).slice(0, 40).map(({ o, c, r }) => (
            <tr key={o.id} className={c.tot > r ? RED : ''}>
              <Td><AwbLink o={o} /><br /><small className="text-muted">{STATIONS[o.stn].name}</small></Td><Td><ServiceChips o={o} /></Td><Td num>{1 + (o.att || 0)}</Td><Td num>{f0(c.crew)}</Td><Td num>{f0(c.veh)}</Td><Td num>{f0(c.hub)}</Td><Td num>{f0(c.lh)}</Td><Td num>₹{c.tech + c.ovh}</Td><Td num><b>{f0(c.tot)}</b></Td><Td num>{f0(r)}</Td><Td num><PL v={r - c.tot} s={f0(r - c.tot)} /></Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Least profitable first.</p>
      </Card>
    </>
  )
}
