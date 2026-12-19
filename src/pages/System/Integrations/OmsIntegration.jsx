import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { fo } from '@/data/hub.js'
import { NETWORK } from '@/data/network.js'
import { Badge, Button, Card, Field, Grid, Kpis, PageHead, StatusBadge, Table, Td, inputCls, useToast } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT } from '@/utils/format.js'
import { lcStage } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { IN_UI, IX, OIN, OOUT, PRE_PICK, day0, lcPull, omReq, ownerOf } from './services/integrations.js'
import { AdapterBody, AdapterTabs, Cap, Mono, Payloads, od, say } from './components/shared.jsx'

/* ---------- Delivez OMS integration ---------- */
const ixLast = (L) => (L.length ? fT(L[L.length - 1].t) : '—')
const feed = (L) => L.slice().sort((a, b) => a.t - b.t).slice(-12).reverse()
export default function OmsIntegration({ readOnly }) {
  const { orders, stations } = useNetwork()
  const toast = useToast()
  const { i: I, o: Ot } = IX()
  const q = IN_UI.omq
  const o = q && fo(q)
  const smp = [['Before pickup', orders.find((x) => x.st === 'RTD')], ['In transit', orders.find((x) => ['LH', 'DS', 'INB'].includes(x.st))], ['Out for delivery', orders.find((x) => x.st === 'OFD')], ['Delivered', orders.find((x) => x.st === 'DEL' && !NETWORK.returns.some((r) => r.ord === x.id))]].filter((x) => x[1])
  const setQ = (v) => { IN_UI.omq = v; bump() }
  return (
    <>
      <AdapterTabs />
      <PageHead title="Delivez OMS integration" sub="OMS owns commercial order information. DMS owns delivery execution and reports every milestone back to OMS." actions={!readOnly && <Button variant="yellow" onClick={() => say(toast, lcPull(stations))}>Receive confirmed orders</Button>} />
      <Kpis items={[{ v: I.filter((e) => e.t > day0()).length, l: 'Messages from OMS today' }, { v: Ot.filter((e) => e.t > day0()).length, l: 'Updates sent to OMS today' }, { v: I.filter((e) => !e.ok).length, l: 'Requests rejected', tone: I.some((e) => !e.ok) ? 'r' : undefined }, { v: orders.filter((x) => x.icp).length, l: 'Intercepts after cancellation' }]} />
      <Grid cols="g2">
        <Card title="OMS → DMS">
          <Table cols={['Message', 'Received#', 'Last']}>
            {OIN.map((m) => { const L = I.filter((e) => e.msg === m); return <tr key={m}><Td>{m}</Td><Td num>{L.length}</Td><Td className="whitespace-nowrap">{ixLast(L)}</Td></tr> })}
          </Table>
        </Card>
        <Card title="DMS → OMS">
          <Table cols={['Update', 'Sent#', 'Last']}>
            {OOUT.map((m) => { const L = Ot.filter((e) => e.msg === m); return <tr key={m}><Td>{m}</Td><Td num>{L.length}</Td><Td className="whitespace-nowrap">{ixLast(L)}</Td></tr> })}
          </Table>
        </Card>
      </Grid>
      <Card title="Simulate an OMS request">
        <Field label="Order ID or AWB"><input className={inputCls} value={q} placeholder="e.g. OMS-240150 or DZ502000123" onChange={(e) => setQ(e.target.value.trim())} /></Field>
        <p className="mt-2 text-[13.5px] text-muted">Samples: {smp.map(([l, x], i) => <span key={l}>{i > 0 && ' · '}<button className="font-semibold text-info hover:underline" onClick={() => setQ(x.id)}>{l}</button></span>)}</p>
        {o ? <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[14.5px]"><AwbLink o={o} /> <StatusBadge st={o.st} /> · stage {Math.min(lcStage(o), 8) + 1} · {PRE_PICK(o) ? 'before pickup' : 'after pickup'}</p> : q ? <p className="mt-2 font-semibold text-accent">No shipment found</p> : null}
        {!readOnly && (
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button variant="red" onClick={() => say(toast, omReq('c', q))}>Cancellation request</Button>
            <Button onClick={() => say(toast, omReq('r', q))}>Return request</Button>
            <Button onClick={() => say(toast, omReq('a', q))}>Address modification</Button>
          </div>
        )}
        <Cap>Cancellation before pickup cancels the shipment and voids its AWB. After pickup it starts an intercept and return to origin. The shipment is never deleted.</Cap>
      </Card>
      <Card title="Who owns what">
        <Table cols={['Information', 'Primary source']}>
          {ownerOf.map(([a, b]) => <tr key={a}><Td>{a}</Td><Td><Badge tone={b === 'DMS' ? 'y' : b === 'OMS' ? 'b' : 'n'}>{b}</Badge></Td></tr>)}
        </Table>
        <Cap>DMS never edits OMS-owned fields itself. Changes arrive as OMS requests and are logged.</Cap>
      </Card>
      <Grid cols="g2">
        <Card title="Inbound feed">
          <Table empty cols={['Time', 'Message', 'Order', 'Result']}>
            {feed(I).map((e, i) => <tr key={i} className={od(!e.ok)}><Td className="whitespace-nowrap">{fT(e.t)}</Td><Td>{e.msg}</Td><Td><Mono>{e.ref}</Mono></Td><Td>{e.res}</Td></tr>)}
          </Table>
        </Card>
        <Card title="Outbound feed">
          <Table empty cols={['Time', 'Update', 'Order', 'Detail']}>
            {feed(Ot).map((e, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(e.t)}</Td><Td>{e.msg}</Td><Td><Mono>{e.ref}</Mono></Td><Td>{e.d}</Td></tr>)}
          </Table>
        </Card>
      </Grid>
      <AdapterBody k="oms" />
      <Payloads />
    </>
  )
}
