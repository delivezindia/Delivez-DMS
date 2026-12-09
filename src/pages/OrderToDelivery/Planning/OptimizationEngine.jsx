import { Link } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { STATIONS } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Grid, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, inr, plural } from '@/utils/format.js'
import { CFG, OBJ, PLAN_UI, PLOG, ROUTES, applyOptimisation, fo, runOptimisation } from './services/planning.js'
import { DateSelect, Head, RouteMap, StationSelect, usePlanning } from './components/parts.jsx'

const sign = (x, unit = '') => `${x > 0 ? '+' : ''}${x}${unit}`

export default function OptimizationEngine({ readOnly }) {
  const { stations, stn, date } = usePlanning()
  const { user } = useAuth()
  const toast = useToast()
  const R = ROUTES.filter((r) => r.stn === stn && r.d === date && r.st !== 'Published')
  const res = PLAN_UI.result
  const objLabel = OBJ.find((o) => o[0] === PLAN_UI.obj)[1]

  const run = () => {
    PLAN_UI.result = runOptimisation(R, PLAN_UI.obj)
    if (PLAN_UI.result.note) toast(PLAN_UI.result.note, true)
    bump()
  }
  const apply = () => {
    applyOptimisation(res, stn, user?.roleLabel ?? 'Ops user')
    PLAN_UI.result = null
    bump()
    toast('Optimised routes applied')
  }

  const first = res?.rows[0] && ROUTES.find((r) => r.id === res.rows[0].id)

  return (
    <>
      <PageHead
        title="Optimization engine"
        sub="Re-orders stops, and with balancing moves stops between riders, to meet the chosen objective. Vehicle capacity, cargo compatibility and delivery slots stay as constraints."
        actions={<Head><StationSelect stations={stations} value={stn} /><DateSelect value={date} /></Head>}
      />
      <Grid>
        <Card title="Objective">
          {OBJ.map(([k, l]) => (
            <label key={k} className="flex cursor-pointer items-center gap-2.5 py-1">
              <input type="radio" name="obj" className="size-4 accent-ink" checked={PLAN_UI.obj === k} onChange={() => { PLAN_UI.obj = k; PLAN_UI.result = null; bump() }} />
              {l}
            </label>
          ))}
          <p className="my-2 text-[13.5px] text-muted">{R.length ? `${plural(R.length, 'route')} for this station and day can be optimised.` : 'No open routes for this station and day. Build routes first.'}</p>
          {R.length ? !readOnly && <Button variant="yellow" onClick={run}>Run optimisation</Button> : <Link to="/planning/route-builder" className="font-semibold text-info">Open route builder</Link>}
        </Card>
        <Card title="Constraints">
          <ul className="text-sm">
            {['Vehicle capacity', 'Cargo compatibility from the pooling engine', `Maximum ${CFG.maxStops} stops per rider`, 'Delivery slots penalised when missed', 'Return to station at the end'].map((x) => (
              <li key={x} className="py-0.5"><b className="text-ok">✓</b> {x}</li>
            ))}
          </ul>
        </Card>
      </Grid>

      {res && (
        <>
          <Card title="Result">
            <p className="-mt-1.5 mb-3 text-[13.5px] text-muted">{objLabel} · {fT(res.t)}</p>
            <Kpis
              items={[
                { v: `${sign(+(res.b.km - res.a.km).toFixed(1))} km`, l: 'Distance change', tone: res.b.km <= res.a.km ? 'k' : 'r' },
                { v: `${sign(res.b.mins - res.a.mins)} min`, l: 'Time change' },
                { v: `${res.b.cost - res.a.cost > 0 ? '+' : '−'}${inr(Math.abs(res.b.cost - res.a.cost)).slice(0)}`, l: 'Cost change' },
                { v: `${res.a.late} → ${res.b.late}`, l: 'Slot misses' },
                ...(res.obj === 'balanced' ? [{ v: `${res.sp[0]} → ${res.sp[1]} min`, l: 'Gap between longest and shortest route' }] : []),
              ]}
            />
            <Table cols={['Route', 'Rider', 'Stops#', 'Distance#', 'Time#', 'Cost#', 'Slot misses#', 'CO₂ kg#', '']}>
              {res.rows.map((x) => {
                const r = ROUTES.find((y) => y.id === x.id)
                const better = x.b.km < x.a.km || x.b.late.length < x.a.late.length || x.b.mins < x.a.mins || (res.obj === 'balanced' && x.b.stops !== x.a.stops)
                const ba = (a, b) => <>{a} → <b>{b}</b></>
                return (
                  <tr key={x.id}>
                    <Td className="font-mono">{x.id}</Td>
                    <Td>{r.rider}</Td>
                    <Td num>{ba(x.a.stops, x.b.stops)}</Td>
                    <Td num>{ba(x.a.km, x.b.km)}</Td>
                    <Td num>{ba(x.a.mins, x.b.mins)}</Td>
                    <Td num>{ba(inr(x.a.cost), inr(x.b.cost))}</Td>
                    <Td num>{ba(x.a.late.length, x.b.late.length)}</Td>
                    <Td num>{ba(x.a.co2, x.b.co2)}</Td>
                    <Td><Badge tone={better ? 'g' : 'n'}>{better ? 'Better' : 'No gain'}</Badge></Td>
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
          {first && (
            <Card title={`${first.id}: before and after`}>
              <RouteMap orders={res.rows[0].s.map(fo)} ghost={first.seq.map(fo)} late={res.rows[0].b.late} />
              <p className="mt-2 text-[13.5px] text-muted">Dashed: current order · red: optimised order</p>
            </Card>
          )}
        </>
      )}

      <Card title="Optimization history">
        {PLOG.length ? (
          <Table cols={['When', 'Station', 'Objective', 'Routes#', 'Saved#']}>
            {PLOG.slice(-8).reverse().map((x, i) => (
              <tr key={i}><Td>{fT(x.t)}</Td><Td>{STATIONS[x.k].name}</Td><Td>{x.o}</Td><Td num>{x.n}</Td><Td num>{x.saved} km</Td></tr>
            ))}
          </Table>
        ) : (
          <Empty>Nothing applied yet</Empty>
        )}
      </Card>
    </>
  )
}
