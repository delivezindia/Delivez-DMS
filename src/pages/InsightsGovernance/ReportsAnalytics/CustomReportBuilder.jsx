import { useState } from 'react'
import { ST } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { ROLES } from '@/config/roles.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { Button, Card, Empty, Grid, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { BIZN, RB, RDIM, RMEA, SAVED, fmtM, rbNew, rbOpen, rbRun, rbSave, rbSch, rbTable } from './services/reports.js'
import { Bar, copy, useRange } from './components/shared.jsx'

const say = (toast, r) => (r?.err ? toast(r.err, true) : r?.msg && toast(r.msg))

const roleName = (r) => r.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())

/* ---------- Custom report builder ---------- */
const FREQ = ['Daily 08:00', 'Weekly Monday 08:00', 'Monthly 1st 08:00']

export default function CustomReportBuilder({ readOnly }) {
  const { orders, rl } = useRange()
  const { user } = useAuth()
  const toast = useToast()
  const [sch, setSch] = useState({ f: FREQ[0], to: '' })
  const r = RB
  const rows = rbRun(orders, r)
  const m0 = r.mea[0]
  const top = rows.slice(0, 12)
  const mx = Math.max(1, ...top.map((x) => x.v[m0] || 0))
  const set = (k, v) => { r[k] = v; bump() }
  const SR = SAVED.filter((x) => x.roles.includes(user?.role))
  const lbl = 'flex flex-col gap-1 text-[13px] text-muted'
  return (
    <>
      <PageHead title="Custom report builder" sub="Pick a grouping, measures, a formula and filters; chart it, save it, share it by role, export it or schedule it." actions={!readOnly && <Button small onClick={rbNew}>New report</Button>} />
      <Grid cols="g21">
        <Card title={r.name || 'Untitled report'}>
          <p className="-mt-1 mb-3 text-[13.5px] text-muted">{rows.length} groups · {rl}</p>
          {rows.length ? (
            <>
              <div className="mb-4 flex flex-col gap-2">
                {top.map((x) => <div key={x.k} className="flex items-center gap-3 text-[14px]"><span className="w-44 shrink-0 truncate">{x.k}</span><Bar v={x.v[m0] || 0} max={mx} /><span className="w-24 shrink-0 text-right">{fmtM(m0, x.v[m0])}</span></div>)}
                {rows.length > 12 && <small className="text-muted">Chart shows the top 12 of {rows.length} groups by {m0}.</small>}
              </div>
              <Table cols={[r.dim, ...r.mea.map((m) => `${m}#`), ...(r.fx ? ['Formula#'] : [])]}>
                {rows.map((x) => <tr key={x.k}><Td>{x.k}</Td>{r.mea.map((m) => <Td key={m} num>{fmtM(m, x.v[m])}</Td>)}{r.fx && <Td num>{x.fx == null ? <span className="font-semibold text-accent">Invalid</span> : x.fx.toLocaleString('en-IN')}</Td>}</tr>)}
              </Table>
            </>
          ) : <Empty>No data for these filters</Empty>}
        </Card>
        <div className="flex flex-col gap-4">
          <Card title="Design">
            <div className="flex flex-col gap-2.5">
              <label className={lbl}>Report name<input className={inputCls} disabled={readOnly} placeholder="e.g. Hub success by week" value={r.name} onChange={(e) => set('name', e.target.value)} /></label>
              <label className={lbl}>Group by<select className={inputCls} value={r.dim} onChange={(e) => set('dim', e.target.value)}>{Object.keys(RDIM).map((k) => <option key={k}>{k}</option>)}</select></label>
              <label className={lbl}>Business<select className={inputCls} value={r.fl.biz} onChange={(e) => { r.fl.biz = e.target.value; bump() }}><option value="">All</option>{Object.entries(BIZN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label className={lbl}>Status<select className={inputCls} value={r.fl.st} onChange={(e) => { r.fl.st = e.target.value; bump() }}><option value="">All</option>{Object.entries(ST).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></label>
              <fieldset className="flex flex-col gap-1"><legend className="mb-1 text-[13px] text-muted">Measures</legend>
                {Object.keys(RMEA).map((m) => <label key={m} className="flex items-center gap-2 text-[14px]"><input type="checkbox" className="h-4 w-4" checked={r.mea.includes(m)} onChange={(e) => { r.mea = e.target.checked ? [...r.mea, m] : r.mea.filter((x) => x !== m); if (!r.mea.length) r.mea = ['Shipments']; bump() }} />{m}</label>)}
              </fieldset>
              <label className={lbl}>Formula<input className={`${inputCls} font-mono`} placeholder="{Delivered} ÷ {Shipments} × 100" value={r.fx} onChange={(e) => set('fx', e.target.value)} /></label>
              <small className="text-muted">Use measure names in braces with + − × ÷ and brackets.</small>
            </div>
          </Card>
          <Card title="Save, share and export">
            <fieldset className="mb-3 flex flex-col gap-1"><legend className="mb-1 text-[13px] text-muted">Share with roles</legend>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1">{Object.values(ROLES).map((k) => <label key={k} className="flex items-center gap-2 text-[13.5px]"><input type="checkbox" className="h-4 w-4" disabled={readOnly} checked={r.roles.includes(k)} onChange={(e) => { r.roles = e.target.checked ? [...r.roles, k] : r.roles.filter((x) => x !== k); bump() }} />{roleName(k)}</label>)}</div>
            </fieldset>
            <div className="flex flex-wrap gap-2">
              {!readOnly && <Button small variant="primary" onClick={() => say(toast, rbSave(user?.name ?? 'Unknown'))}>{r.id ? 'Save changes' : 'Save report'}</Button>}
              <Button small onClick={() => copy(toast, rbTable(rows, r, ','), 'CSV copied')}>Copy CSV</Button>
              <Button small onClick={() => copy(toast, rbTable(rows, r, '\t'), 'Copied; paste into Excel')}>Copy for Excel</Button>
              <Button small onClick={() => { try { window.print() } catch { toast('Printing is blocked here', true) } }}>PDF</Button>
            </div>
            {!readOnly && (
              <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
                <label className={lbl}>Schedule<select className={inputCls} value={sch.f} onChange={(e) => setSch({ ...sch, f: e.target.value })}>{FREQ.map((x) => <option key={x}>{x}</option>)}</select></label>
                <label className={`${lbl} min-w-[180px] flex-1`}>Email<input className={inputCls} placeholder="ops@delivez.com" value={sch.to} onChange={(e) => setSch({ ...sch, to: e.target.value })} /></label>
                <Button small onClick={() => say(toast, rbSch(sch.f, sch.to))}>Schedule delivery</Button>
              </div>
            )}
          </Card>
          <Card title="Saved reports">
            {SR.length ? (
              <Table cols={['Report', 'Shared with', 'Schedule', '']}>
                {SR.map((x) => <tr key={x.id}><Td><b>{x.name}</b><br /><small className="text-muted">{x.dim} · {x.mea.join(', ')}</small></Td><Td className="text-[13px]">{x.roles.map(roleName).join(', ')}</Td><Td className="text-[13px]">{x.sch ? `${x.sch.f} → ${x.sch.to}` : '—'}</Td><Td><Button small onClick={() => rbOpen(x)}>{RB.id === x.id ? 'Open now' : 'Open'}</Button></Td></tr>)}
              </Table>
            ) : <Empty>No saved reports visible to your role</Empty>}
          </Card>
        </div>
      </Grid>
    </>
  )
}
