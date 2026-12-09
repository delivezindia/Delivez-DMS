import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Chip, PageHead, Table, Td } from '@/components/ui'
import { CPREF, mskP, prefSample } from './services/cx.js'

/* ---------- Delivery preferences ---------- */
export default function DeliveryPreferences({ readOnly }) {
  const { orders } = useNetwork()
  const seen = new Set()
  const L = orders.filter((o) => !['DEL', 'RTO', 'CXL'].includes(o.st) && !seen.has(o.phone) && seen.add(o.phone)).slice(0, 30)
  return (
    <>
      <PageHead title="Delivery preferences" sub="Instructions and preferred delivery windows saved per customer and shown to the rider on every delivery." />
      <Card title="Customers with open shipments">
        <Table cols={['Customer', 'Open shipment', 'Instructions', 'Preferred window', 'Safe place', '']}>
          {L.map((o) => { const p = CPREF[o.phone]; return <tr key={o.id}><Td>{o.cust}<br /><small className="text-muted">{mskP(o)}</small></Td><Td><AwbLink o={o} /></Td><Td>{p?.ins.length ? p.ins.map((x) => <Chip key={x}>{x}</Chip>) : <span className="text-muted">None</span>}</Td><Td>{p?.win ?? 'Any time'}</Td><Td>{p?.safe || '—'}</Td><Td>{!readOnly && <Button small onClick={() => prefSample(o)}>Set sample preferences</Button>}</Td></tr> })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Customers set these on the tracking page or by WhatsApp.</p>
      </Card>
    </>
  )
}
