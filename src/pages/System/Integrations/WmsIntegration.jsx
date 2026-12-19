import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT } from '@/utils/format.js'
import { lcStage } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { IX, WEV, blkSince, day0, hovOk, lcAgo, stageName, tripsIn, wmRes, wmSync, wmTest } from './services/integrations.js'
import { AdapterBody, AdapterTabs, Cap, Mono, Payloads, od, say } from './components/shared.jsx'

/* ---------- Delivez WMS integration ---------- */
const ixLast = (L) => (L.length ? fT(L[L.length - 1].t) : '—')
export default function WmsIntegration({ readOnly }) {
  const { orders, returns } = useNetwork()
  const toast = useToast()
  const W = IX().w
  const B = orders.filter((o) => o.blk)
  const P = tripsIn(orders).filter((t) => t.st === 'Planned' && !hovOk(t))
  const feed = W.slice(-12).reverse()
  return (
    <>
      <AdapterTabs />
      <PageHead title="Delivez WMS integration" sub="WMS and DMS exchange shipment events automatically. Nobody re-enters picking, packing, weights or return status." actions={!readOnly && <Button variant="yellow" onClick={() => say(toast, wmSync(orders))}>Run WMS sync now</Button>} />
      <Kpis items={[{ v: W.filter((e) => e.t > day0()).length, l: 'WMS events today' }, { v: orders.filter((o) => lcStage(o) === 1 && o.rdm === 'WMS').length, l: 'In fulfilment' }, { v: B.length, l: 'Blocked shipments', tone: B.length ? 'r' : undefined }, { v: P.length, l: 'Awaiting handover', to: '/hub-operations/warehouse-handover' }]} />
      <Card title="WMS event → DMS action">
        <Table cols={['WMS event', 'DMS action', 'Events#', 'Last received', '']}>
          {WEV.map(([e, a], k) => {
            const L = W.filter((x) => x.ev === e)
            return <tr key={e}><Td className="font-semibold">{e}</Td><Td>{a}</Td><Td num>{L.length}</Td><Td className="whitespace-nowrap">{ixLast(L)}</Td><Td>{!readOnly && <Button small onClick={() => say(toast, wmTest(k, orders, returns))}>Send test event</Button>}</Td></tr>
          })}
        </Table>
        <Cap>Test events act on the next eligible shipment in scope.</Cap>
      </Card>
      <Card title={`Blocked shipments · ${B.length}`}>
        <Table empty cols={['Shipment', 'Stage', 'Discrepancy', 'Since', '']}>
          {B.map((o) => <tr key={o.id} className="bg-accent/5"><Td><AwbLink o={o} /></Td><Td>{stageName(o)}</Td><Td>{o.blk}</Td><Td className="whitespace-nowrap">{lcAgo(blkSince(o))} ago</Td><Td>{!readOnly && <Button small variant="primary" onClick={() => say(toast, wmRes(o))}>Recount OK · release</Button>}</Td></tr>)}
        </Table>
        <Cap>A blocked shipment cannot get an AWB, join a manifest or be handed over until WMS clears it.</Cap>
      </Card>
      <Card title="Event feed">
        <Table empty cols={['Time', 'WMS event', 'Reference', 'DMS action taken']}>
          {feed.map((e, i) => <tr key={i} className={od(!e.ok)}><Td className="whitespace-nowrap">{fT(e.t)}</Td><Td>{e.ev}</Td><Td><Mono>{e.ref}</Mono></Td><Td>{e.act}</Td></tr>)}
        </Table>
      </Card>
      <AdapterBody k="wms" />
      <Payloads />
    </>
  )
}
