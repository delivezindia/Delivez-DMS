import { Link } from 'react-router-dom'
import { Card, Empty, PageHead, Table, Td } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { costRows, toCsv } from './services/reports.js'
import { CsvBtn, useRange } from './components/shared.jsx'

/* ---------- Cost ---------- */
export default function CostReport() {
  const { orders, rl } = useRange()
  const R = costRows(orders)
  const T = R.reduce((a, r) => ({ n: a.n + r.n, crew: a.crew + r.crew, veh: a.veh + r.veh, hub: a.hub + r.hub, lh: a.lh + r.lh, oth: a.oth + r.oth, tot: a.tot + r.tot, rv: a.rv + r.rv }), { n: 0, crew: 0, veh: 0, hub: 0, lh: 0, oth: 0, tot: 0, rv: 0 })
  const per = (v, n) => (n ? inr(v / n) : '—')
  const mg = (r) => (r.rv ? Math.round(((r.rv - r.tot) / r.rv) * 100) : null)
  const csv = () => toCsv(['City', 'Completed', 'Crew', 'Vehicle', 'Hub handling', 'Line-haul', 'Tech and overhead', 'Cost per shipment', 'Revenue per shipment', 'Margin %'], [...R, { name: 'Total', ...T }].map((r) => [r.name, r.n, Math.round(r.crew), Math.round(r.veh), Math.round(r.hub), Math.round(r.lh), Math.round(r.oth), Math.round(r.tot / r.n), Math.round(r.rv / r.n), mg(r)]))
  const row = (r) => (
    <tr key={r.name}>
      <Td><b>{r.name}</b></Td><Td num>{r.n}</Td><Td num>{inr(r.crew)}</Td><Td num>{inr(r.veh)}</Td><Td num>{inr(r.hub)}</Td><Td num>{inr(r.lh)}</Td><Td num>{inr(r.oth)}</Td><Td num>{per(r.tot, r.n)}</Td><Td num>{per(r.rv, r.n)}</Td>
      <Td className={mg(r) < 0 ? 'font-semibold text-accent' : 'font-semibold text-ok'}>{mg(r) == null ? '—' : `${mg(r)}%`}</Td>
    </tr>
  )
  return (
    <>
      <PageHead title="Cost report" sub={`Cost to serve completed shipments by destination city, against revenue · ${rl}. Uses the same cost model as COD & Finance › Delivery costing.`} actions={<CsvBtn make={csv} />} />
      <Card title="By city">
        {R.length ? <Table cols={['City', 'Completed#', 'Crew#', 'Vehicle#', 'Hub handling#', 'Line-haul#', 'Tech and overhead#', 'Cost / shipment#', 'Revenue / shipment#', 'Margin']}>{R.map((r) => row(r))}{row({ name: 'All cities', ...T })}</Table> : <Empty>No completed shipments in this scope</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Cost per shipment matches <Link to="/cod-finance/delivery-costing" className="font-semibold text-info">COD & Finance › Delivery costing</Link> and the cost tab of Business comparison.</p>
      </Card>
    </>
  )
}
