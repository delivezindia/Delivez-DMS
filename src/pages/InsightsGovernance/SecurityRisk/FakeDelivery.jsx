import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Cap, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { gpsTol, fakeChk, fkReq, podOk } from './services/security.js'
import { say, useBy } from './components/shared.jsx'

/* ---------- Fake delivery detection ---------- */
export default function FakeDelivery({ readOnly }) {
  const { orders } = useNetwork()
  const by = useBy()
  const toast = useToast()
  const L = orders.filter((o) => o.st === 'DEL' && o.pod && !o.podOk).map((o) => [o, fakeChk(o)])
  const bad = L.filter(([, c]) => c.some((x) => !x[1]))
  return (
    <>
      <PageHead title="Fake delivery detection" sub="Every delivery checked for location, time, OTP and photo. Failures are reopened only through maker-checker approval." />
      <Kpis items={[{ v: L.length, l: 'Deliveries checked' }, { v: bad.length, l: 'Failed a check', tone: 'r' }, { v: L.length ? `${Math.round(((L.length - bad.length) / L.length) * 100)}%` : '—', l: 'Passed all' }]} />
      <Card title="Failed checks">
        <Table empty cols={['Shipment', 'Rider', 'Location', 'Time', 'OTP', 'Photo', '']}>
          {bad.map(([o, c]) => (
            <tr key={o.id} className="[&>td]:bg-[#fde8ea]">
              <Td><AwbLink o={o} /></Td>
              <Td>{o.pod.rider || 'Counter'}</Td>
              {c.map(([l, ok, d]) => <Td key={l}>{ok ? <span className="font-bold text-ok">✓</span> : <span className="font-bold text-accent">✕</span>} <small>{d}</small></Td>)}
              <Td>{!readOnly && (
                <div className="flex gap-1.5">
                  <Button small onClick={() => say(toast, podOk(o, by))}>Verified by call</Button>
                  <Button small variant="red" onClick={() => say(toast, fkReq(o, by))}>Request reopen</Button>
                </div>
              )}</Td>
            </tr>
          ))}
        </Table>
        <Cap>Location tolerance {gpsTol()} km (Administration › Rules).</Cap>
      </Card>
    </>
  )
}
