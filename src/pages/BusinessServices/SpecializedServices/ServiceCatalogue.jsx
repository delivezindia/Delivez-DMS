import { Link } from 'react-router-dom'
import { PageHead } from '@/components/ui'
import { SVK, SVS, SVX, jobsOf, svCfg, svPath, svSteps } from './services/specialized.js'

export default function ServiceCatalogue() {
  return (
    <>
      <PageHead title="Specialised services" sub="Each service runs as its own configurable workflow in the same DMS: extra steps, checks and evidence on top of the standard shipment flow." />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,270px),1fr))] gap-3">
        {SVK.map((k) => {
          const c = SVX[k]
          const cfg = svCfg(k)
          return (
            <Link key={k} to={svPath(k)} className={`flex flex-col gap-1 rounded-lg border p-4 hover:border-ink ${cfg.on ? 'border-line bg-panel' : 'border-dashed border-line bg-panel-2 opacity-70'}`}>
              <b className="text-[17px]"><span aria-hidden="true">{SVS[k][0]}</span> {c.n}</b>
              <small className="text-muted">{c.d}</small>
              <span className="text-[13.5px]">{jobsOf(k).filter((j) => j.st === 'Active').length} active · {svSteps(k).length} steps · SLA {cfg.sla} h{cfg.on ? '' : ' · disabled'}</span>
              <em className="text-[12.5px] not-italic text-muted">{Object.values(c.caps).map((x) => x.l).join(' · ')}</em>
            </Link>
          )
        })}
      </div>
    </>
  )
}
