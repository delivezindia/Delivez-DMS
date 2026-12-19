import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Kpis, PageHead, useToast } from '@/components/ui'
import { AIE, AILOG, AIQ, ENGINES, aiAll, modeOf, recs } from './services/ai.js'
import { day0 } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { P, engPath, say } from './components/shared.jsx'

/* ---------- Automation centre ---------- */
export default function AutomationCentre({ readOnly }) {
  const x = useNetwork()
  const toast = useToast()
  const R = Object.fromEntries(ENGINES.map((k) => [k, recs(k, x)]))
  return (
    <>
      <PageHead title="AI & automation centre" sub="Sixteen engines that recommend actions from live DMS data. Each one can be off, recommend only, or auto-apply low-risk actions. High-risk actions always need a person to approve them." actions={!readOnly && <Button variant="yellow" onClick={() => say(toast, aiAll(x))}>Run all auto-apply engines</Button>} />
      <Kpis items={[{ v: Object.values(R).reduce((a, L) => a + L.length, 0), l: 'Open recommendations' }, { v: AIQ.filter((q) => q.st === 'Pending').length, l: 'Awaiting approval', tone: 'r', to: `${P}approval-queue` }, { v: AILOG.filter((l) => l.t > day0()).length, l: 'Applied today', tone: 'g' }, { v: ENGINES.filter((k) => modeOf(k) === 'auto').length, l: 'Engines on auto' }]} />
      <div className="mb-4 grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
        {AIE.map(([k, n, d, m]) => {
          const L = R[k]
          const off = modeOf(k) === 'off'
          return (
            <Link key={k} to={engPath(k)} className={`flex flex-col gap-1 rounded-lg border-[1.5px] border-line bg-panel p-3 hover:border-ink ${off ? 'opacity-55' : ''}`}>
              <b>{n}</b><small className="text-muted">{d}</small>
              <span className="text-[13.5px]">{L ? `${L.length} recommendations${L.some((r) => r.risk === 'High') ? ` · ${L.filter((r) => r.risk === 'High').length} high risk` : ''}` : 'Interactive'} · {modeOf(k) === 'off' ? 'Off' : modeOf(k) === 'auto' ? 'Auto low risk' : 'Recommend only'}</span>
              <em className="text-[13px] text-muted">{m}</em>
            </Link>
          )
        })}
      </div>
      <p className="text-[13.5px] text-muted">These engines are rule-based scoring on sample data. Accuracy figures are illustrative targets, not measured results.</p>
    </>
  )
}
