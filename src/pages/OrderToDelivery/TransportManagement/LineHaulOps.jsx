import { HUBS, VCAP } from '@/data/network.js'
import { Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fT, fmtN, pct } from '@/utils/format.js'
import { SCHED, dist, hubLabel, hubOf, isLate, manifestIds, nextDep, schedOf, tripWt } from './services/transport.js'
import { Bar, TripSt, useTM } from './components/parts.jsx'

export default function LineHaulOps() {
  const { trips, cityOK } = useTM()
  const L = trips.filter((t) => t.kind === 'Line-haul')
  const dep = L.filter((t) => t.dep)
  const cor = {}
  L.forEach((t) => (cor[`${t.from}>${hubOf(t.to)}`] ??= []).push(t))
  const nm = (k) => HUBS[k]?.name.replace(' Gateway', '') ?? hubLabel(k)

  return (
    <>
      <PageHead title="Line-haul operations" sub="Scheduled intercity transport between gateway hubs, by corridor, with departure times, vehicles and manifests." />
      <Kpis items={[
        { v: L.filter((t) => t.st === 'Planned').length, l: 'Loading' },
        { v: L.filter((t) => t.st === 'Departed').length, l: 'On the road' },
        { v: pct(dep.length ? Math.round((dep.filter((t) => !isLate(t)).length / dep.length) * 100) : null), l: 'Departed on schedule' },
        { v: SCHED.filter((s) => s.on && (cityOK(s.from) || cityOK(s.to))).length, l: 'Active schedules', to: '/transport-management/transport-scheduling' },
      ]} />
      <Card title="Corridors">
        {Object.keys(cor).length ? (
          <Table cols={['Corridor', 'Distance#', 'Trips#', 'Next scheduled departure', 'Vehicles', 'Manifests#', 'Load']}>
            {Object.entries(cor).map(([k, T]) => {
              const [a, b] = k.split('>')
              const s = schedOf(a, b)
              const nd = s && nextDep(s)
              const ld = Math.round(T.reduce((x, t) => x + (tripWt(t) || t.wt || 0), 0))
              const cap = T.reduce((x, t) => x + (VCAP[t.vt] || 5000), 0)
              return (
                <tr key={k}>
                  <Td><b>{nm(a)} → {nm(b)}</b></Td>
                  <Td num>{fmtN(dist(a, b) * 7)} km</Td>
                  <Td num>{T.length}</Td>
                  <Td>{nd ? <>{fT(nd)}<br /><small className="text-muted">{s.vt}</small></> : <span className="text-muted">Ad hoc only</span>}</Td>
                  <Td>{[...new Set(T.map((t) => t.vt))].join(', ')}</Td>
                  <Td num>{T.reduce((x, t) => x + (t.mfs?.length ?? t.bags ?? 0), 0)}</Td>
                  <Td><Bar p={(ld / cap) * 100} label={`${fmtN(ld)} of ${fmtN(cap)} kg`} /></Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No line-haul trips in this scope</Empty>}
      </Card>
      <Card title="Line-haul trips">
        <Table cols={['Trip', 'Corridor', 'Departure (planned / actual)', 'ETA', 'Vehicle and driver', 'Manifests', 'Status']}>
          {L.map((t) => (
            <tr key={t.id} className={isLate(t) ? '[&>td]:bg-[#fff6d6]' : ''}>
              <Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{t.sched ?? 'Ad hoc'}</small></Td>
              <Td>{nm(t.from)} → {nm(hubOf(t.to))}</Td>
              <Td className="whitespace-nowrap">{t.etd ? fT(t.etd) : '—'}<br /><small className={isLate(t) ? 'text-accent' : 'text-muted'}>{t.dep ? `Left ${fT(t.dep)}` : 'Not departed'}</small></Td>
              <Td className="whitespace-nowrap">{t.eta ? fT(t.eta) : '—'}</Td>
              <Td>{t.veh}<br /><small className="text-muted">{t.vt} · {t.drv}</small></Td>
              <Td className="font-mono text-[13px]">{manifestIds(t).join(', ') || `${t.bags ?? 0} bags`}</Td>
              <Td><TripSt t={t} /></Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
