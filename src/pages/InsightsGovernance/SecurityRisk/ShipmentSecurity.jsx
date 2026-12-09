import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { NETWORK } from '@/data/network.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, StatusBadge, Table, Td, useToast } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT, inr } from '@/utils/format.js'
import { CASES, caseSync } from '@/pages/OrderToDelivery/CourierBags/services/bags.js'
import { SEC_RULE, custody, hiVal, invOf, siNew } from './services/security.js'
import { say, useBy } from './components/shared.jsx'

/* ---------- Shipment security ---------- */
const sealTrips = (cityOK) => NETWORK.trips.filter((t) => t.sealOk === false && (cityOK(t.from) || cityOK(t.to)))

const tamperInc = (x, k, by) => siNew({ ty: 'Tamper', d: `${x.o.awb} (${inr(x.o.val)}): seal exception${x.t ? ` on trip ${x.t.id}` : ''}${x.m ? `, bag ${x.m.id}` : ''}`, sev: 'High', ref: k, by })

export default function ShipmentSecurity({ readOnly }) {
  const { orders, cityOK } = useNetwork()
  const by = useBy()
  const toast = useToast()
  caseSync()
  const L = orders.filter((o) => hiVal(o) && !['CXL', 'SPL', 'CON'].includes(o.st)).map((o) => ({ o, ...custody(o) }))
  const T = sealTrips(cityOK)
  const B = CASES.filter((c) => c.type === 'Tamper' && c.st !== 'Closed')
  const raise = (x) => say(toast, (() => { const k = `tamper:${x.o.id}`; if (invOf(k)) return { err: `${invOf(k).id} already open` }; return tamperInc(x, k, by) })())
  return (
    <>
      <PageHead title="Shipment security" sub="High-value shipments with their seals and custody, and every tamper exception." />
      <Kpis items={[{ v: L.length, l: 'High-value shipments' }, { v: L.filter((x) => x.bad).length, l: 'High-value with tamper exception', tone: 'r' }, { v: T.length, l: 'Trip seal exceptions', tone: 'r' }, { v: B.length, l: 'Bag tamper cases open', tone: 'r', to: '/courier-bags/bag-investigation' }]} />
      <Card title="High-value shipments">
        {L.length ? (
          <Table cols={['Shipment', 'Value#', 'Status', 'Seals', 'Custody now', 'Check', '']}>
            {L.map((x) => (
              <tr key={x.o.id} className={x.bad ? 'bg-accent/5' : ''}>
                <Td><AwbLink o={x.o} /><br /><small className="text-muted">{x.o.item}</small></Td>
                <Td num>{inr(x.o.val)}</Td>
                <Td><StatusBadge st={x.o.st} /></Td>
                <Td className="text-[13px]">{x.m ? `Bag ${x.m.seal}` : '—'}{x.t?.seal && <><br />Trip {x.t.seal}</>}</Td>
                <Td>{x.who}</Td>
                <Td><Badge tone={x.bad ? 'r' : 'g'}>{x.bad ? 'Tamper exception' : 'Intact'}</Badge></Td>
                <Td>{x.bad && !readOnly && (invOf(`tamper:${x.o.id}`) ? <Badge tone="b">{invOf(`tamper:${x.o.id}`).id}</Badge> : <Button small onClick={() => raise(x)}>Open incident</Button>)}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No high-value shipments in this scope</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">High value: over {inr(SEC_RULE.hiVal)}, or phones and laptops. Custody is the last confirmed holder; the full chain is in <Link className="font-semibold underline" to="/courier-bags/custody-trail">Courier bags › Custody trail</Link>.</p>
      </Card>
      {T.length > 0 && (
        <Card title="Trip seal exceptions">
          <Table cols={['Trip', 'Lane', 'Driver', 'Seal', 'Arrived']}>
            {T.map((t) => <tr key={t.id}><Td className="font-mono">{t.id}</Td><Td>{t.from} → {t.to}</Td><Td>{t.drv}</Td><Td className="font-mono text-[13px]">{t.seal}</Td><Td>{t.arr ? fT(t.arr) : '—'}</Td></tr>)}
          </Table>
        </Card>
      )}
    </>
  )
}
