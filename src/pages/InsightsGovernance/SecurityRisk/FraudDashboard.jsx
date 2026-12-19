import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Cap, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { FRINV, SEC_UI, UNK, frEvents, frInv } from './services/security.js'
import { SP, say, useBy } from './components/shared.jsx'

/* ---------- Fraud dashboard ---------- */
export default function FraudDashboard({ readOnly }) {
  const { orders } = useNetwork()
  const by = useBy()
  const toast = useToast()
  const L = frEvents(orders)
  const f = SEC_UI.fr
  const n = (t) => L.filter((x) => x.ty === t).length
  return (
    <>
      <PageHead title="Fraud dashboard" sub="Flagged delivery, payment and location events. A flag starts an investigation; it never penalises anyone on its own." />
      <Kpis items={[{ v: n('Delivery'), l: 'Delivery', tone: 'r' }, { v: n('Payment'), l: 'Payment' }, { v: n('Location'), l: 'Location', tone: 'r' }, { v: UNK.filter((u) => u.st === 'Pending').length, l: 'Unknown devices', to: `${SP}device-security` }]} />
      <Card title="Flagged events">
        <Segment value={f} onChange={(k) => { SEC_UI.fr = k; bump() }} items={['', 'Delivery', 'Payment', 'Location'].map((k) => [k, k || 'All'])} />
        <Table empty cols={['Type', 'Severity', 'Shipment', 'Signal', 'Rider', '']}>
          {L.filter((x) => !f || x.ty === f).map((x) => (
            <tr key={x.o.id}>
              <Td>{x.ty}</Td>
              <Td><Badge tone={x.sev === 'High' ? 'r' : 'y'}>{x.sev}</Badge></Td>
              <Td><AwbLink o={x.o} /></Td>
              <Td><small>{x.why}</small></Td>
              <Td>{x.o.rider || x.o.pod?.rider || '—'}</Td>
              <Td>{FRINV[x.o.id] ? <Badge>Investigating</Badge> : !readOnly && <Button small onClick={() => say(toast, frInv(x.o, by))}>Open investigation</Button>}</Td>
            </tr>
          ))}
        </Table>
        <Cap>GPS integrity, POD integrity and COD risk have their own screens.</Cap>
      </Card>
    </>
  )
}
