import { BUSINESSES } from '@/config/scope.js'
import { CH_TO_BIZ } from '@/data/network.js'
import { Card, PageHead, Table, Td } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { SJ_DONE, costOf, finO, revOf } from './services/finance.js'
import { PL, RED, useFin } from './components/parts.jsx'

/* ---------- Business profitability ---------- */
export default function BusinessProfitability() {
  const { orders } = useFin()
  const rows = BUSINESSES.filter(([b]) => b).map(([b, l]) => {
    const L = finO(orders).filter((o) => CH_TO_BIZ[o.ch] === b)
    return [l, L.length, L.reduce((a, o) => a + revOf(o), 0), L.reduce((a, o) => a + costOf(o).tot, 0)]
  })
  const sj = SJ_DONE().length
  rows.push(['Specialised services', sj, sj * 1850, sj * 1240])
  return (
    <>
      <PageHead title="Business profitability" sub="Revenue, cost and contribution for each business vertical." />
      <Card title="Verticals">
        <Table empty cols={['Business', 'Shipments#', 'Revenue#', 'Cost#', 'Contribution#', 'Margin', 'Revenue per shipment#', 'Cost per shipment#']}>
          {rows.map(([l, n, r, c]) => (
            <tr key={l} className={r < c ? RED : ''}>
              <Td><b>{l}</b></Td><Td num>{n}</Td><Td num>{inr(r)}</Td><Td num>{inr(c)}</Td><Td num><PL v={r - c} /></Td><Td>{n ? `${(r ? ((r - c) / r) * 100 : 0).toFixed(1)}%` : '—'}</Td><Td num>{n ? inr(r / n) : '—'}</Td><Td num>{n ? inr(c / n) : '—'}</Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Specialised services use an average job value of ₹1,850 and cost of ₹1,240 in this demo.</p>
      </Card>
    </>
  )
}
