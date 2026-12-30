import { allocate1, sugR } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { BULK_RUNS, DAYS, MERCHANT, PICKUPS, PKWIN, SCHEDULES, vNeed } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Chip, Empty, PageHead, Td, useToast } from '@/components/ui'
import { MILK, fo, milkPlan, mkGo, mkStop } from './services/transport.js'
import { HT, Sub, UBar, lk, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveMilkRun } from './components/LiveTransportOps.jsx'

// api mode: the live screen (components/LiveTransportOps.jsx); otherwise the reference sample
export default function MilkRun(props) {
  return USE_API ? <LiveMilkRun {...props} /> : <SampleMilkRun {...props} />
}

const stnName = (k) => `${STATIONS[k].name}, ${STATIONS[k].cn}`

function SampleMilkRun({ readOnly }) {
  const { orders, stations } = useTM()
  const toast = useToast()
  const P = PICKUPS.filter((p) => stations.includes(p.stn) && ['Requested', 'Assigned'].includes(p.st) && !MERCHANT.hold[p.mer])
  const g = {}
  P.forEach((p) => (g[p.stn] ??= []).push(p))
  const G = Object.entries(g).filter(([, a]) => new Set(a.map((p) => p.mer)).size > 1)
  const M = MILK.filter((m) => stations.includes(m.stn))

  const pkBulk = (k) => {
    const a = PICKUPS.filter((p) => p.stn === k && p.st === 'Requested' && p.ap && !p.bulk && !MERCHANT.hold[p.mer])
    if (a.length < 2) return toast('Need at least two pickups', true)
    const id = `BP${101 + BULK_RUNS.length}`
    BULK_RUNS.push({ id, stn: k, ids: a.map((p) => p.id), st: 'Consolidated', t: Date.now() })
    a.forEach((p) => (p.bulk = id))
    bump()
    toast(`${a.length} pickups consolidated into ${id}`)
  }
  const go = (k) => {
    const r = mkGo(k, milkPlan(k, orders), sugR, allocate1)
    toast(`${r.id}: ${r.stops.length} stops for ${r.r}`)
  }

  return (
    <>
      <PageHead title="Milk-run planning" sub="One vehicle loops through several pickup and delivery points in a single run, in the shortest order." />
      <Card title="Merchant collection loops">
        <Sub>One vehicle collects from several merchants in time-window order, then returns to the station. Recurring schedules show which loops repeat each week.</Sub>
        {G.length ? (
          <HT cols={['Station', 'Merchants in order', 'Pickups#', 'Packages#', 'Weight#', 'Vehicle needed', 'Recurring schedules', '']}>
            {G.map(([k, a]) => {
              const L = a.slice().sort((x, y) => PKWIN.indexOf(x.win) - PKWIN.indexOf(y.win))
              const wt = L.reduce((s, p) => s + p.wt, 0)
              const rs = SCHEDULES.filter((x) => x.stn === k && x.on)
              return (
                <tr key={k}>
                  <Td>{STATIONS[k].name}</Td>
                  <Td><small>{L.map((p, i) => <div key={p.id}>{i + 1}. {p.mer} · {p.win}</div>)}</small></Td>
                  <Td num>{L.length}</Td><Td num>{L.reduce((s, p) => s + p.pk, 0)}</Td><Td num>{wt.toFixed(1)} kg</Td><Td>{vNeed(wt)}</Td>
                  <Td><small>{rs.length ? rs.map((x) => <div key={x.id ?? x.mer}>{x.mer}: {DAYS.filter((_, i) => x.days[i]).join(', ')}</div>) : 'None'}</small></Td>
                  <Td>{!readOnly && L.some((p) => p.st === 'Requested' && p.ap && !p.bulk) ? <Button small variant="primary" onClick={() => pkBulk(k)}>Combine into one run</Button> : <Link to="/pickup-management/bulk-pickup" className={lk}>Bulk runs</Link>}</Td>
                </tr>
              )
            })}
          </HT>
        ) : <Empty>No station has pickups from more than one merchant today</Empty>}
      </Card>
      <Card title="Plan a milk run">
        <HT cols={['Station', 'Pickups#', 'Deliveries#', 'Stops', 'Distance#', '']}>
          {stations.map((k) => [k, milkPlan(k, orders)]).filter(([, p]) => p.stops.length).map(([k, p]) => (
            <tr key={k}>
              <Td>{stnName(k)}</Td><Td num>{p.P.length}</Td><Td num>{p.D.length}</Td>
              <Td><div className="flex flex-wrap gap-1">{p.stops.map((s, i) => <Chip key={s.id} dark={s.k !== 'P'}>{i + 1}. {s.k === 'P' ? 'Pick' : 'Drop'}</Chip>)}</div></Td>
              <Td num>{p.km.toFixed(1)} km</Td>
              <Td>{!readOnly && <Button small variant="primary" onClick={() => go(k)}>Create run</Button>}</Td>
            </tr>
          ))}
        </HT>
      </Card>
      <Card title="Milk runs">
        <HT cols={['Run', 'Station', 'Rider / vehicle', 'Progress', 'Next stop', '']}>
          {M.slice().reverse().map((m) => {
            const n = m.stops[m.done]
            return (
              <tr key={m.id}>
                <Td className="font-mono">{m.id}</Td><Td>{STATIONS[m.stn].name}</Td><Td>{m.r}<br /><small className="text-muted">{m.veh}</small></Td>
                <Td className="min-w-[120px]"><UBar u={Math.round((m.done / m.stops.length) * 100)} /><small className="text-muted">{m.done} of {m.stops.length}</small></Td>
                <Td>{n ? <>{n.k === 'P' ? 'Pickup' : 'Delivery'} · <span className="font-mono">{n.k === 'P' ? n.id : fo(n.id)?.awb}</span></> : <Badge tone="g">Complete</Badge>}</Td>
                <Td>{n && !readOnly && <Button small onClick={() => mkStop(m)}>Complete stop</Button>}</Td>
              </tr>
            )
          })}
        </HT>
      </Card>
    </>
  )
}
