import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { FRINV, SEC_UI, frEvents, frInv, UNK } from './services/security.js'
import { SP, say, sevTone, useBy } from './components/shared.jsx'

/* ---------- Fraud dashboard ---------- */
export default function FraudDashboard({ readOnly }) {
  const { orders, stations } = useNetwork()
  const by = useBy()
  const toast = useToast()
  const all = frEvents(orders, stations)
  const f = SEC_UI.fr
  const L = all.filter((e) => f === 'All' || e.ty === f)
  const n = (t) => all.filter((e) => e.ty === t).length
  return (
    <>
      <PageHead title="Fraud dashboard" sub="Flagged delivery, payment and location events. A flag starts an investigation; it never penalises anyone on its own." />
      <Kpis items={[{ v: n('Delivery'), l: 'Delivery', tone: 'r', to: `${SP}fake-delivery-detection` }, { v: n('Payment'), l: 'Payment', tone: 'y', to: `${SP}cod-fraud` }, { v: n('Location'), l: 'Location', tone: 'r', to: `${SP}gps-spoofing` }, { v: UNK.filter((u) => u.st === 'Pending').length, l: 'Unknown devices', to: `${SP}device-security` }]} />
      <Segment value={f} onChange={(k) => { SEC_UI.fr = k; bump() }} items={['All', 'Delivery', 'Payment', 'Location'].map((x) => [x, x])} />
      <Card title={`Flagged events · ${L.length}`}>
        {L.length ? (
          <Table cols={['Type', 'Severity', 'Reference', 'Signal', 'Who', '']}>
            {L.map((e) => (
              <tr key={e.k}>
                <Td>{e.ty}</Td>
                <Td><Badge tone={sevTone(e.sev)}>{e.sev}</Badge></Td>
                <Td>{e.o ? <AwbLink o={e.o} /> : <span className="font-mono text-[13px]">{e.ref}</span>}</Td>
                <Td className="text-[13.5px]">{e.why}</Td>
                <Td>{e.who}</Td>
                <Td>{FRINV[e.k] ? <Badge tone="b">{FRINV[e.k]} · investigating</Badge> : !readOnly && <Button small onClick={() => say(toast, frInv(e, by))}>Open investigation</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No flagged events in this scope</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Delivery flags come from the same location and photo checks as Fake delivery detection; payment flags from run-sheet cash and deposits; location flags from GPS spoofing.</p>
      </Card>
    </>
  )
}
