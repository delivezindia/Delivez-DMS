import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT } from '@/utils/format.js'
import { SEC_RULE, photoDups, podFacts } from './services/security.js'
import { SP } from './components/shared.jsx'

/* ---------- POD integrity ---------- */
export default function PodIntegrity() {
  const { orders } = useNetwork()
  const D = orders.filter((o) => o.st === 'DEL' && o.pod)
  const ids = new Set(D.map((o) => o.id))
  const groups = [...photoDups().entries()].filter(([, L]) => L.some((o) => ids.has(o.id)))
  const miss = D.filter((o) => podFacts(o).via === 'Photo only')
  const otp = D.filter((o) => podFacts(o).tries > SEC_RULE.otpTries)
  return (
    <>
      <PageHead title="POD integrity" sub="Proof of delivery checked for reused evidence and missing verification." />
      <Kpis items={[{ v: D.length, l: 'Deliveries checked' }, { v: groups.length, l: 'Reused photos', tone: 'r' }, { v: miss.length, l: 'No OTP or signature', tone: 'y' }, { v: otp.length, l: `OTP after ${SEC_RULE.otpTries}+ failed tries`, tone: 'y' }]} />
      <Card title="Reused evidence">
        {groups.length ? (
          <Table cols={['Photo', 'Shipments', 'Riders']}>
            {groups.map(([p, L]) => <tr key={p}><Td className="font-mono text-[13px]">{p}</Td><Td><div className="flex flex-wrap gap-2">{L.map((o) => <AwbLink key={o.id} o={o} />)}</div></Td><Td>{[...new Set(L.map((o) => o.rider || '—'))].join(', ')}</Td></tr>)}
          </Table>
        ) : <Empty>No reused photos or signatures</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">The same image hash on two PODs. Both deliveries also fail the photo check in <Link className="font-semibold underline" to={`${SP}fake-delivery-detection`}>Fake delivery detection</Link>, where they can be reopened.</p>
      </Card>
      <Card title="Missing or weak verification">
        {miss.length + otp.length ? (
          <Table cols={['Shipment', 'Finding', 'Rider', 'Delivered']}>
            {[...miss, ...otp].map((o) => <tr key={o.id}><Td><AwbLink o={o} /></Td><Td>{podFacts(o).via === 'Photo only' ? 'No OTP or signature; photo only' : `OTP entered after ${podFacts(o).tries - 1} failed tries`}</Td><Td>{o.rider || '—'}</Td><Td>{fT(o.pod.t)}</Td></tr>)}
          </Table>
        ) : <Empty>All deliveries verified</Empty>}
      </Card>
    </>
  )
}
