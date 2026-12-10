import { Link } from 'react-router-dom'
import { Badge, Card, Kpis, PageHead } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { PLOG, POOLS, ROUTES, holidayOf, i2d, next7, plCap, plDay, plEst, reservedOn } from './services/planning.js'
import { NoStations, usePlanning } from './components/parts.jsx'

export default function PlanningHome({ readOnly }) {
  const { L, stations } = usePlanning()
  const sp = POOLS.filter((p) => stations.includes(p.stn))
  const built = L.filter((o) => o.src === 'Shipment builder').length
  // Only loads that were accepted (approved or routed) count as savings.
  const saved = Math.round(sp.filter((p) => ['Approved', 'Routed'].includes(p.st)).reduce((a, p) => a + p.solo - p.km, 0))
  const optSaved = PLOG.filter((x) => stations.includes(x.k)).reduce((a, x) => a + x.saved, 0)
  const steps = [
    ['1', 'Shipment builder', plural(built, 'built shipment'), 'shipment-builder'],
    ['2', 'Shipment pool', plural(L.length, 'shipment'), 'shipment-pool'],
    ['3', 'Pooling engine', `${sp.filter((p) => p.st === 'Proposed').length} proposed · ${sp.filter((p) => p.st === 'Approved').length} approved`, 'pooling-engine'],
    ['4', 'Route builder', plural(ROUTES.filter((r) => stations.includes(r.stn) && ['Draft', 'Optimised', 'Scheduled'].includes(r.st)).length, 'open route'), 'route-builder'],
    ['5', 'Optimization engine', `${+optSaved.toFixed(1)} km saved`, 'optimization-engine'],
  ]
  return (
    <>
      <PageHead
        title="Planning"
        sub="Plan shipments onto days and slots, pool them into efficient loads, then build and optimise routes before they reach dispatch."
        actions={!readOnly && <Link to="/planning/shipment-builder" className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-brand px-3.5 font-semibold">Build a shipment</Link>}
      />
      {!stations.length && <Card><NoStations /></Card>}
      <Card title="Planning pipeline">
        <div className="flex flex-wrap items-stretch gap-2">
          {steps.map(([n, l, v, to], i) => (
            <div key={n} className="contents">
              {i > 0 && <i className="self-center text-xl not-italic text-muted">→</i>}
              <Link to={`/planning/${to}`} className="flex min-w-[140px] flex-1 flex-col gap-0.5 rounded-lg border border-line bg-panel-2 p-3 hover:border-ink">
                <small className="text-muted">Step {n}</small>
                <b className="text-[15px]">{l}</b>
                <span className="text-[13px]">{v}</span>
              </Link>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[13.5px] text-muted">Planner and calendar decide when; pooling decides what travels together; routing decides the order.</p>
      </Card>
      <Kpis
        items={[
          { v: L.filter((o) => !o.plan && o.st !== 'DS').length, l: 'Unplanned shipments', to: '/planning/shipment-planner' },
          { v: L.filter((o) => o.st === 'DS').length, l: 'At station, ready to route', to: '/planning/shipment-pool' },
          { v: `${saved} km`, l: 'Saved by pooling', sub: 'Approved and routed loads' },
          { v: ROUTES.filter((r) => stations.includes(r.stn) && r.st === 'Published').length, l: 'Routes sent to dispatch', to: '/planning/route-builder' },
        ]}
      />
      <Card title="Next 7 days: planned shipments against crew capacity">
        {next7().map((d) => {
          const n = L.filter((o) => plDay(o) === d).length + stations.reduce((a, k) => a + reservedOn(k, d), 0)
          const cap = stations.reduce((a, k) => a + plCap(k, d), 0)
          const pct = cap ? (n / cap) * 100 : n ? 101 : 0
          const hol = holidayOf(d)
          return (
            <div key={d} className="my-1.5 grid grid-cols-[minmax(120px,190px)_minmax(0,1fr)_80px] items-center gap-2 text-sm">
              <span className="flex flex-wrap items-center gap-1">{i2d(d)} {hol && <Badge tone="y">{hol}</Badge>}</span>
              <div className="h-4 overflow-hidden rounded-[5px] bg-panel-2">
                <i className="block h-full" style={{ width: `${Math.min(100, pct)}%`, background: pct > 100 ? '#D40511' : pct > 85 ? '#e0a800' : '#FFCC00' }} />
              </div>
              <b className="text-right">{n} / {cap}</b>
            </div>
          )
        })}
        <p className="mt-2 text-[13.5px] text-muted">Capacity is riders (including relievers and shifts) × maximum drops per run; holidays have none. Includes {plural(L.filter(plEst).length, 'estimated arrival')} and reserved capacity. Open the <Link to="/planning/calendar" className="font-semibold text-info">calendar</Link> for detail.</p>
      </Card>
    </>
  )
}
