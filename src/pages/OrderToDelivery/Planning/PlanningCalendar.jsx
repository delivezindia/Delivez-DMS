import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { PICKUPS } from '@/data/pickups.js'
import { Badge, Button, Card, Empty, Grid, Kpis, PageHead } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { PLAN_UI, ROUTES, SLOTS, day0, holidayOf, plCap, plDay, plEst, plSlot, reservedOn } from './services/planning.js'
import { NoStations, usePlanning } from './components/parts.jsx'

export default function PlanningCalendar() {
  const { L, stations } = usePlanning()
  const navigate = useNavigate()
  const [m, setM] = useState(0)
  const [sel, setSel] = useState(day0())
  const first = new Date()
  first.setDate(1)
  first.setHours(0, 0, 0, 0)
  first.setMonth(first.getMonth() + m)
  const lead = (first.getDay() + 6) % 7
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const capOn = (d) => stations.reduce((a, k) => a + plCap(k, d), 0)
  const R = ROUTES.filter((r) => stations.includes(r.stn))
  const P = PICKUPS.filter((p) => stations.includes(p.stn))
  const onDay = (d) => L.filter((o) => plDay(o) === d)
  const load = (d) => onDay(d).length + stations.reduce((a, k) => a + reservedOn(k, d), 0)

  const selShip = onDay(sel)
  const selRoutes = R.filter((r) => r.d === sel)
  const hol = holidayOf(sel)

  return (
    <>
      <PageHead
        title="Planning calendar"
        sub="Planned shipments, routes, pickups and holidays by day. Select a day to see its plan."
        actions={<><Button onClick={() => setM(m - 1)}>‹ Previous</Button><Button onClick={() => setM(0)}>This month</Button><Button onClick={() => setM(m + 1)}>Next ›</Button></>}
      />
      {!stations.length && <Card><NoStations /></Card>}
      <Grid cols="g21">
        <Card title={first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}>
          <div className="grid grid-cols-7 gap-1">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="p-1 text-center text-xs text-muted">{d}</div>)}
            {Array.from({ length: lead }, (_, i) => <div key={`x${i}`} />)}
            {Array.from({ length: days }, (_, i) => {
              const d = new Date(first.getFullYear(), first.getMonth(), i + 1).getTime()
              const n = onDay(d).length
              const ld = load(d)
              const cap = capOn(d)
              const r = R.filter((x) => x.d === d).length
              const pk = P.filter((p) => p.date === d).length
              const h = holidayOf(d)
              const tone = ld > cap ? 'bg-[#fde8ea]' : ld && ld > cap * 0.85 ? 'bg-brand-soft' : 'bg-white'
              return (
                <button key={d} onClick={() => setSel(d)} className={`flex min-h-[78px] flex-col gap-0.5 rounded-lg border p-1.5 text-left ${tone} ${d === day0() ? 'border-2 border-ink' : 'border-line'} ${d === sel ? 'outline-3 outline-brand' : ''}`}>
                  <b className="text-sm">{i + 1}</b>
                  {h && <small className="text-[11px] font-semibold leading-tight text-[#b58900]">{h}</small>}
                  {n > 0 && <small className="text-[11px] leading-tight text-muted max-sm:hidden">{plural(n, 'shipment')}</small>}
                  {r > 0 && <small className="text-[11px] leading-tight text-muted max-sm:hidden">{plural(r, 'route')}</small>}
                  {pk > 0 && <small className="text-[11px] leading-tight text-muted max-sm:hidden">{plural(pk, 'pickup')}</small>}
                </button>
              )
            })}
          </div>
          <p className="mt-2 text-[13.5px] text-muted">Amber above 85% of crew capacity, red over capacity (holidays have none). Includes estimated arrivals and reserved capacity.</p>
        </Card>
        <Card title={new Date(sel).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}>
          {hol && <p className="mb-2 text-sm"><Badge tone="y">Holiday: {hol}</Badge> No deliveries on this day; plan shipments for another day.</p>}
          <Kpis items={[{ v: selShip.length, l: 'Shipments' }, { v: selShip.filter((o) => !plEst(o)).length, l: 'Confirmed' }, { v: selRoutes.length, l: 'Routes' }]} />
          {selShip.length || selRoutes.length ? (
            <>
              {[...new Set(['Any time', ...SLOTS, ...selShip.map(plSlot)])].map((s) => {
                const os = selShip.filter((o) => plSlot(o) === s)
                return os.length ? (
                  <div key={s} className="mb-2">
                    <b className="text-sm">{s} · {os.length}</b>
                    <p className="font-mono text-xs text-muted">{os.slice(0, 8).map((o) => o.awb || o.id).join(', ')}{os.length > 8 && ` +${os.length - 8}`}</p>
                  </div>
                ) : null
              })}
              {selRoutes.length > 0 && (
                <>
                  <h3 className="mb-1 mt-3 font-display text-lg font-bold">Routes</h3>
                  {selRoutes.map((r) => (
                    <div key={r.id} className="py-1 text-sm">
                      <button className="font-mono font-semibold text-info" onClick={() => { PLAN_UI.stn = r.stn; PLAN_UI.route = r.id; PLAN_UI.result = null; navigate('/planning/route-builder') }}>{r.id}</button> · {STATIONS[r.stn].name} · {r.rider} · <Badge tone={r.st === 'Published' ? 'g' : 'n'}>{r.st}</Badge>
                    </div>
                  ))}
                </>
              )}
            </>
          ) : (
            <Empty>Nothing planned for this day</Empty>
          )}
        </Card>
      </Grid>
    </>
  )
}
