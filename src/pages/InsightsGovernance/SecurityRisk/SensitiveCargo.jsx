import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Cap, Card, PageHead, Table, Td } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { cargoCounts, cargoViol } from './services/security.js'

/* ---------- Sensitive cargo ---------- */
export default function SensitiveCargo() {
  const { orders, stations } = useNetwork()
  const V = cargoViol(orders)
  return (
    <>
      <PageHead title="Sensitive cargo controls" sub="Who may handle which cargo. Shipments with a restricted category can only go to crew with the matching certification or skill." />
      <Card title="Handling permissions">
        <Table cols={['Cargo category', 'Required', 'Certified crew#']}>
          {cargoCounts(stations).map(([l, req, n]) => <tr key={l}><Td>{l}</Td><Td>{req}</Td><Td num>{n}</Td></tr>)}
        </Table>
      </Card>
      <Card title={`Violations · ${V.length}`}>
        <Table empty cols={['Shipment', 'Category', 'Assigned to', 'Missing', '']}>
          {V.map(({ o, c }) => <tr key={o.id + c[2]} className="[&>td]:bg-[#fde8ea]"><Td><AwbLink o={o} /></Td><Td>{c[0]}</Td><Td>{o.rider}</Td><Td>{c[3]}</Td><Td><Link className="font-semibold text-info hover:underline" to="/lastmile-dispatch/pending-allocation">Reassign</Link></Td></tr>)}
        </Table>
        <Cap>Dispatch already checks skills. Violations here come from manual assignments or certificates that lapsed after assignment.</Cap>
      </Card>
    </>
  )
}
