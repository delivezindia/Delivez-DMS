import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, Grid, PageHead, Table, Td, useToast } from '@/components/ui'
import { HARDC, RPROF, RWK, WCOL, canEdit, rAct, rWork, rsActivate, rsApprove, rsDiscard, rsEdit, ruleRole, topFactors, wNorm } from './services/rules.js'
import { RE_UI } from './services/routing.js'
import { ProfileTabs, useRE } from './components/parts.jsx'

const USED = { hl: 'Dispatch recommendations for same-city shipments', ent: 'Dispatch recommendations, reassignment and auto-dispatch', hub: 'Hub routing next-hop choice', ic: 'Intercity path choice in hub routing' }
const linkCls = 'inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-line bg-white px-3.5 font-semibold hover:border-ink'

export default function RuleStudio({ readOnly }) {
  const { user } = useRE()
  const toast = useToast()
  const [live, setLive] = useState(null) // slider being dragged: { f, v }
  const k = RE_UI.rsp
  const pr = RPROF.find((p) => p[0] === k)
  const act = rAct(k)
  const wk = rWork(k)
  const cur = wk || act
  const can = !readOnly && canEdit(user.role)
  const w = live ? { ...cur.w, [live.f]: live.v } : cur.w
  const { T, n } = wNorm(w)
  const res = (r) => r.err ? toast(r.err, true) : r.msg && toast(r.msg)
  // Like the artifact's change event: releasing or tabbing off a slider whose value did not move changes nothing.
  const commit = (f, val) => { setLive(null); if (+val !== cur.w[f]) res(rsEdit(k, f, val, user)) }

  return (
    <>
      <PageHead
        title="Routing rule studio"
        sub="Weighted scoring for the Delivez routing engine. Each service family has its own profile; moving a slider creates a draft that must be simulated, approved and activated."
        actions={<><Link to="/routing-engine/simulation" className={linkCls}>Simulate</Link><Link to="/routing-engine/rule-versioning" className={linkCls}>Versions</Link></>}
      />
      <ProfileTabs />
      <Grid>
        <Card title={pr[1]}>
          <p className="mb-3 text-[13.5px] text-muted">{pr[2]}. Active version v{act.v}{wk && <> · editing <b>v{wk.v} ({wk.st.toLowerCase()})</b></>}.</p>
          {RWK.map(([f, l]) => (
            <div key={f} className="mb-2 grid grid-cols-[150px_56px_1fr] items-center gap-2 text-[14px]">
              <label htmlFor={`rs-${f}`}>{l}</label>
              <b className="text-right">{(n[f] * 100).toFixed(1)}%</b>
              <input
                id={`rs-${f}`} type="range" min="0" max="60" step="1" value={w[f]} disabled={!can}
                onChange={(e) => setLive({ f, v: +e.target.value })}
                onPointerUp={(e) => commit(f, e.currentTarget.value)}
                onKeyUp={(e) => commit(f, e.currentTarget.value)}
              />
            </div>
          ))}
          <p className="text-[14px]">Normalized weights <b className={T ? 'text-ok' : 'text-accent'}>{T ? '100%' : '0%'}</b></p>
          <div className="my-2 flex h-4 overflow-hidden rounded-[5px]">
            {RWK.map(([f, l], i) => <i key={f} title={`${l} ${(n[f] * 100).toFixed(1)}%`} style={{ width: `${n[f] * 100}%`, background: WCOL[i] }} />)}
          </div>
          <p className="text-[13.5px] text-muted">{T === 100 ? 'Raw weights add up to 100.' : `Raw weights add up to ${T}; the engine scales them to 100%.`}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {wk?.st === 'Draft' && can && <Button variant="primary" onClick={() => res(rsApprove(k, user))}>Approve v{wk.v}</Button>}
            {wk?.st === 'Approved' && ruleRole(user.role) === 'admin' && !readOnly && <Button variant="yellow" onClick={() => res(rsActivate(k, user))}>Activate v{wk.v}</Button>}
            {wk && can && <Button onClick={() => res(rsDiscard(k))}>Discard v{wk.v}</Button>}
          </div>
          {!can && <p className="mt-2 text-[13.5px] text-muted">Only city operations or the network admin can change routing rules.</p>}
        </Card>
        <Card title="Hard constraints">
          <div className="flex flex-col gap-2">
            {HARDC.map(([h, d]) => <div key={h}><b>🔒 {h}</b><small className="block text-muted">{d}</small></div>)}
          </div>
          <p className="mt-3 text-[13.5px] text-muted">Hard constraints filter out options before scoring. They cannot be weighted, simulated away or overridden by a supervisor.</p>
        </Card>
      </Grid>
      <Card title="Where each profile is used">
        <Table cols={['Profile', 'Used by', 'Active version', 'Top factors']}>
          {RPROF.map(([p, l]) => <tr key={p}><Td><b>{l}</b></Td><Td><small>{USED[p]}</small></Td><Td>v{rAct(p).v}</Td><Td><small>{topFactors(rAct(p).w)}</small></Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
