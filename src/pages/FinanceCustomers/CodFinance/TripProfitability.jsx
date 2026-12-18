import { HUBS, VCAP } from '@/data/network.js'
import { dest, tripWt } from '@/data/hub.js'
import { Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { tripPL, tripsIn } from './services/finance.js'
import { Bar, PL, RED, useFin } from './components/parts.jsx'

/* ---------- Trip profitability ---------- */
export default function TripProfitability() {
  const { orders } = useFin()
  const T = tripsIn(orders).filter((t) => t.st !== 'Planned').slice(-40).reverse().map((t) => ({ t, ...tripPL(t) }))
  return (
    <>
      <PageHead title="Trip profitability" sub="Revenue earned by the shipments on each trip against the trip's expenses." />
      <Kpis items={[{ v: inr(T.reduce((a, x) => a + x.rev, 0)), l: 'Trip revenue' }, { v: inr(T.reduce((a, x) => a + x.cost, 0)), l: 'Trip expenses' }, { v: T.filter((x) => x.rev < x.cost).length, l: 'Loss-making trips', tone: 'r' }]} />
      <Card title="Trips">
        <Table empty cols={['Trip', 'Lane', 'Load', 'Shipments#', 'Revenue#', 'Expenses#', 'Margin#']}>
          {T.map(({ t, os, rev, cost }) => (
            <tr key={t.id} className={rev < cost ? RED : ''}>
              <Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{t.vt}</small></Td><Td>{HUBS[t.from]?.name ?? t.from} → {dest(t.to)}</Td><Td><Bar p={(tripWt(t) / (VCAP[t.vt] || 5000)) * 100} /></Td><Td num>{os.length}</Td><Td num>{inr(rev)}</Td><Td num>{inr(cost)}</Td><Td num><PL v={rev - cost} /></Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Line-haul trips earn 35% of each shipment's freight, feeders 15%. Expenses are approved actuals where submitted, otherwise estimates, plus vehicle fixed cost. Sample trips run mostly empty, which is why most show a loss.</p>
      </Card>
    </>
  )
}
