import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { VCAP } from '@/data/network.js'
import { dest } from '@/data/hub.js'
import { Badge, Card, Empty, Kpis, PageHead, Td } from '@/components/ui'
import { fT, fmtN, inr } from '@/utils/format.js'
import { H, cutAfter, now, tCost, tripWt, waitBags } from './services/transport.js'
import { HT, Sub, UBar, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveMiddleMile } from './components/LiveTransport.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function MiddleMile(props) {
  return USE_API ? <LiveMiddleMile /> : <SampleMiddleMile {...props} />
}

const TONE = { Met: 'g', 'On track': 'b', 'At risk': 'y', Missed: 'r' }

function SampleMiddleMile() {
  const { trips, bags } = useTM()
  const T = trips.filter((t) => t.kind === 'Feeder')
  const lanes = {}
  T.forEach((t) => (lanes[`${t.fc}>${t.to}`] ??= []).push(t))
  const wb = waitBags(bags).filter((m) => m.direct)
  const sla = T.filter((t) => t.st !== 'Planned' || t.etd > now() - 6 * H).slice(-25).reverse().map((t) => {
    const hrs = t.hrs || 1.5
    const cut = cutAfter(t.etd + hrs * H)
    const a = t.arr && t.dep && t.arr - t.dep > 3 * H * hrs ? t.dep + hrs * H : t.arr || t.eta
    const st = t.arr ? (a <= cut ? 'Met' : 'Missed') : a > cut ? 'At risk' : 'On track'
    return { t, cut, a, st }
  })
  const act = T.filter((t) => t.st !== 'Arrived')
  const arrived = T.filter((t) => t.arr)

  return (
    <>
      <PageHead title="Middle-mile operations" sub="Inter-hub and hub-to-station transfers inside a city, with transfer capacity and the connection deadline for each delivery wave." />
      <Card title="Transfer capacity by lane">
        <Sub>Spare capacity on a lane can take waiting bags before another vehicle is booked.</Sub>
        <HT cols={['Lane', 'Transfers#', 'Capacity#', 'Loaded#', 'Utilisation', 'Bags waiting#']}>
          {Object.entries(lanes).map(([k, L]) => {
            const [fc, to] = k.split('>')
            const cap = L.reduce((a, t) => a + (VCAP[t.vt] || 1000), 0)
            const ld = L.reduce((a, t) => a + tripWt(t), 0)
            const w = wb.filter((m) => m.fc === fc && m.to === to)
            return (
              <tr key={k}>
                <Td>{FCS[fc].name} → {dest(to)}</Td><Td num>{L.length}</Td><Td num>{fmtN(cap)} kg</Td><Td num>{fmtN(Math.round(ld))} kg</Td>
                <Td className="min-w-[110px]"><UBar u={Math.round((ld / cap) * 100)} /></Td>
                <Td num className={w.length ? '' : 'text-muted'}>{w.length}</Td>
              </tr>
            )
          })}
        </HT>
      </Card>
      <Card title="Connection SLA">
        <Sub>Bags must reach the station at least an hour before the next delivery wave cut-off (09:30, 14:30, 19:00) to make that wave.</Sub>
        {sla.length ? (
          <HT cols={['Transfer', 'To', 'Departure', 'Arrival or ETA', 'Must arrive by', 'Status']}>
            {sla.map((x) => (
              <tr key={x.t.id}>
                <Td className="font-mono">{x.t.id}</Td><Td>{dest(x.t.to)}</Td><Td>{x.t.dep ? fT(x.t.dep) : `Planned ${fT(x.t.etd)}`}</Td>
                <Td>{fT(x.a)}</Td><Td>{fT(x.cut)}</Td><Td><Badge tone={TONE[x.st]}>{x.st}</Badge></Td>
              </tr>
            ))}
          </HT>
        ) : <Empty>No transfers</Empty>}
      </Card>
      <Kpis items={[
        { v: act.length, l: 'Active transfers' },
        { v: T.filter((t) => t.st === 'Arrived').length, l: 'Completed' },
        { v: T.length ? `${Math.round((T.filter((t) => t.arr && t.arr <= t.eta + 9e5).length / Math.max(1, arrived.length)) * 100)}%` : '—', l: 'On time' },
        { v: inr(T.reduce((a, t) => a + tCost(t), 0)), l: 'Cost' },
      ]} />
      <Card title="Transfers">
        <HT cols={['Trip', 'From', 'To', 'Vehicle', 'Bags#', 'Load', 'Status']}>
          {T.slice().reverse().map((t) => (
            <tr key={t.id}>
              <Td className="font-mono">{t.id}</Td><Td>{FCS[t.fc].name}</Td><Td>{dest(t.to)}</Td><Td>{t.veh} · {t.vt}</Td><Td num>{t.mfs.length}</Td>
              <Td className="min-w-[110px]"><UBar u={Math.round((tripWt(t) / (VCAP[t.vt] || 5000)) * 100)} /></Td>
              <Td>{t.st}{t.st === 'Departed' ? ` · ETA ${fT(t.eta).split(', ')[1]}` : ''}</Td>
            </tr>
          ))}
        </HT>
      </Card>
    </>
  )
}
