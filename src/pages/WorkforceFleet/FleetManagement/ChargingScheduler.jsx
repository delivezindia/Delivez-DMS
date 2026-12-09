import { rLoad } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { CHS, chsBook, chsNeed, isEV } from './services/fleet.js'
import { Bar, useFleet } from './components/parts.jsx'
import { hm } from './components/shared.jsx'

/* ---------- Charging scheduler ---------- */
export default function ChargingScheduler({ readOnly }) {
  const { V } = useFleet(false)
  const toast = useToast()
  const E = V.filter(isEV).slice(0, 30).map((f) => ({ f, n: chsNeed(f, f.who ? rLoad(f.who, f.base) : 0), s: CHS[f.id] }))
  const st = (x) => (x.n.ready ? ['Ready', 'g'] : x.s ? ['Will be ready', 'b'] : ['Not ready', 'r'])
  return (
    <>
      <PageHead title="Charging scheduler" sub="Plan charging around vehicle availability so every EV has enough charge for its next route." />
      <Kpis items={[{ v: E.filter((x) => x.n.ready).length, l: 'Route ready' }, { v: E.filter((x) => !x.n.ready && x.s).length, l: 'Charging scheduled' }, { v: E.filter((x) => !x.n.ready && !x.s).length, l: 'Need a charge slot', tone: 'r' }]} />
      <Card title="Electric vehicles">
        {E.length ? (
          <Table cols={['Vehicle', 'Battery', 'Needed for next route', 'Available from', 'Charge time#', 'Slot', 'Route readiness', '']}>
            {E.map((x) => {
              const [l, t] = st(x)
              return (
                <tr key={x.f.id}>
                  <Td className="font-mono text-[13.5px]">{x.f.id}</Td><Td><Bar p={x.n.lvl} warn={x.n.lvl < x.n.need} /></Td><Td>{x.n.need}%</Td>
                  <Td>{x.f.who && rLoad(x.f.who, x.f.base) ? 'After current run' : 'Now'}</Td><Td num>{x.n.dur} min</Td>
                  <Td className="text-[13px]">{x.s ? `${x.s.ch} · ${hm(x.s.st)}–${hm(x.s.end)}` : '—'}</Td>
                  <Td><Badge tone={t}>{l}</Badge></Td>
                  <Td>{!readOnly && !x.n.ready && !x.s && <Button small onClick={() => toast(chsBook(x.f, x.n.dur))}>Book slot</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No electric vehicles in this scope</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Needed charge = the next route’s distance against the vehicle’s range, plus a 15% reserve.</p>
      </Card>
    </>
  )
}
