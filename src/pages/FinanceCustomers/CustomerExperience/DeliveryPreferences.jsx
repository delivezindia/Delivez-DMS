import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Chip, PageHead, Table, Td } from '@/components/ui'
import { mPh } from '@/pages/InsightsGovernance/SecurityRisk/services/security.js'
import { CPREF, prefSample } from './services/cx.js'
import { usePriv } from './components/shared.jsx'

/* ---------- Delivery preferences ---------- */
export default function DeliveryPreferences({ readOnly }) {
  const { orders } = useNetwork()
  const { by, pvN } = usePriv()
  const seen = new Set()
  const L = orders.filter((o) => !['DEL', 'RTO', 'CXL', 'SPL', 'CON'].includes(o.st) && !seen.has(o.phone) && seen.add(o.phone)).slice(0, 30)
  return (
    <>
      <PageHead title="Delivery preferences" sub="Instructions and preferred delivery windows saved per customer and shown to the rider on every delivery." />
      <Card title="Customers with open shipments">
        <Table empty cols={['Customer', 'Open shipment', 'Instructions', 'Preferred window', 'Safe place', '']}>
          {L.map((o) => { const p = CPREF[o.phone]; return <tr key={o.id}><Td><b>{pvN(o)}</b><br /><small className="text-muted">{mPh(o.phone)}</small></Td><Td><AwbLink o={o} /></Td><Td>{p?.ins.length ? p.ins.map((x) => <Chip key={x}>{x}</Chip>) : <small className="text-muted">None</small>}</Td><Td>{p?.win ?? <small className="text-muted">Any time</small>}</Td><Td>{p?.safe || '—'}</Td><Td>{!readOnly && <Button small onClick={() => prefSample(o, by)}>Set sample preferences</Button>}</Td></tr> })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Customers set these on the tracking page or by WhatsApp. Preferred windows are used when the slot engine books a reattempt.</p>
      </Card>
    </>
  )
}
