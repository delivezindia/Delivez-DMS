import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Cap, Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { gpsTol, pickupsIn, pkKm, podDist } from './services/security.js'
import { SP } from './components/shared.jsx'

/* ---------- Geofence validation ---------- */
const OD = '[&>td]:bg-[#fde8ea]'
export default function GeofenceValidation() {
  const { orders, stations } = useNetwork()
  const tol = gpsTol()
  const D = orders.filter((o) => o.st === 'DEL' && o.pod).map((o) => [o, podDist(o)])
  const P = pickupsIn(stations).map((p) => [p, pkKm(p)])
  return (
    <>
      <PageHead title="Geofence validation" sub="Every pickup and delivery scan checked against the merchant or customer location." />
      <Kpis items={[{ v: `${D.filter((x) => x[1] <= tol).length} / ${D.length}`, l: 'Deliveries inside geofence' }, { v: `${P.filter((x) => x[1] <= tol).length} / ${P.length}`, l: 'Pickups inside geofence' }, { v: D.filter((x) => x[1] > tol).length + P.filter((x) => x[1] > tol).length, l: 'Outside', tone: 'r' }]} />
      <Card title="Outside the geofence">
        <Table empty cols={['Event', 'Reference', 'Distance', 'Rider', '']}>
          {D.filter((x) => x[1] > tol).map(([o, km]) => (
            <tr key={o.id} className={OD}><Td>Delivery</Td><Td><AwbLink o={o} /></Td><Td>{km} km</Td><Td>{o.pod.rider || '—'}</Td><Td><Link className="font-semibold text-info hover:underline" to={`${SP}fake-delivery-detection`}>Review</Link></Td></tr>
          ))}
          {P.filter((x) => x[1] > tol).map(([p, km]) => (
            <tr key={p.id} className={OD}><Td>Pickup</Td><Td className="font-mono">{p.id} · {p.mer}</Td><Td>{km} km</Td><Td>{p.r || '—'}</Td><Td /></tr>
          ))}
        </Table>
        <Cap>Tolerance {tol} km. The crew app also refuses to mark a delivery when the phone is more than 2 km away.</Cap>
      </Card>
    </>
  )
}
