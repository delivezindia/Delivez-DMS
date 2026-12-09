import { VCAP } from '@/data/network.js'
import { tripWt } from '@/data/hub.js'
import { Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { tripPL } from './services/finance.js'
import { Bar, Money, useFin } from './components/parts.jsx'

/* ---------- Trip profitability ---------- */
export default function TripProfitability() {
  const { trips } = useFin()
  const T = trips.filter((t) => t.st !== 'Planned').slice(-40).reverse().map((t) => ({ t, ...tripPL(t) }))
  return (
    <>
      <PageHead title="Trip profitability" sub="Revenue earned by the shipments on each trip against the trip's expenses." />
      <Kpis items={[{ v: inr(T.reduce((a, x) => a + x.rev, 0)), l: 'Trip revenue' }, { v: inr(T.reduce((a, x) => a + x.cost, 0)), l: 'Trip expenses' }, { v: T.filter((x) => x.rev < x.cost).length, l: 'Loss-making trips', tone: 'r' }]} />
      <Card title="Trips">
        {T.length ? (
          <Table cols={['Trip', 'Lane', 'Load', 'Shipments#', 'Revenue#', 'Expenses#', 'Margin#']}>
            {T.map(({ t, os, rev, cost }) => <tr key={t.id}><Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{t.kind}</small></Td><Td>{t.from} → {t.to}</Td><Td><Bar p={((tripWt(t) || t.wt || 0) / (VCAP[t.vt] || 5000)) * 100} /></Td><Td num>{os.length || t.shp}</Td><Td num>{inr(rev)}</Td><Td num>{inr(cost)}</Td><Td num><Money v={rev - cost} sign /></Td></tr>)}
          </Table>
        ) : <Empty>No trips yet</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Revenue share: 35% of shipment revenue for line-haul, 15% for feeders. Expenses use approved trip actuals where present, otherwise the estimate, plus vehicle fixed cost.</p>
      </Card>
    </>
  )
}
