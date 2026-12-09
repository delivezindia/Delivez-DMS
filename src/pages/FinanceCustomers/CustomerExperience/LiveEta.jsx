import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { etaOf, shareLink } from './services/cx.js'
import { hm } from './components/shared.jsx'

/* ---------- Live delivery ETA ---------- */
export default function LiveEta({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const L = orders.filter((o) => o.st === 'OFD').map((o) => ({ o, e: etaOf(o) })).sort((a, b) => a.e.lo - b.e.lo)
  return (
    <>
      <PageHead title="Live delivery ETA" sub="What customers see: an arrival window that updates with the rider's position, stops ahead and traffic." />
      <Kpis items={[{ v: L.length, l: 'Out for delivery' }, { v: L.filter((x) => x.e.late).length, l: 'Running late', tone: 'r' }, { v: L.filter((x) => x.e.mins <= 30).length, l: 'Arriving in 30 min' }]} />
      <Card title="Live">
        {L.length ? (
          <Table cols={['Shipment', 'Rider', 'Window', 'Arrives in', 'Promised', 'Reasons', '']}>
            {L.map(({ o, e }) => <tr key={o.id} className={e.late ? '[&>td]:bg-[#fdeff0]' : ''}><Td><AwbLink o={o} /><br /><small className="text-muted">{o.cust}</small></Td><Td>{o.rider}</Td><Td className="whitespace-nowrap">{hm(e.lo)} – {hm(e.hi)}</Td><Td>{e.mins} min</Td><Td className="whitespace-nowrap">{fT(o.sla)}</Td><Td className="text-[13px]">{e.why.join(' · ')}</Td><Td>{!readOnly && <Button small onClick={() => { shareLink(o); toast('Live tracking link sent') }}>Send live link</Button>}</Td></tr>)}
          </Table>
        ) : <Empty>Nothing out for delivery</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">The window narrows as the rider gets closer. Customers get an update whenever it moves by more than 15 minutes.</p>
      </Card>
    </>
  )
}
