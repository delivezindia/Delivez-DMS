import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { QKEYS, capaNew, qBad, qShip } from './services/quality.js'
import { Ok } from './components/shared.jsx'

const OD = '[&>td]:bg-[#fde8ea]'

/* ---------- Shipment QC ---------- */
export default function ShipmentQc({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const R = orders.filter((o) => ['INB', 'DS', 'OFD', 'HOLD', 'DEL'].includes(o.st)).slice(-40).map((o) => [o, qShip(o)])
  const bad = R.filter(([, q]) => qBad(q))
  return (
    <>
      <PageHead title="Shipment QC" sub="Packaging and condition checks at hub inbound: seal, box condition, label and weight against declared." />
      <Kpis items={[{ v: R.length, l: 'Checked' }, { v: R.length ? `${Math.round(((R.length - bad.length) / R.length) * 100)}%` : '—', l: 'Passed' }, { v: bad.length, l: 'Failed', tone: 'r' }]} />
      <Card title="Results">
        <Table cols={['Shipment', 'Seal', 'Box', 'Label', 'Weight ±10%', '']} empty>
          {R.map(([o, q]) => <tr key={o.id} className={qBad(q) ? OD : ''}><Td><AwbLink o={o} /></Td>{QKEYS.map((k) => <Td key={k}><Ok v={q[k]} /></Td>)}<Td>{qBad(q) && !readOnly && <Button small onClick={() => toast(capaNew(`Shipment QC failure on ${o.awb}`))}>Corrective action</Button>}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
