import { Fragment } from 'react'
import { HUBS, VCAP } from '@/data/network.js'
import { dest } from '@/data/hub.js'
import { Card, Kpis, PageHead, Td } from '@/components/ui'
import { fT, fmtN } from '@/utils/format.js'
import { SCHED, dist, hubOf, nextDep, tripWt } from './services/transport.js'
import { DocLink, HT, UBar, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveLineHaulOps } from './components/LiveTransport.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function LineHaulOps(props) {
  return USE_API ? <LiveLineHaulOps /> : <SampleLineHaulOps {...props} />
}

const nm = (k) => HUBS[k].name.replace(' Gateway', '')
const late = (t) => t.dep && t.dep > t.etd + 30 * 60e3

function SampleLineHaulOps() {
  const { trips } = useTM()
  const T = trips.filter((t) => t.kind === 'Line-haul')
  const dep = T.filter((t) => t.dep)
  const ot = dep.filter((t) => t.dep <= t.etd + 30 * 60e3).length
  const C = {}
  T.forEach((t) => (C[`${t.from}>${hubOf(t.to)}`] ??= []).push(t))

  return (
    <>
      <PageHead title="Line-haul operations" sub="Scheduled intercity transport between gateway hubs, by corridor, with departure times, vehicles and manifests." />
      <Kpis items={[
        { v: T.filter((t) => t.st === 'Planned').length, l: 'Loading' },
        { v: T.filter((t) => t.st === 'Departed').length, l: 'On the road' },
        { v: dep.length ? `${Math.round((ot / dep.length) * 100)}%` : '—', l: 'Departed on schedule' },
        { v: SCHED.filter((s) => s.on).length, l: 'Active schedules', to: '/transport-management/transport-scheduling' },
      ]} />
      <Card title="Corridors">
        <HT cols={['Corridor', 'Distance#', 'Trips#', 'Next scheduled departure', 'Vehicles', 'Manifests#', 'Load']}>
          {Object.entries(C).map(([k, L]) => {
            const [a, b] = k.split('>')
            const sc = SCHED.find((x) => x.from === a && x.to === b && x.on)
            const nd = sc && nextDep(sc)
            const cap = L.reduce((s, t) => s + (VCAP[t.vt] || 5000), 0)
            const ld = L.reduce((s, t) => s + tripWt(t), 0)
            return (
              <tr key={k}>
                <Td><b>{nm(a)} → {HUBS[b] ? nm(b) : dest(b)}</b></Td>
                <Td num>{fmtN(Math.round(dist(a, b) * 7))} km</Td>
                <Td num>{L.length}</Td>
                <Td>{nd ? <>{fT(nd)}<br /><small>{sc.vt}</small></> : <small>Ad hoc only</small>}</Td>
                <Td><small>{[...new Set(L.map((t) => t.vt))].join(', ')}</small></Td>
                <Td num>{L.reduce((s, t) => s + t.mfs.length, 0)}</Td>
                <Td className="min-w-[110px]"><UBar u={Math.round((ld / cap) * 100)} /><small>{fmtN(Math.round(ld))} of {fmtN(cap)} kg</small></Td>
              </tr>
            )
          })}
        </HT>
      </Card>
      <Card title="Line-haul trips">
        <HT cols={['Trip', 'Corridor', 'Departure (planned / actual)', 'ETA', 'Vehicle and driver', 'Manifests', 'Status']}>
          {T.slice().reverse().map((t) => (
            <tr key={t.id} className={late(t) ? '[&>td]:bg-[#fde8ea]' : ''}>
              <Td className="font-mono">{t.id}<br /><small>{t.sched || 'Ad hoc'}</small></Td>
              <Td>{nm(t.from)} → {dest(t.to).replace(' Gateway', '')}</Td>
              <Td>{fT(t.etd)}<br /><small>{t.dep ? `Left ${fT(t.dep)}` : 'Not departed'}</small></Td>
              <Td>{fT(t.eta)}</Td>
              <Td className="font-mono"><small>{t.veh}</small><br /><small>{t.vt} · {t.drv}</small></Td>
              <Td><small>{t.mfs.map((i) => <Fragment key={i}><DocLink t="mf" id={i}>{i}</DocLink>{' '}</Fragment>)}</small></Td>
              <Td>{t.st}</Td>
            </tr>
          ))}
        </HT>
      </Card>
    </>
  )
}
