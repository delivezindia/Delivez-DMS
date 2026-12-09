import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { SEC_RULE, pickupsIn, pkKm, podFacts } from './services/security.js'
import { SP } from './components/shared.jsx'

/* ---------- Geofence validation ---------- */
export default function GeofenceValidation() {
  const { orders, stations } = useNetwork()
  const tol = SEC_RULE.gpsTol
  const D = orders.filter((o) => o.st === 'DEL' && o.pod).map((o) => [o, podFacts(o).km])
  const P = pickupsIn(stations).map((p) => [p, pkKm(p)])
  const out = [...D.filter((x) => x[1] > tol).map(([o, km]) => ({ k: o.id, ev: 'Delivery', ref: <AwbLink o={o} />, km, who: o.rider || '—', act: o.podOk ? <Badge tone="g">Verified by call</Badge> : <Link className="font-semibold underline" to={`${SP}fake-delivery-detection`}>Review</Link> })), ...P.filter((x) => x[1] > tol).map(([p, km]) => ({ k: p.id, ev: 'Pickup', ref: `${p.id} · ${p.mer}`, km, who: p.r || '—', act: <Link className="font-semibold underline" to="/pickup-management/pickup-verification">Pickup verification</Link> }))].sort((a, b) => b.km - a.km)
  return (
    <>
      <PageHead title="Geofence validation" sub="Every pickup and delivery scan checked against the merchant or customer location." />
      <Kpis items={[{ v: `${D.filter((x) => x[1] <= tol).length} / ${D.length}`, l: 'Deliveries inside geofence' }, { v: `${P.filter((x) => x[1] <= tol).length} / ${P.length}`, l: 'Pickups inside geofence' }, { v: out.length, l: 'Outside', tone: out.length ? 'r' : undefined }]} />
      <Card title="Outside the geofence">
        {out.length ? (
          <Table cols={['Event', 'Reference', 'Distance', 'Crew', '']}>
            {out.map((x) => <tr key={x.k}><Td>{x.ev}</Td><Td>{x.ref}</Td><Td className="font-semibold">{x.km} km</Td><Td>{x.who}</Td><Td>{x.act}</Td></tr>)}
          </Table>
        ) : <Empty>Every scan was inside the geofence</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Tolerance {tol} km from the address. Delivery distances are the same values used by Fake delivery detection.</p>
      </Card>
    </>
  )
}
