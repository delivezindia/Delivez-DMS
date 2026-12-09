import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { BULK_RUNS, MERCHANT, PICKUPS, SCHEDULES, vNeed } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Chip, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { MILK, fo, milkPlan, mkGo, mkStop } from './services/transport.js'
import { Bar, useTM } from './components/parts.jsx'

const DN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export default function MilkRun({ readOnly }) {
  const { orders, stations } = useTM()
  const toast = useToast()
  const open = PICKUPS.filter((p) => stations.includes(p.stn) && ['Requested', 'Assigned'].includes(p.st) && !MERCHANT.hold[p.mer])
  const loops = stations.map((k) => [k, open.filter((p) => p.stn === k)]).filter(([, L]) => new Set(L.map((p) => p.mer)).size > 1)
  const plans = stations.map((k) => [k, milkPlan(k, orders)]).filter(([, p]) => p.stops.length)
  const runs = MILK.filter((r) => stations.includes(r.stn))

  const combine = (k, L) => {
    const b = { id: `BP${101 + BULK_RUNS.length}`, stn: k, ids: L.map((p) => p.id), st: 'Consolidated', t: Date.now() }
    BULK_RUNS.push(b)
    L.forEach((p) => (p.bulk = b.id))
    bump()
    toast(`${plural(L.length, 'pickup')} combined into ${b.id}`)
  }

  return (
    <>
      <PageHead title="Milk-run planning" sub="One vehicle loops through several pickup and delivery points in a single run, in the shortest order." />
      <Card title="Merchant collection loops">
        {loops.length ? (
          <Table cols={['Station', 'Merchants in order', 'Pickups#', 'Packages#', 'Weight#', 'Vehicle needed', 'Recurring schedules', '']}>
            {loops.map(([k, L]) => {
              const S = L.slice().sort((a, b) => (a.win || a.slot).localeCompare(b.win || b.slot))
              const wt = +L.reduce((a, p) => a + p.wt, 0).toFixed(1)
              const sch = SCHEDULES.filter((s) => s.stn === k && s.on)
              const can = L.filter((p) => p.st === 'Requested' && p.ap && !p.bulk)
              return (
                <tr key={k}>
                  <Td>{STATIONS[k].name}</Td>
                  <Td><ol className="list-decimal pl-5 text-[14px]">{S.map((p) => <li key={p.id}>{p.mer} · {p.win || p.slot}</li>)}</ol></Td>
                  <Td num>{L.length}</Td><Td num>{L.reduce((a, p) => a + p.pk, 0)}</Td><Td num>{wt} kg</Td><Td>{vNeed(wt)}</Td>
                  <Td>{sch.length ? sch.map((s) => <div key={s.id} className="text-[13.5px]">{s.mer}: {DN.filter((_, i) => s.days[i]).join(', ')}</div>) : 'None'}</Td>
                  <Td>{can.length >= 2 && !readOnly ? <Button small onClick={() => combine(k, can)}>Combine into one run</Button> : <Link to="/pickup-management/bulk-pickup" className="font-semibold text-info">Bulk runs</Link>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No station has pickups from more than one merchant today</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">One vehicle collects from several merchants in time-window order, then returns to the station. Recurring schedules show which loops repeat each week.</p>
      </Card>
      <Card title="Plan a milk run">
        {plans.length ? (
          <Table cols={['Station', 'Pickups#', 'Deliveries#', 'Stops', 'Distance#', '']}>
            {plans.map(([k, p]) => (
              <tr key={k}>
                <Td>{STATIONS[k].name}</Td><Td num>{p.P.length}</Td><Td num>{p.D.length}</Td>
                <Td>{p.stops.map((s, i) => <Chip key={s.id} dark={s.k === 'P'}>{i + 1}. {s.k === 'P' ? 'Pick' : 'Drop'}</Chip>)}</Td>
                <Td num>{p.km.toFixed(1)} km</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => { const r = mkGo(k, p); toast(`${r.id}: ${r.stops.length} stops for ${r.r}`) }}>Create run</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No open pickups or waiting deliveries to combine</Empty>}
      </Card>
      <Card title="Milk runs">
        {runs.length ? (
          <Table cols={['Run', 'Station', 'Rider / vehicle', 'Progress', 'Next stop', '']}>
            {runs.map((r) => {
              const s = r.stops[r.done]
              return (
                <tr key={r.id}>
                  <Td className="font-mono">{r.id}</Td><Td>{STATIONS[r.stn].name}</Td><Td>{r.r}<br /><small className="text-muted">{r.veh}</small></Td>
                  <Td><Bar p={(r.done / r.stops.length) * 100} label={`${r.done} of ${r.stops.length}`} /></Td>
                  <Td>{s ? (s.k === 'P' ? `Pickup · ${s.id}` : `Delivery · ${fo(s.id)?.awb ?? s.id}`) : <Badge tone="g">Complete</Badge>}</Td>
                  <Td>{s && !readOnly && <Button small onClick={() => mkStop(r)}>Complete stop</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No milk runs yet</Empty>}
      </Card>
    </>
  )
}
