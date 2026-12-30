import { HUBS } from '@/data/network.js'
import { crewId, dest } from '@/data/hub.js'
import { Badge, Button, Card, Kpis, PageHead, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { H, needRelay, now, relayHub, rlDo, rlPlan } from './services/transport.js'
import { HT, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveDriverRelay } from './components/LiveTransportOps.jsx'

// api mode: the live screen (components/LiveTransportOps.jsx); otherwise the reference sample
export default function DriverRelay(props) {
  return USE_API ? <LiveDriverRelay {...props} /> : <SampleDriverRelay {...props} />
}

const isDue = (t) => t.st === 'Departed' && !t.relay && now() > t.dep + (t.hrs / 2) * H
const hubN = (k) => HUBS[k]?.name ?? k

function SampleDriverRelay({ readOnly }) {
  const { trips } = useTM()
  const toast = useToast()
  const T = trips.filter((t) => t.kind === 'Line-haul' && t.st !== 'Arrived' && needRelay(t))
  const plan = (t) => {
    const p = rlPlan(t)
    toast(`Relay at ${hubN(p.at)} · ${p.drv}`)
  }
  const doIt = (t) => {
    const from = t.drv
    const r = rlDo(t)
    toast(`${t.id}: ${from} handed over to ${r.drv} at ${hubN(r.at)}`)
  }

  return (
    <>
      <PageHead title="Driver relay management" sub="Trips longer than 10 hours of driving change drivers at a relay hub so no driver exceeds the limit." />
      <Kpis items={[
        { v: T.length, l: 'Trips needing a relay' },
        { v: T.filter((t) => t.relay).length, l: 'Driver changed' },
        { v: T.filter(isDue).length, l: 'Relay overdue', tone: 'r' },
      ]} />
      <Card title="Long-distance trips">
        <HT cols={['Trip', 'Lane', 'Hours#', 'Relay hub', 'Leg 1 driver', 'Leg 2 driver', 'Status', '']}>
          {T.map((t) => {
            const r = relayHub(t)
            const pl = t.relayPlan || {}
            const due = isDue(t)
            return (
              <tr key={t.id} className={due ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td className="font-mono">{t.id}</Td>
                <Td>{hubN(t.from)} → {dest(t.to)}</Td>
                <Td num>{t.hrs}</Td>
                <Td>{r ? hubN(r) : '—'}</Td>
                <Td>{t.drv}<br /><small className="font-mono text-muted">{crewId(t)}</small></Td>
                <Td>{t.relay ? t.relay.drv : pl.drv || <small className="text-muted">Not planned</small>}</Td>
                <Td>{t.relay ? <Badge tone="g">Changed {fT(t.relay.t).split(', ')[1] ?? fT(t.relay.t)}</Badge> : due ? <Badge tone="r">Due now</Badge> : t.st === 'Planned' ? 'Loading' : 'On leg 1'}</Td>
                <Td>
                  <div className="flex flex-wrap gap-1.5">
                    {!readOnly && !pl.drv && !t.relay && <Button small onClick={() => plan(t)}>Plan relay</Button>}
                    {!readOnly && t.st === 'Departed' && !t.relay && <Button small variant="primary" onClick={() => doIt(t)}>Record driver change</Button>}
                  </div>
                </Td>
              </tr>
            )
          })}
        </HT>
      </Card>
    </>
  )
}
