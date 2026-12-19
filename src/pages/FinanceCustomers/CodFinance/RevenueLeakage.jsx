import { Link } from 'react-router-dom'
import { fo } from '@/data/hub.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { acctOf, allEv, finO, raiseCharge, revOf } from './services/finance.js'
import { useFin } from './components/parts.jsx'

/* ---------- Revenue leakage ---------- */
export default function RevenueLeakage({ readOnly }) {
  const { orders, user } = useFin()
  const toast = useToast()
  const M = allEv(orders).filter((e) => e.miss)
  const by = {}
  M.forEach((e) => (by[e.ty] = (by[e.ty] || 0) + e.amt))
  const nc = finO(orders).filter((o) => o.st === 'DEL' && !o.bill && o.pod && Date.now() - o.pod.t > 48 * 36e5)
  const how = (e) => (e.ty === 'Weight difference' ? 'WMS packed weight above declared weight' : e.ty === 'Reattempt fee' ? 'Attempts in DMS, no fee in billing' : 'Service flag on shipment, no matching charge')
  return (
    <>
      <PageHead title="Revenue leakage" sub="Charges that should have been billed but were not: missed surcharges, weight differences from WMS, reattempts and deliveries never closed for billing." actions={!readOnly && M.length > 0 && <Button variant="yellow" onClick={() => { const r = raiseCharge(M.map((e) => e.id), { all: true, by: user.name }); if (r?.err) toast(r.err, true); else toast(`${M.length} charges raised worth ${inr(M.reduce((a, e) => a + e.amt, 0))}`) }}>Raise all {M.length} charges</Button>} />
      <Kpis items={[{ v: inr(M.reduce((a, e) => a + e.amt, 0)), l: 'Missed charges', tone: 'r' }, { v: M.length, l: 'Missed events' }, { v: nc.length, l: 'Delivered, not closed 48 h+', tone: 'r' }, ...Object.entries(by).slice(0, 2).map(([k, v]) => ({ v: inr(v), l: k }))]} />
      <Card title="Missed charges">
        <Table empty cols={['Shipment', 'Account', 'Charge', 'Amount#', 'How it was found', '']}>
          {M.map((e) => <tr key={e.id}><Td>{fo(e.o) && <AwbLink o={fo(e.o)} />}</Td><Td>{e.acct}</Td><Td>{e.ty}</Td><Td num>{inr(e.amt)}</Td><Td className="text-[13.5px]">{how(e)}</Td><Td>{!readOnly && <Button small onClick={() => { const r = raiseCharge([e.id]); if (r?.err) toast(r.err, true); else toast('Charge raised · will appear on the next invoice') }}>Raise charge</Button>}</Td></tr>)}
        </Table>
      </Card>
      <Card title="Delivered but never closed for billing">
        <Table empty cols={['Shipment', 'Delivered', 'Account', 'Revenue#', '']}>
          {nc.map((o) => <tr key={o.id}><Td><AwbLink o={o} /></Td><Td>{fT(o.pod.t)}</Td><Td>{acctOf(o)}</Td><Td num>{inr(revOf(o))}</Td><Td><Link to="/delivery-management/delivery-lifecycle" className="font-semibold text-info">Close in lifecycle</Link></Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Closure posts the freight invoice number. Open items here usually wait on a run sheet or cash hand-in.</p>
      </Card>
    </>
  )
}
