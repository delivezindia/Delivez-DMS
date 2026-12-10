import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { Button, Card, PageHead, inputCls, useToast } from '@/components/ui'
import { CC_UI, SJ, SVK, SVS, SVX, svAct, svCfg, svPath } from './services/specialized.js'

const LISTS = [[1, 'Dynamic information fields', '◉'], [2, 'Operational checklist', '☐'], [3, 'Assignment rules', '•'], [4, 'Documentation', '•'], [5, 'Delivery verification', '✓']]

export default function ServiceConsole({ readOnly }) {
  const { user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [k, setK] = useState('cold')
  const c = SVX[k]
  const s = SVS[k]
  const act = SJ.filter((x) => x.svc === k && x.st === 'Active')
  const run = (a) => {
    if (k === 'cold' && /Monitor/.test(a)) {
      if (act.length) CC_UI.j = act.at(-1).id
      return navigate('/specialized-services/cold-chain-monitor')
    }
    if (k === 'pm' && /workspace/.test(a)) return navigate('/delivez-move')
    const r = svAct(k, a, user?.name ?? 'Operator')
    toast(r.err || r.msg, !!r.err)
  }

  return (
    <>
      <PageHead title="Specialised service console" sub="Each specialised delivery has its own data fields, checklist, assignment rules, documents and verification. Pick a service to see its configuration." />
      <Card>
        <label className="mb-4 flex max-w-sm flex-col gap-1 text-[13.5px] text-muted">Service
          <select className={inputCls} value={k} onChange={(e) => setK(e.target.value)}>{SVK.map((x) => <option key={x} value={x}>{SVX[x].n}</option>)}</select>
        </label>
        <div className="mb-4 flex items-start gap-3">
          <span className="text-4xl" aria-hidden="true">{s[0]}</span>
          <div><h2 className="font-display text-2xl font-bold">{c.n}</h2><p className="text-muted">{c.d}</p></div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {LISTS.map(([i, l, ic]) => (
            <section key={l} className="rounded-lg border border-line p-3">
              <h3 className="mb-1.5 font-semibold">{l}</h3>
              <ul className="text-[14px]">{s[i].map((x) => <li key={x}><span className="mr-1.5 text-muted" aria-hidden="true">{ic}</span>{x}</li>)}</ul>
            </section>
          ))}
          <section className="rounded-lg border border-ink bg-brand/10 p-3">
            <h3 className="mb-1.5 font-semibold">Service-specific actions{act.length ? ` · on ${act.at(-1).id}` : ''}</h3>
            <div className="flex flex-col items-start gap-1.5">{s[6].map((a) => <Button key={a} small disabled={readOnly} onClick={() => run(a)}>› {a}</Button>)}</div>
          </section>
        </div>
        <p className="mt-3 text-[13.5px] text-muted">
          {act.length} active jobs · SLA {svCfg(k).sla} h · <Link to={svPath(k)} className="font-semibold text-info">open workflow</Link>
          {k === 'cold' && <> · <Link to="/specialized-services/cold-chain-monitor" className="font-semibold text-info">cold chain monitor</Link></>}
          {k === 'pm' && <> · <Link to="/delivez-move" className="font-semibold text-info">Delivez Move</Link></>}
        </p>
      </Card>
    </>
  )
}
