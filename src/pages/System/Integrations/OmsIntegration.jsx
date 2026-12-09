import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Card, Grid, Kpis, Table, Td } from '@/components/ui'
import { OMSET, day0, omse, outEvents } from './services/integrations.js'
import { Adapter, FailNote, IP, ago } from './components/shared.jsx'

/* ---------- OMS ---------- */
const OWN = [['Customer, address and contact', 'OMS'], ['Items, value and invoice', 'OMS'], ['Payment mode and COD amount', 'OMS'], ['Cancellation and returns', 'OMS (request) → DMS (execution)'], ['AWB, labels and manifests', 'DMS'], ['Hub, route and rider', 'DMS'], ['Delivery status and POD', 'DMS'], ['Attempts and NDR reasons', 'DMS']]

export default function OmsIntegration({ readOnly }) {
  const { orders } = useNetwork()
  const ids = new Set(orders.map((o) => o.id))
  const I = omse().filter((e) => !e.o || ids.has(e.o))
  const O = outEvents(orders).filter((e) => e.sys === 'oms')
  const d0 = day0()
  return (
    <Adapter k="oms" title="Delivez OMS integration" sub="OMS owns commercial order information. DMS owns delivery execution and reports every milestone back to OMS." readOnly={readOnly} actions={<Link className="text-[13.5px] font-semibold underline" to={`${IP}oms-event-log`}>Receive a test event</Link>}>
      <Kpis items={[{ v: I.filter((e) => e.t >= d0).length, l: 'Messages from OMS today' }, { v: O.filter((e) => e.t >= d0).length, l: 'Updates sent to OMS today' }, { v: I.filter((e) => e.st === 'Failed' && e.t >= d0).length, l: 'Rejected today', tone: 'r' }, { v: orders.filter((o) => o.icp).length, l: 'Intercepts after cancellation', to: '/exceptions-ndr/shipment-interception' }]} />
      <FailNote k="oms" />
      <Grid cols="g2">
        <Card title="OMS → DMS">
          <Table cols={['Message', 'Count#', 'Last']}>
            {OMSET.map(([t]) => { const L = I.filter((e) => e.ty === t); return <tr key={t}><Td>{t}</Td><Td num>{L.length}</Td><Td>{L.length ? ago(Math.max(...L.map((e) => e.t))) : '—'}</Td></tr> })}
          </Table>
        </Card>
        <Card title="DMS → OMS">
          <Table cols={['Message', 'Count#', 'Last']}>
            {[...new Set(O.map((e) => e.ev))].map((t) => { const L = O.filter((e) => e.ev === t); return <tr key={t}><Td>{t}</Td><Td num>{L.length}</Td><Td>{ago(Math.max(...L.map((e) => e.t)))}</Td></tr> })}
          </Table>
        </Card>
      </Grid>
      <Card title="Who owns what">
        <Table cols={['Data', 'Owner']}>
          {OWN.map(([a, b]) => <tr key={a}><Td>{a}</Td><Td><Badge tone={b === 'DMS' ? 'y' : b === 'OMS' ? 'b' : 'n'}>{b}</Badge></Td></tr>)}
        </Table>
      </Card>
    </Adapter>
  )
}
