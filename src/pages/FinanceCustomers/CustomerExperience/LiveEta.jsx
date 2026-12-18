import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { etaOf, shareLink } from './services/cx.js'
import { RED, hm, usePriv } from './components/shared.jsx'

/* ---------- Live delivery ETA ---------- */
export default function LiveEta({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const { by, pvN } = usePriv()
  const now = Date.now()
  const L = orders.filter((o) => o.st === 'OFD').map((o) => ({ o, e: etaOf(o) })).filter((x) => x.e).sort((a, b) => a.e.p - b.e.p)
  return (
    <>
      <PageHead title="Live delivery ETA" sub="What customers see: an arrival window that updates with the rider's position, stops ahead and traffic." />
      <Kpis items={[{ v: L.length, l: 'Out for delivery' }, { v: L.filter((x) => x.e.p > x.o.sla).length, l: 'Running late', tone: 'r' }, { v: L.filter((x) => x.e.p - now < 30 * 6e4).length, l: 'Arriving in 30 min' }]} />
      <Card title="Live">
        <Table empty cols={['Shipment', 'Rider', 'Window', 'Arrives in', 'Promised', 'Reasons', '']}>
            {L.map(({ o, e }) => <tr key={o.id} className={e.p > o.sla ? RED : ''}><Td><AwbLink o={o} /><br /><small className="text-muted">{pvN(o)}</small></Td><Td>{o.rider}</Td><Td className="whitespace-nowrap">{hm(e.lo)} – {hm(e.hi)}</Td><Td><b>{Math.max(1, Math.round((e.p - now) / 6e4))} min</b></Td><Td className="whitespace-nowrap">{fT(o.sla)}</Td><Td><small>{e.why.join(' · ')}</small></Td><Td>{!readOnly && <Button small onClick={() => { shareLink(o, by); toast('Live tracking link sent') }}>Send live link</Button>}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">The window narrows as the rider gets closer. Customers get an update whenever it moves by more than 15 minutes.</p>
      </Card>
    </>
  )
}
