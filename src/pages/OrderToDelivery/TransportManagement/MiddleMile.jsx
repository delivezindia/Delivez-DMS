import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { VCAP } from '@/data/network.js'
import { dest } from '@/data/hub.js'
import { Badge, Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fT, fmtN, inr, pct } from '@/utils/format.js'
import { H, cutAfter, hubLabel, now, onTime, tCost, tripWt, waitBags } from './services/transport.js'
import { Bar, TripSt, useTM } from './components/parts.jsx'

const MIN = 60e3

export default function MiddleMile() {
  const { trips, cityOK } = useTM()
  const F = trips.filter((t) => t.kind === 'Feeder')
  const lanes = {}
  F.forEach((t) => (lanes[`${t.fc}>${t.to}`] ??= []).push(t))
  const W = waitBags(cityOK).filter((m) => m.direct)
  const sla = F.filter((t) => !t.dep || now() - t.dep < 6 * H).slice(-25)
  const status = (t) => {
    const by = cutAfter((t.dep || t.etd) + t.hrs * H)
    if (t.st === 'Arrived') return t.arr <= by ? ['Met', 'g'] : ['Missed', 'r']
    const e = t.eta || (t.etd || now()) + t.hrs * H
    if (now() > by) return ['Missed', 'r']
    return e > by - 15 * MIN ? ['At risk', 'y'] : ['On track', 'b']
  }

  return (
    <>
      <PageHead title="Middle-mile operations" sub="Inter-hub and hub-to-station transfers inside a city, with transfer capacity and the connection deadline for each delivery wave." />
      <Kpis items={[
        { v: F.filter((t) => t.st !== 'Arrived').length, l: 'Active transfers' },
        { v: F.filter((t) => t.st === 'Arrived').length, l: 'Completed' },
        { v: pct(onTime(F)), l: 'On time' },
        { v: inr(F.reduce((a, t) => a + tCost(t), 0)), l: 'Cost' },
      ]} />
      <Card title="Transfer capacity by lane">
        {Object.keys(lanes).length ? (
          <Table cols={['Lane', 'Transfers#', 'Capacity#', 'Loaded#', 'Utilisation', 'Bags waiting#']}>
            {Object.entries(lanes).map(([k, L]) => {
              const cap = L.reduce((a, t) => a + (VCAP[t.vt] || 1000), 0)
              const ld = Math.round(L.reduce((a, t) => a + (tripWt(t) || t.wt || 0), 0))
              const [fc, to] = k.split('>')
              return (
                <tr key={k}>
                  <Td>{FCS[fc]?.name ?? fc} → {dest(to)}</Td><Td num>{L.length}</Td><Td num>{fmtN(cap)} kg</Td><Td num>{fmtN(ld)} kg</Td>
                  <Td><Bar p={(ld / cap) * 100} label={`${Math.round((ld / cap) * 100)}%`} /></Td>
                  <Td num>{W.filter((m) => m.fc === fc && m.to === to).length}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No feeder transfers in this scope</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Spare capacity on a lane can take waiting bags before another vehicle is booked.</p>
      </Card>
      <Card title="Connection SLA">
        <Table cols={['Transfer', 'To', 'Departure', 'Arrival or ETA', 'Must arrive by', 'Status']}>
          {sla.map((t) => {
            const [s, tone] = status(t)
            return (
              <tr key={t.id}>
                <Td className="font-mono">{t.id}</Td><Td>{dest(t.to)}</Td>
                <Td className="whitespace-nowrap">{t.dep ? fT(t.dep) : `Planned ${fT(t.etd)}`}</Td>
                <Td className="whitespace-nowrap">{fT(t.arr || t.eta || (t.etd || now()) + t.hrs * H)}</Td>
                <Td className="whitespace-nowrap">{fT(cutAfter((t.dep || t.etd) + t.hrs * H))}</Td>
                <Td><Badge tone={tone}>{s}</Badge></Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Bags must reach the station at least an hour before the next delivery wave cut-off (09:30, 14:30, 19:00) to make that wave.</p>
      </Card>
      <Card title="Transfers">
        <Table cols={['Trip', 'From', 'To', 'Vehicle', 'Bags#', 'Load', 'Status']}>
          {F.map((t) => {
            const w = tripWt(t) || t.wt || 0
            const cap = VCAP[t.vt] || 1000
            return (
              <tr key={t.id}>
                <Td className="font-mono">{t.id}</Td><Td>{hubLabel(t.fc || t.from)}</Td><Td>{dest(t.to)}</Td><Td>{t.veh} · {t.vt}</Td><Td num>{t.mfs?.length ?? t.bags}</Td>
                <Td><Bar p={(w / cap) * 100} label={`${fmtN(w)} of ${fmtN(cap)} kg`} /></Td>
                <Td><TripSt t={t} />{t.st === 'Departed' && <><br /><small>ETA {fT(t.eta).slice(-5)}</small></>}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}
