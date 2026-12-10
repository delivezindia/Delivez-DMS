import { Link } from 'react-router-dom'
import { Badge, Card, Kpis, PageHead } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { PLOG, POOLS, ROUTES, holidayOf, i2d, next7, plCap, plDay, plEst } from './services/planning.js'
import { usePlanning } from './components/parts.jsx'

export default function PlanningHome() {
  const { L, stations } = usePlanning()
  const sp = POOLS.filter((p) => stations.includes(p.stn))
  const built = L.filter((o) => o.src === 'Shipment builder').length
  const saved = Math.round(sp.filter((p) => p.st !== 'Rejected').reduce((a, p) => a + p.solo - p.km, 0))
  const cap = stations.reduce((a, k) => a + plCap(k), 0)
  const steps = [
    ['1', 'Shipment builder', plural(built, 'built shipment'), 'shipment-builder'],
    ['2', 'Shipment pool', plural(L.length, 'shipment'), 'shipment-pool'],
    ['3', 'Pooling engine', `${sp.filter((p) => p.st === 'Proposed').length} proposed · ${sp.filter((p) => p.st === 'Approved').length} approved`, 'pooling-engine'],
    ['4', 'Route builder', plural(ROUTES.filter((r) => stations.includes(r.stn) && ['Draft', 'Optimised'].includes(r.st)).length, 'open route'), 'route-builder'],
    ['5', 'Optimization engine', `${Math.round(PLOG.reduce((a, x) => a + x.saved, 0))} km saved`, 'optimization-engine'],
  ]
  return (
    <>
      <PageHead
        title="Planning"
        sub="Plan shipments onto days and slots, pool them into efficient loads, then build and optimise routes before they reach dispatch."
        actions={<Link to="/planning/shipment-builder" className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-brand px-3.5 font-semibold">Build a shipment</Link>}
      />
      <Card title="Planning pipeline">
        <div className="flex flex-wrap items-stretch gap-2">
          {steps.map(([n, l, v, to], i) => (
            <div key={n} className="contents">
              {i > 0 && <i className="self-center text-xl not-italic text-muted">→</i>}
              <Link to={`/planning/${to}`} className={`flex min-w-[140px] flex-1 flex-col gap-0.5 rounded-lg border p-3 ${i === 4 ? 'border-brand bg-brand/10' : 'border-line bg-panel-2'}`}>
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
          { v: `${saved} km`, l: 'Saved by pooling' },
          { v: ROUTES.filter((r) => stations.includes(r.stn) && r.st === 'Published').length, l: 'Routes sent to dispatch', to: '/planning/route-builder' },
        ]}
      />
      <Card title="Next 7 days: planned shipments against crew capacity">
        {next7().map((d) => {
          const n = L.filter((o) => plDay(o) === d).length
          const pct = cap ? (n / cap) * 100 : 0
          const hol = holidayOf(d)
          return (
            <div key={d} className="my-1.5 grid grid-cols-[170px_minmax(0,1fr)_80px] items-center gap-2 text-sm">
              <span>{i2d(d)} {hol && <Badge tone="y">{hol}</Badge>}</span>
              <div className="h-4 overflow-hidden rounded-[5px] bg-panel-2">
                <i className="block h-full" style={{ width: `${Math.min(100, pct)}%`, background: pct > 100 ? '#D40511' : pct > 85 ? '#e0a800' : '#FFCC00' }} />
              </div>
              <b className="text-right">{n} / {cap}</b>
            </div>
          )
        })}
        <p className="mt-2 text-[13.5px] text-muted">Capacity is riders × maximum drops per run. Includes {L.filter(plEst).length} estimated arrivals. Open the <Link to="/planning/calendar" className="font-semibold text-info">calendar</Link> for detail.</p>
      </Card>
    </>
  )
}
