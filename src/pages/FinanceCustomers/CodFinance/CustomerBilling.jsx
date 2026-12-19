import { fo } from '@/data/hub.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD, inr, plural } from '@/utils/format.js'
import { BILLED, CINV, allEv, invGen, invPaid } from './services/finance.js'
import { say, useFin } from './components/parts.jsx'

/* ---------- Customer billing ---------- */
export default function CustomerBilling({ readOnly }) {
  const { orders, user } = useFin()
  const toast = useToast()
  const E = allEv(orders).filter((e) => !e.miss)
  const U = E.filter((e) => !BILLED[e.id])
  const accts = [...new Set(U.map((e) => e.acct))]
  const sum = (L, f) => L.filter(f).reduce((a, e) => a + e.amt, 0)
  const st = (i) => (i.paid ? ['Paid', 'g'] : i.due < Date.now() ? ['Overdue', 'r'] : ['Open', 'y'])
  return (
    <>
      <PageHead title="Customer billing" sub="Billing events created automatically from delivery milestones, grouped into invoices for each account." actions={!readOnly && accts.length > 0 && <Button variant="yellow" onClick={() => say(toast, invGen(orders, user.name))}>Generate {plural(accts.length, 'invoice')}</Button>} />
      <Kpis items={[{ v: E.length, l: 'Billing events' }, { v: U.length, l: 'Not yet invoiced' }, { v: inr(U.reduce((a, e) => a + e.amt, 0)), l: 'Unbilled value' }, { v: CINV.filter((i) => !i.paid).length, l: 'Invoices unpaid' }]} />
      <Card title="Unbilled by account">
        <Table empty cols={['Account', 'Events#', 'Freight#', 'COD fees#', 'Other#', 'Total#']}>
          {accts.map((a) => { const L = U.filter((e) => e.acct === a); return <tr key={a}><Td><b>{a}</b></Td><Td num>{L.length}</Td><Td num>{inr(sum(L, (e) => ['Freight', 'RTO charge'].includes(e.ty)))}</Td><Td num>{inr(sum(L, (e) => e.ty === 'COD fee'))}</Td><Td num>{inr(sum(L, (e) => !['Freight', 'RTO charge', 'COD fee'].includes(e.ty)))}</Td><Td num><b>{inr(sum(L, () => true))}</b></Td></tr> })}
        </Table>
      </Card>
      <Card title="Recent billing events">
        <Table empty cols={['Event', 'Shipment', 'Account', 'Type', 'Amount#', 'Status']}>
          {[...E].sort((a, b) => b.t - a.t).slice(0, 25).map((e) => <tr key={e.id}><Td className="font-mono text-[12.5px]">{e.id}</Td><Td>{fo(e.o) && <AwbLink o={fo(e.o)} />}</Td><Td>{e.acct}</Td><Td>{e.ty}</Td><Td num>{inr(e.amt)}</Td><Td>{BILLED[e.id] ? <Badge tone="g">{BILLED[e.id]}</Badge> : <Badge tone="y">Unbilled</Badge>}</Td></tr>)}
        </Table>
      </Card>
      <Card title="Invoices">
        <Table empty cols={['Invoice', 'Account', 'Events#', 'Taxable#', 'GST 18%#', 'Total#', 'Due', 'Status', '']}>
          {CINV.slice().reverse().map((i) => { const [l, t] = st(i); return <tr key={i.id}><Td className="font-mono">{i.id}</Td><Td>{i.acct}</Td><Td num>{i.n}</Td><Td num>{inr(i.amt)}</Td><Td num>{inr(i.gst)}</Td><Td num><b>{inr(i.tot)}</b></Td><Td>{fD(i.due)}</Td><Td><Badge tone={t}>{l}</Badge></Td><Td>{!i.paid && !readOnly && <Button small onClick={() => invPaid(i)}>Record payment</Button>}</Td></tr> })}
        </Table>
      </Card>
    </>
  )
}
