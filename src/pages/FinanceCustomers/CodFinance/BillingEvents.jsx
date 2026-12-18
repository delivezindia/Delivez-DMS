import { fo } from '@/data/hub.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { BILLED, allEv, finO, goCharges } from './services/finance.js'
import { useFin } from './components/parts.jsx'

/* ---------- Billing events ---------- */
export default function BillingEvents() {
  const { orders } = useFin()
  const E = finO(orders).slice(-40).reverse().flatMap((o) => allEv([o]))
  const G = goCharges()
  return (
    <>
      <PageHead title="Billing events" sub="Every completed delivery and approved additional charge that becomes a billable line." />
      <Kpis items={[{ v: E.length + G.length, l: 'Billable events' }, { v: E.filter((e) => BILLED[e.id]).length, l: 'Invoiced' }, { v: E.filter((e) => e.miss).length, l: 'Missed charges', tone: 'r' }, { v: inr(E.reduce((a, e) => a + e.amt, 0) + G.reduce((a, g) => a + g.c.amt, 0)), l: 'Value' }]} />
      <Card title="Events">
        <Table empty cols={['Event', 'Reference', 'Amount#', 'Status']}>
          {G.map(({ id, b, c }) => <tr key={id}><Td>{c.k} charge (approved)</Td><Td className="font-mono text-[13px]">{b.id} · Delivez Go</Td><Td num>{inr(c.amt)}</Td><Td>Approved · to invoice</Td></tr>)}
          {E.map((e) => <tr key={e.id}><Td>{e.ty}</Td><Td>{fo(e.o) ? <AwbLink o={fo(e.o)} /> : e.o}</Td><Td num>{inr(e.amt)}</Td><Td>{BILLED[e.id] ? 'Invoiced' : e.miss ? <span className="text-accent">Missed</span> : 'Unbilled'}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
