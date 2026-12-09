import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { SEC_RULE, fakeChk, fkReq, mcPendingFor, photoDups, podOk } from './services/security.js'
import { say, useBy } from './components/shared.jsx'

/* ---------- Fake delivery detection ---------- */
export default function FakeDelivery({ readOnly }) {
  const { orders } = useNetwork()
  const by = useBy()
  const toast = useToast()
  const dups = new Set([...photoDups().values()].flat().map((o) => o.id))
  const L = orders.filter((o) => o.st === 'DEL' && o.pod && !o.podOk).map((o) => [o, fakeChk(o, dups)])
  const bad = L.filter(([, c]) => c.some((x) => !x[1]))
  return (
    <>
      <PageHead title="Fake delivery detection" sub="Every delivery checked for location, time, OTP and photo. Failures are reopened only through maker-checker approval." />
      <Kpis items={[{ v: L.length, l: 'Deliveries checked' }, { v: bad.length, l: 'Failed a check', tone: 'r' }, { v: L.length ? `${Math.round(((L.length - bad.length) / L.length) * 100)}%` : '—', l: 'Passed all', tone: 'g' }]} />
      <Card title="Failed checks">
        {bad.length ? (
          <Table cols={['Shipment', 'Rider', 'Location', 'Time', 'OTP', 'Photo', '']}>
            {bad.map(([o, c]) => {
              const q = mcPendingFor({ t: 'reopen', o: o.id })
              return (
                <tr key={o.id}>
                  <Td><AwbLink o={o} /></Td>
                  <Td>{o.rider || o.pod.rider || 'Counter'}</Td>
                  {c.map((x) => <Td key={x[0]} className={`text-[13px] ${x[1] ? '' : 'font-semibold text-accent'}`}>{x[1] ? '✓' : '✕'} {x[2]}</Td>)}
                  <Td>{!readOnly && (q ? <Badge tone="y">{q.id} · waiting for checker</Badge> : (
                    <div className="flex flex-col items-start gap-1">
                      <Button small onClick={() => say(toast, podOk(o, by))}>Verified by call</Button>
                      <Button small variant="red" onClick={() => say(toast, fkReq(o, c.filter((x) => !x[1]).map((x) => x[0]), by))}>Request reopen</Button>
                    </div>
                  ))}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>Every delivery passed all four checks</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Location tolerance {SEC_RULE.gpsTol} km · a delivery under {SEC_RULE.fastMin} min after the run started is too fast · OTP after more than {SEC_RULE.otpTries} tries fails. Approved reopens move the shipment back to failed delivery for a reattempt.</p>
      </Card>
    </>
  )
}
