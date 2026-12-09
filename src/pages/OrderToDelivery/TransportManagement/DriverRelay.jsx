import { HUBS } from '@/data/network.js'
import { crewId } from '@/data/hub.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { hubLabel, hubOf, needRelay, now, relayHub, rlDo, rlPlan } from './services/transport.js'
import { useTM } from './components/parts.jsx'

const due = (t) => t.st === 'Departed' && !t.relay && now() > t.dep + (t.eta - t.dep) / 2

export default function DriverRelay({ readOnly }) {
  const { trips } = useTM()
  const toast = useToast()
  const L = trips.filter((t) => t.st !== 'Arrived' && needRelay(t))

  return (
    <>
      <PageHead title="Driver relay management" sub="Trips longer than 10 hours of driving change drivers at a relay hub so no driver exceeds the limit." />
      <Kpis items={[
        { v: L.length, l: 'Trips needing a relay' },
        { v: L.filter((t) => t.relay).length, l: 'Driver changed' },
        { v: L.filter(due).length, l: 'Relay overdue', tone: 'r' },
      ]} />
      <Card title="Long-distance trips">
        {L.length ? (
          <Table cols={['Trip', 'Lane', 'Hours#', 'Relay hub', 'Leg 1 driver', 'Leg 2 driver', 'Status', '']}>
            {L.map((t) => {
              const rh = t.relay?.at ?? t.relayPlan?.at ?? relayHub(t)
              const l2 = t.relay?.drv ?? t.relayPlan?.drv
              const [st, tone] = t.relay ? [`Changed ${fT(t.relay.t)}`, 'g'] : due(t) ? ['Due now', 'r'] : t.st === 'Planned' ? ['Loading', 'n'] : ['On leg 1', 'b']
              return (
                <tr key={t.id} className={due(t) ? '[&>td]:bg-[#fdeff0]' : ''}>
                  <Td className="font-mono">{t.id}</Td>
                  <Td>{hubLabel(t.from)} → {hubLabel(hubOf(t.to))}</Td>
                  <Td num>{t.hrs} h</Td>
                  <Td>{rh ? HUBS[rh].name : '—'}</Td>
                  <Td>{t.relay?.from ?? t.drv}<br /><small className="text-muted">{crewId({ drv: t.relay?.from ?? t.drv })}</small></Td>
                  <Td>{l2 ?? <span className="text-muted">Not planned</span>}</Td>
                  <Td><Badge tone={tone}>{st}</Badge></Td>
                  <Td>
                    {!readOnly && !t.relay && !t.relayPlan && <Button small onClick={() => { const p = rlPlan(t); toast(`Relay at ${HUBS[p.at].name} · ${p.drv}`) }}>Plan relay</Button>}
                    {!readOnly && !t.relay && t.st === 'Departed' && <Button small variant="primary" className="ml-1" onClick={() => { const old = t.drv; const r = rlDo(t); toast(`${t.id}: ${old} handed over to ${r.drv} at ${HUBS[r.at].name}`) }}>Record driver change</Button>}
                  </Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No long-distance trips need a relay</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">The relay hub is the gateway closest to the middle of the lane. A relay doubles the driver allowance in trip expenses.</p>
      </Card>
    </>
  )
}
