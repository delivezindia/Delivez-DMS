import { USE_API } from '@/config/env.js'
import { LivePlanningCalendar } from './components/LivePlanning.jsx'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { PICKUPS } from '@/data/pickups.js'
import { Badge, Button, Card, Empty, Grid, Kpis, PageHead } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { PLAN_UI, ROUTES, SLOTS, day0, dayOf, holidayOf, plCap, plDay, plEst, plSlot } from './services/planning.js'
import { NoStations, Sub, usePlanning } from './components/parts.jsx'

export default function PlanningCalendar(props) {
  return USE_API ? <LivePlanningCalendar {...props} /> : <SamplePlanningCalendar {...props} />
}

function SamplePlanningCalendar() {
  const { L, stations } = usePlanning()
  const navigate = useNavigate()
  const [m, setM] = useState(0)
  const [sel, setSel] = useState(day0())
  const first = new Date(day0())
  first.setDate(1)
  first.setMonth(first.getMonth() + m)
  const lead = (first.getDay() + 6) % 7
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const cap = stations.reduce((a, k) => a + plCap(k), 0)
  const R = ROUTES // every route, as in the artifact
  const onDay = (d) => L.filter((o) => plDay(o) === d)

  const selShip = onDay(sel)
  const selRoutes = R.filter((r) => r.d === sel)
  const hol = holidayOf(sel)

  return (
    <>
      <PageHead
        title="Planning calendar"
        sub="Planned shipments, routes, pickups and holidays by day. Select a day to see its plan."
        actions={<><Button onClick={() => setM((x) => x - 1)}>‹ Previous</Button><Button onClick={() => setM(0)}>This month</Button><Button onClick={() => setM((x) => x + 1)}>Next ›</Button></>}
      />
      {!stations.length && <Card><NoStations /></Card>}
      <Grid cols="g21">
        <Card title={first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}>
          <Sub>Amber above 85% of crew capacity, red over capacity. Days after today include estimated arrivals.</Sub>
          <div className="grid grid-cols-7 gap-1">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="p-1 text-center text-xs text-muted">{d}</div>)}
            {Array.from({ length: lead }, (_, i) => <div key={`x${i}`} />)}
            {Array.from({ length: days }, (_, i) => {
              const d = new Date(first.getFullYear(), first.getMonth(), i + 1).getTime()
              const n = onDay(d).length
              const r = R.filter((x) => x.d === d).length
              // As the artifact: counts pickups (all stations) by their `d` (planned-day) field; the sample
              // pickups carry `date` only, so no pickup count shows until pickups get a planned day.
              const pk = PICKUPS.filter((p) => p.d && dayOf(p.d) === d).length
              const h = holidayOf(d)
              const u = (n / Math.max(1, cap)) * 100
              const tone = u > 100 ? 'bg-[#fde8ea]' : u > 85 ? 'bg-brand-soft' : 'bg-white'
              return (
                <button key={d} onClick={() => setSel(d)} className={`flex min-h-[78px] flex-col gap-0.5 rounded-lg border p-1.5 text-left ${tone} ${d === day0() ? 'border-2 border-ink' : 'border-line'} ${d === sel ? 'outline-3 outline-brand' : ''}`}>
                  <b className="text-sm">{i + 1}</b>
                  {h && <small className="text-[11px] font-semibold leading-tight text-[#b58900]">{h}</small>}
                  {n > 0 && <small className="text-[11px] leading-tight text-muted max-sm:hidden">{n} shipments</small>}
                  {r > 0 && <small className="text-[11px] leading-tight text-muted max-sm:hidden">{plural(r, 'route')}</small>}
                  {pk > 0 && <small className="text-[11px] leading-tight text-muted max-sm:hidden">{plural(pk, 'pickup')}</small>}
                </button>
              )
            })}
          </div>
        </Card>
        <Card title={new Date(sel).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}>
          {hol && <p className="mb-2 text-sm"><Badge tone="y">Holiday: {hol}</Badge> B2B closed; Express and Now run.</p>}
          <Kpis items={[{ v: selShip.length, l: 'Shipments' }, { v: selShip.filter((o) => !plEst(o)).length, l: 'Confirmed' }, { v: selRoutes.length, l: 'Routes' }]} />
          {['Any time', ...SLOTS].map((s) => {
            const os = selShip.filter((o) => plSlot(o) === s)
            return os.length ? (
              <div key={s} className="mb-2">
                <h3 className="font-display text-base font-bold">{`${s} · ${os.length}`}</h3>
                <p className="font-mono text-xs text-muted">{os.slice(0, 8).map((o) => o.awb || o.id).join(', ')}{os.length > 8 && ` +${os.length - 8}`}</p>
              </div>
            ) : null
          })}
          {selRoutes.length > 0 && (
            <>
              <h3 className="mb-1 mt-3 font-display text-lg font-bold">Routes</h3>
              {selRoutes.map((r) => (
                <p key={r.id} className="py-1 text-sm">
                  <button className="font-mono font-semibold text-info" onClick={() => { PLAN_UI.stn = r.stn; PLAN_UI.route = r.id; PLAN_UI.result = null; navigate('/planning/route-builder') }}>{r.id}</button> · {STATIONS[r.stn].name} · {r.rider} · <Badge tone={r.st === 'Published' ? 'g' : 'n'}>{r.st}</Badge>
                </p>
              ))}
            </>
          )}
          {!selShip.length && !selRoutes.length && <Empty>Nothing planned for this day</Empty>}
        </Card>
      </Grid>
    </>
  )
}
