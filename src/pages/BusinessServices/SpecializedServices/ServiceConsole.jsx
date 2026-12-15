import { Link, useNavigate } from 'react-router-dom'
import { bump } from '@/data/store.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { Button, Card, PageHead, inputCls, useToast } from '@/components/ui'
import { SJ, SVK, SVS, SVX, UI, svAct, svCfg, svPath } from './services/specialized.js'

const LISTS = [[1, 'Dynamic information fields', '◉'], [2, 'Operational checklist', '☐'], [3, 'Assignment rules', '•'], [4, 'Documentation', '•'], [5, 'Delivery verification', '✓']]
const MOVE = '/delivez-move/move-board'
const CCM = '/specialized-services/cold-chain-monitor'

// Artifact sv-con: one service's fields, checklist, assignment rules, documents, verification and actions.
export default function ServiceConsole({ readOnly }) {
  const { user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const k = SVK.includes(UI.svc) ? UI.svc : 'cold'
  const c = SVX[k]
  const s = SVS[k]
  const active = SJ.filter((x) => x.svc === k && x.st === 'Active')
  const j = active.at(-1)
  const run = (a) => {
    if (k === 'cold' && /Monitor/.test(a)) {
      if (j) UI.ccj = j.id
      return navigate(CCM)
    }
    if (k === 'pm' && /workspace/.test(a)) return navigate(MOVE)
    const r = svAct(k, a, user?.name ?? 'Operator')
    toast(r.err || r.msg, !!r.err)
  }

  return (
    <>
      <PageHead title="Specialised service console" sub="Each specialised delivery has its own data fields, checklist, assignment rules, documents and verification. Pick a service to see its configuration." />
      <Card>
        <h2 className="mb-2.5 font-display text-[19px] font-bold">Specialized Service Console</h2>
        <select aria-label="Service" className={`${inputCls} mb-4 w-auto`} value={k} onChange={(e) => { UI.svc = e.target.value; bump() }}>{SVK.map((x) => <option key={x} value={x}>{SVX[x].n}</option>)}</select>
        <div className="mb-4">
          <div className="text-4xl" aria-hidden="true">{s[0]}</div>
          <h3 className="font-display text-2xl font-bold">{c.n}</h3>
          <p className="text-muted">{c.d}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {LISTS.map(([i, l, ic]) => (
            <div key={l} className="rounded-lg border border-line p-3">
              <small className="mb-1.5 block font-semibold text-muted">{l}</small>
              <ul className="text-[14px]">{s[i].map((x) => <li key={x}><i className="mr-1 not-italic text-muted">{ic}</i> {x}</li>)}</ul>
            </div>
          ))}
          <div className="rounded-lg border border-ink bg-brand/10 p-3">
            <small className="mb-1.5 block font-semibold text-muted">Service-specific actions{j ? ` · on ${j.id}` : ''}</small>
            <div className="flex flex-col items-start gap-1.5">{s[6].map((a) => (readOnly ? <span key={a} className="text-[14px]">› {a}</span> : <Button key={a} small onClick={() => run(a)}>› {a}</Button>))}</div>
          </div>
        </div>
        <p className="mt-3 text-[13.5px] text-muted">
          {active.length} active jobs · SLA {svCfg(k).sla} h · <Link to={svPath(k)} className="font-semibold text-info">open workflow</Link>
          {k === 'cold' && <> · <Link to={CCM} className="font-semibold text-info">cold chain monitor</Link></>}
          {k === 'pm' && <> · <Link to={MOVE} className="font-semibold text-info">Delivez Move</Link></>}
        </p>
      </Card>
    </>
  )
}
