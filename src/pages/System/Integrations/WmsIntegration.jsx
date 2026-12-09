import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Card, Kpis, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { RDS } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { day0, inFulfil, wmsEvents, wmsSync, wmsTest } from './services/integrations.js'
import { Adapter, FailNote, IP, failsFor, say, useMe } from './components/shared.jsx'

/* ---------- WMS ---------- */
export default function WmsIntegration({ readOnly }) {
  const { orders } = useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const W = wmsEvents(orders)
  const F = inFulfil(orders)
  return (
    <Adapter k="wms" title="Delivez WMS integration" sub="WMS and DMS exchange shipment events automatically. Nobody re-enters picking, packing, weights or return status." readOnly={readOnly} actions={!readOnly && <Button small variant="yellow" onClick={() => say(toast, wmsSync(orders, by))}>Run WMS sync now</Button>}>
      <Kpis items={[{ v: W.filter((e) => e.t >= day0()).length, l: 'WMS events today' }, { v: F.length, l: 'In fulfilment', to: '/delivery-management' }, { v: failsFor('wms').length, l: 'Failed WMS messages', tone: 'r', to: `${IP}failed-transactions` }]} />
      <FailNote k="wms" />
      <Card title="WMS event → DMS action">
        <Table cols={['WMS event', 'DMS action', 'Events#', 'Waiting#', 'Last received', '']}>
          {RDS.WMS.map((ev, i) => {
            const L = W.filter((e) => e.ev === ev)
            const wait = F.filter((o) => (o.rd ?? 0) === i).length
            return <tr key={ev}><Td>{ev}</Td><Td>{i === RDS.WMS.length - 1 ? 'Shipment ready · AWB can be generated' : `Readiness step ${i + 1} of ${RDS.WMS.length}`}</Td><Td num>{L.length}</Td><Td num>{wait}</Td><Td>{L.length ? fT(Math.max(...L.map((e) => e.t))) : '—'}</Td><Td>{!readOnly && wait > 0 && <Button small onClick={() => say(toast, wmsTest(i, orders, by))}>Send test event</Button>}</Td></tr>
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Test events act on the next shipment in this scope waiting for that step; the readiness shows in Delivery Management.</p>
      </Card>
    </Adapter>
  )
}
