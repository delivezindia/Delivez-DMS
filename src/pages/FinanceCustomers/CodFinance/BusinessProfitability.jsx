import { Card, PageHead, Table, Td } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { SJ_DONE, costOf, finO, revOf } from './services/finance.js'
import { Money, useFin } from './components/parts.jsx'
import { pct } from './components/shared.jsx'

/* ---------- Business profitability ---------- */
export default function BusinessProfitability() {
  const { orders } = useFin()
  const rows = [['Delivez Biz · B2B', 'B2B'], ['Delivez Express · E-commerce', 'E-commerce'], ['Delivez One · D2C', 'D2C']].map(([l, ch]) => {
    const L = finO(orders).filter((o) => o.ch === ch)
    return [l, L.length, L.reduce((a, o) => a + revOf(o), 0), L.reduce((a, o) => a + costOf(o).tot, 0)]
  })
  const sj = SJ_DONE().length
  rows.push(['Specialised services', sj, sj * 1850, sj * 1240])
  return (
    <>
      <PageHead title="Business profitability" sub="Revenue, cost and contribution for each business vertical." />
      <Card title="Verticals">
        <Table cols={['Business', 'Shipments#', 'Revenue#', 'Cost#', 'Contribution#', 'Margin', 'Revenue per shipment#', 'Cost per shipment#']}>
          {rows.map(([l, n, r, c]) => <tr key={l}><Td><b>{l}</b></Td><Td num>{n}</Td><Td num>{inr(r)}</Td><Td num>{inr(c)}</Td><Td num><Money v={r - c} sign /></Td><Td>{pct(r - c, r)}%</Td><Td num>{n ? inr(r / n) : '—'}</Td><Td num>{n ? inr(c / n) : '—'}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
