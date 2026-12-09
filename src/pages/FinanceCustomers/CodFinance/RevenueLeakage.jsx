import { Link } from 'react-router-dom'
import { fo } from '@/data/hub.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { allEv, raiseCharge, rate } from './services/finance.js'
import { merOf } from '@/data/pickups.js'
import { useFin } from './components/parts.jsx'

/* ---------- Revenue leakage ---------- */
export default function RevenueLeakage({ readOnly }) {
  const { orders } = useFin()
  const toast = useToast()
  const M = allEv(orders).filter((e) => e.miss)
  const by = {}
  M.forEach((e) => (by[e.ty] = (by[e.ty] || 0) + e.amt))
  const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 2)
  const nc = orders.filter((o) => o.st === 'DEL' && !o.bill && o.pod && Date.now() - o.pod.t > 48 * 36e5)
  const how = (e) => (e.ty === 'Weight difference' ? 'WMS packed weight above declared weight' : e.ty === 'Reattempt fee' ? 'Attempts in DMS, no fee in billing' : 'Service flag on shipment, no matching charge')
  return (
    <>
      <PageHead title="Revenue leakage" sub="Charges that should have been billed but were not: missed surcharges, weight differences from WMS, reattempts and deliveries never closed for billing." actions={!readOnly && M.length > 0 && <Button variant="yellow" onClick={() => { raiseCharge(M.map((e) => e.id)); toast(`${M.length} charges raised worth ${inr(M.reduce((a, e) => a + e.amt, 0))}`) }}>Raise all {M.length} charges</Button>} />
      <Kpis items={[{ v: inr(M.reduce((a, e) => a + e.amt, 0)), l: 'Missed charges', tone: 'r' }, { v: M.length, l: 'Missed events' }, { v: nc.length, l: 'Delivered, not closed 48 h+', tone: 'r' }, ...top.map(([k, v]) => ({ v: inr(v), l: k }))]} />
      <Card title="Missed charges">
        {M.length ? (
          <Table cols={['Shipment', 'Account', 'Charge', 'Amount#', 'How it was found', '']}>
            {M.map((e) => <tr key={e.id}><Td>{fo(e.o) && <AwbLink o={fo(e.o)} />}</Td><Td>{e.acct}</Td><Td>{e.ty}</Td><Td num>{inr(e.amt)}</Td><Td className="text-[13.5px]">{how(e)}</Td><Td>{!readOnly && <Button small onClick={() => { raiseCharge([e.id]); toast('Charge raised · will appear on the next invoice') }}>Raise charge</Button>}</Td></tr>)}
          </Table>
        ) : <Empty>No missed charges</Empty>}
      </Card>
      <Card title="Delivered but never closed for billing">
        {nc.length ? (
          <Table cols={['Shipment', 'Delivered', 'Account', 'Revenue#', '']}>
            {nc.slice(0, 40).map((o) => <tr key={o.id}><Td><AwbLink o={o} /></Td><Td>{fT(o.pod.t)}</Td><Td>{o.ch === 'B2B' ? o.cust : merOf(o)}</Td><Td num>{inr(rate(o))}</Td><Td><Link to={`/delivery-management/all-deliveries/${o.id}`} className="font-semibold text-info">Close in lifecycle</Link></Td></tr>)}
          </Table>
        ) : <Empty>Every delivery is closed for billing</Empty>}
      </Card>
    </>
  )
}
