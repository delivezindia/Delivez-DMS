import { USE_API } from '@/config/env.js'
import { LiveOptimizationEngine } from './components/LivePlanning.jsx'
import { Link } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { STATIONS } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Grid, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, inr, plural } from '@/utils/format.js'
import { CFG, OBJ, PLAN_UI, PLOG, ROUTES, applyOptimisation, fo, runOptimisation } from './services/planning.js'
import { DateSelect, Head, NoStations, RouteMap, StationSelect, Sub, usePlanning } from './components/parts.jsx'

const late = (m) => m.late.length

export default function OptimizationEngine(props) {
  return USE_API ? <LiveOptimizationEngine {...props} /> : <SampleOptimizationEngine {...props} />
}

function SampleOptimizationEngine({ readOnly }) {
  const { stations, stn, date } = usePlanning()
  const { user } = useAuth()
  const toast = useToast()
  const R = ROUTES.filter((r) => r.stn === stn && r.d === date && r.st !== 'Published')
  // The last result for this station and day (artifact S.ui.por), while its routes still exist.
  const raw = PLAN_UI.result
  const res = raw && raw.k === stn && raw.d === date && raw.rows.every((x) => ROUTES.some((r) => r.id === x.id)) ? raw : null

  const run = () => {
    if (!R.length) return
    PLAN_UI.result = runOptimisation(R, PLAN_UI.obj, stn, date)
    if (PLAN_UI.result.note) toast(PLAN_UI.result.note, true)
    bump()
  }
  const apply = () => {
    applyOptimisation(res, stn, user?.roleLabel ?? 'Ops user')
    PLAN_UI.result = null
    bump()
    toast('Optimised routes applied')
  }
  const better = (x) => x.b.km < x.a.km - 0.05 || late(x.b) < late(x.a) || x.b.mins < x.a.mins || (res.obj === 'balanced' && x.b.stops !== x.a.stops)
  const first = res?.rows[0] && ROUTES.find((r) => r.id === res.rows[0].id)

  return (
    <>
      <PageHead
        title="Optimization engine"
        sub="Re-orders stops, and with balancing moves stops between riders, to meet the chosen objective. Vehicle capacity, cargo compatibility and delivery slots stay as constraints."
        actions={<Head><StationSelect stations={stations} value={stn} /><DateSelect value={date} /></Head>}
      />
      {!stations.length ? (
        <Card><NoStations /></Card>
      ) : (
        <Grid cols="g21">
          <div className="min-w-0">
            <Card title="Objective">
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {OBJ.map(([k, l]) => (
                  <label key={k} className="flex cursor-pointer items-center gap-2 py-1">
                    <input type="radio" name="pob" value={k} className="size-4 accent-ink" checked={PLAN_UI.obj === k} onChange={() => { PLAN_UI.obj = k; PLAN_UI.result = null; bump() }} />
                    {l}
                  </label>
                ))}
              </div>
              <p className="my-2 text-[13.5px] text-muted">{R.length ? `${plural(R.length, 'route')} for this station and day can be optimised.` : 'No open routes for this station and day. Build routes first.'}</p>
              {!readOnly && R.length > 0 && <Button variant="yellow" onClick={run}>Run optimisation</Button>}
              {!R.length && <Link to="/planning/route-builder" className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-line bg-white px-3.5 font-semibold">Open route builder</Link>}
            </Card>
            {res && (
              <Card title="Result">
                <Sub>{OBJ.find((o) => o[0] === res.obj)[1]} · {fT(res.t)}</Sub>
                <Kpis
                  items={[
                    { v: `${(res.b.km - res.a.km).toFixed(1)} km`, l: 'Distance change', tone: res.b.km <= res.a.km ? '' : 'r' },
                    { v: `${res.b.mins - res.a.mins} min`, l: 'Time change', tone: res.b.mins <= res.a.mins ? '' : 'r' },
                    { v: inr(res.b.cost - res.a.cost), l: 'Cost change', tone: res.b.cost <= res.a.cost ? '' : 'r' },
                    { v: `${res.a.late} → ${res.b.late}`, l: 'Slot misses', tone: res.b.late <= res.a.late ? '' : 'r' },
                    ...(res.obj === 'balanced' && res.sp ? [{ v: `${res.sp[0]} → ${res.sp[1]} min`, l: 'Gap between longest and shortest route', tone: res.sp[1] <= res.sp[0] ? '' : 'r' }] : []),
                  ]}
                />
                <Table cols={['Route', 'Rider', 'Stops#', 'Distance#', 'Time#', 'Cost#', 'Slot misses#', 'CO₂ kg#', '']}>
                  {res.rows.map((x) => {
                    const r = ROUTES.find((y) => y.id === x.id)
                    const ok = better(x)
                    return (
                      <tr key={x.id}>
                        <Td className="font-mono">{x.id}</Td>
                        <Td>{r?.rider ?? '—'}</Td>
                        <Td num>{x.a.stops} → <b>{x.b.stops}</b></Td>
                        <Td num>{x.a.km} → <b>{x.b.km}</b> km</Td>
                        <Td num>{x.a.mins} → <b>{x.b.mins}</b> min</Td>
                        <Td num>{inr(x.a.cost)} → <b>{inr(x.b.cost)}</b></Td>
                        <Td num>{late(x.a)} → <b>{late(x.b)}</b></Td>
                        <Td num>{x.a.co2} → <b>{x.b.co2}</b></Td>
                        <Td><Badge tone={ok ? 'g' : 'n'}>{ok ? 'Better' : 'No gain'}</Badge></Td>
                      </tr>
                    )
                  })}
                </Table>
                {!readOnly && (
                  <div className="mt-3 flex gap-2">
                    <Button variant="primary" onClick={apply}>Apply to routes</Button>
                    <Button onClick={() => { PLAN_UI.result = null; bump() }}>Discard</Button>
                  </div>
                )}
              </Card>
            )}
          </div>
          <div className="min-w-0">
            {first && (
              <Card title={`${first.id}: before and after`}>
                <Sub>Dashed: current order · red: optimised order</Sub>
                <RouteMap orders={res.rows[0].s.map(fo).filter(Boolean)} ghost={first.seq.map(fo).filter(Boolean)} late={res.rows[0].b.late} />
              </Card>
            )}
            <Card title="Constraints">
              <ul className="text-sm">
                {['Vehicle capacity', 'Cargo compatibility from the pooling engine', `Maximum ${CFG.maxStops} stops per rider`, 'Delivery slots penalised when missed', 'Return to station at the end'].map((x) => (
                  <li key={x} className="py-0.5 text-ok">✓ <span className="text-ink">{x}</span></li>
                ))}
              </ul>
            </Card>
            <Card title="Optimization history">
              {PLOG.length ? (
                <Table cols={['When', 'Station', 'Objective', 'Routes#', 'Saved#']}>
                  {PLOG.slice().reverse().slice(0, 8).map((x) => (
                    <tr key={x.t + x.k}><Td>{fT(x.t)}</Td><Td>{STATIONS[x.k]?.name ?? x.k}</Td><Td>{x.o}</Td><Td num>{x.n}</Td><Td num>{x.saved.toFixed(1)} km</Td></tr>
                  ))}
                </Table>
              ) : (
                <Empty>Nothing applied yet</Empty>
              )}
            </Card>
          </div>
        </Grid>
      )}
    </>
  )
}
