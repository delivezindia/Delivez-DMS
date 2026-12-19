import { useNetwork } from '@/hooks/useNetwork.js'
import { Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT } from '@/utils/format.js'
import { podDup, podMiss } from './services/security.js'

/* ---------- POD integrity ---------- */
export default function PodIntegrity() {
  const { orders } = useNetwork()
  const D = orders.filter((o) => o.st === 'DEL' && o.pod)
  const dup = D.filter(podDup)
  const miss = D.filter(podMiss)
  return (
    <>
      <PageHead title="POD integrity" sub="Proof of delivery checked for reused evidence and missing verification." />
      <Kpis items={[{ v: D.length, l: 'Deliveries checked' }, { v: dup.length, l: 'Duplicate evidence', tone: 'r' }, { v: miss.length, l: 'Missing verification' }]} />
      <Card title="Duplicate evidence">
        {dup.length ? (
          <Table cols={['Shipment', 'Finding', 'Rider']}>
            {dup.map((o) => <tr key={o.id}><Td><AwbLink o={o} /></Td><Td><small>Photo matches the POD of another shipment (same image hash)</small></Td><Td>{o.pod.rider || '—'}</Td></tr>)}
          </Table>
        ) : <Empty>No reused photos or signatures</Empty>}
      </Card>
      <Card title="Missing verification">
        {miss.length ? (
          <Table cols={['Shipment', 'Finding', 'Delivered']}>
            {miss.map((o) => <tr key={o.id}><Td><AwbLink o={o} /></Td><Td><small>No OTP or signature; photo only</small></Td><Td>{fT(o.pod.t)}</Td></tr>)}
          </Table>
        ) : <Empty>All deliveries verified</Empty>}
      </Card>
    </>
  )
}
