import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT, inr } from '@/utils/format.js'
import { RC, day0, rcFix, rcRun, recon } from './services/integrations.js'
import { Cap, say, useMe } from './components/shared.jsx'

/* ---------- Data reconciliation ---------- */
const Res = ({ ok }) => <Badge tone={ok ? 'g' : 'r'}>{ok ? 'Match' : 'Mismatch'}</Badge>
export default function DataReconciliation({ readOnly }) {
  const { orders: L } = useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const r = recon(L)
  const cod = inr(L.reduce((a, o) => a + o.cod, 0))
  const del = L.filter((o) => o.st === 'DEL').length
  const packed = r.mm.filter((x) => /packed/.test(x.why)).length
  const rows = [
    ['Orders received', r.oms, r.wms, L.length, true],
    ['Shipments with AWB', L.filter((o) => o.awb && o.src === 'OMS').length, L.filter((o) => o.awb && o.src === 'WMS').length, L.filter((o) => o.awb).length, true],
    ['Delivered', del - packed, '—', del, !packed],
    ['COD amount', cod, '—', cod, !r.mm.some((x) => /COD/.test(x.why))],
  ]
  return (
    <>
      <PageHead title="Data reconciliation" sub="Daily comparison of shipment records across OMS, WMS and DMS. Differences are listed for correction." actions={!readOnly && <Button onClick={() => say(toast, rcRun(by))}>Run reconciliation now</Button>} />
      <Card title="Record counts">
        <Table cols={['Check', 'OMS#', 'WMS#', 'DMS#', 'Result']}>
          {rows.map(([l, a, b, c, ok]) => <tr key={l}><Td>{l}</Td><Td num>{a}</Td><Td num>{b}</Td><Td num>{c}</Td><Td><Res ok={ok} /></Td></tr>)}
        </Table>
        <Cap>Last run {fT(RC.at ?? day0() + 2 * 36e5)}.</Cap>
      </Card>
      <Card title={`Differences · ${r.mm.length}`}>
        <Table empty cols={['Shipment', 'Difference', '']}>
          {r.mm.map((x) => (
            <tr key={x.o.id} className="bg-accent/5">
              <Td><AwbLink o={x.o} /></Td><Td>{x.why}</Td>
              <Td>{!readOnly && <Button small onClick={() => rcFix(x.o, by)}>Push DMS value to OMS</Button>}</Td>
            </tr>
          ))}
        </Table>
        <Cap>DMS is the source of truth for delivery execution, OMS for commercial data.</Cap>
      </Card>
    </>
  )
}
