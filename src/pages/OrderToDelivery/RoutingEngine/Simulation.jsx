import { Link } from 'react-router-dom'
import { bump } from '@/data/store.js'
import { Button, Card, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { RVER, RWK, canEdit, rAct, rWork, rsActivate, rsApprove, ruleRole, wNorm } from './services/rules.js'
import { RE_UI, SIM_ROWS, scopedWaitBags, simDisp, simHub } from './services/routing.js'
import { ProfileTabs, useRE } from './components/parts.jsx'

export default function Simulation({ readOnly }) {
  const { stations, orders, user } = useRE()
  const toast = useToast()
  const k = RE_UI.rsp
  const act = rAct(k)
  const L = RVER[k]
  const cmp = L.find((v) => String(v.v) === RE_UI.rsB) ?? rWork(k) ?? L.filter((v) => v !== act).at(-1) ?? act
  const disp = ['hl', 'ent'].includes(k)
  const run = (w) => (disp ? simDisp(w, stations, orders) : simHub(w, scopedWaitBags(orders)))
  const A = run(act.w)
  const B = run(cmp.w)
  const rows = SIM_ROWS[disp ? 'disp' : 'hub']
  const wk = rWork(k)
  const res = (r) => r.err ? toast(r.err, true) : r.msg && toast(r.msg)
  const fmt = (key, v) => (key === 'cost' ? inr(v) : key === 'km' ? Math.round(v).toLocaleString('en-IN') : v)
  const rp = (w, f) => Math.round(wNorm(w).n[f] * 100)
  const diffW = RWK.filter(([f]) => rp(act.w, f) !== rp(cmp.w, f))

  return (
    <>
      <PageHead title="Simulation" sub="Compare routing profile versions on today’s real workload before activating a change. Hard constraints apply in every run." />
      <ProfileTabs />
      <Card>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-[13.5px] text-muted">Baseline<input className={inputCls} disabled value={`v${act.v} · Active`} /></label>
          <label className="flex flex-col gap-1 text-[13.5px] text-muted">Compare with
            <select className={inputCls} value={String(cmp.v)} onChange={(e) => { RE_UI.rsB = e.target.value; bump() }}>
              {L.map((v) => <option key={v.v} value={String(v.v)}>v{v.v} · {v.st}</option>)}
            </select>
          </label>
        </div>
        <p className="mt-2 text-[13.5px] text-muted">{disp ? 'Re-plans every shipment waiting or out for delivery from the last three days across your stations, from empty riders.' : 'Routes every hub lane with waiting bags plus the main intercity lanes.'}</p>
      </Card>
      <Card title="Results">
        <Table cols={['Measure', `v${act.v} (active)#`, `v${cmp.v} (${cmp.st.toLowerCase()})#`, 'Change']}>
          {rows.map(([l, key, g]) => {
            const d = B[key] - A[key]
            const good = g === 0 || d === 0 ? '' : d * g > 0 ? 'text-ok' : 'text-accent'
            return (
              <tr key={key}>
                <Td>{l}</Td><Td num>{fmt(key, A[key])}</Td><Td num>{fmt(key, B[key])}</Td>
                <Td className={`font-semibold ${good}`}>{d === 0 ? <span className="font-normal">No change</span> : `${d > 0 ? '+' : ''}${key === 'cost' ? inr(Math.round(d)) : key === 'km' ? Math.round(d) : +d.toFixed(1)}`}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Weights compared: {diffW.length ? diffW.map(([f, l]) => `${l} ${rp(act.w, f)}% → ${rp(cmp.w, f)}%`).join(' · ') : 'identical'}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {!readOnly && wk && wk === cmp && wk.st === 'Draft' && canEdit(user.role) && <Button variant="primary" onClick={() => res(rsApprove(k, user))}>Approve v{wk.v}</Button>}
          {!readOnly && wk && wk === cmp && wk.st === 'Approved' && ruleRole(user.role) === 'admin' && <Button variant="yellow" onClick={() => res(rsActivate(k, user))}>Activate v{wk.v}</Button>}
          <Link to="/routing-engine/routing-rule-studio" className="font-semibold text-info">Edit weights</Link>
        </div>
      </Card>
    </>
  )
}
