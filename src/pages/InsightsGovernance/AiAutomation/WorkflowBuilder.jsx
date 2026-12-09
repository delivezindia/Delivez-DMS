import { useState } from 'react'
import { useAuth } from '@/context/AuthContext.jsx'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Chip, Empty, Grid, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { WFA, WFBIZ, WFESC, WFF, WFL, WFS, WFTR, WF_UI, wfAdd, wfDisc, wfEdit, wfFits, wfG, wfNew, wfPub, wfRm, wfRoll, wfSet, wfSub, wfTest, wfToggle, wfW } from './services/ai.js'
import { bump } from '@/data/store.js'
import { say } from './components/shared.jsx'

const lbl = 'flex flex-col gap-1 text-[13px] text-muted'

/* ---------- Workflow builder ---------- */
function Canvas({ w, hl }) {
  const n = Math.max(w.yes.length, w.no.length, 1)
  const H = Math.max(440, 270 + n * 70)
  const cf = WFF.find((c) => c[0] === w.cond.f)
  const opT = { '>': 'over', '<': 'under', '=': 'is' }[w.cond.op]
  const val = w.cond.f === 'biz' ? WFBIZ.find((b) => b[0] === w.cond.v)?.[1] ?? w.cond.v : w.cond.v
  const q = w.cond.op === 'yes' ? cf[1] : `${cf[1].replace(/ \(₹\)| \(kg\)|\?/g, '')} ${opT} ${val}?`
  const lines = q.match(/.{1,26}(\s|$)/g)?.slice(0, 3) ?? [q]
  const box = (x, y, t, fill, op = 1) => <g key={`${x}${y}${t}`} opacity={op}><rect x={x - 130} y={y} width="260" height="52" rx="8" fill={fill} stroke="#1b1b18" strokeWidth="1.2" /><text x={x} y={y + 31} textAnchor="middle" fontSize="13">{t.length > 34 ? `${t.slice(0, 33)}…` : t}</text></g>
  const dl = w.delay ? ` · after ${w.delay >= 60 ? `${+(w.delay / 60).toFixed(1)} h` : `${w.delay} min`}` : ''
  return (
    <svg viewBox={`0 0 760 ${H}`} className="w-full" role="img" aria-label={`Workflow ${w.name}`}>
      <rect x="230" y="10" width="300" height="60" rx="10" fill="#FFCC00" stroke="#1b1b18" /><text x="380" y="34" textAnchor="middle" fontSize="11" fontWeight="700">TRIGGER</text><text x="380" y="54" textAnchor="middle" fontSize="14">{w.tr}</text>
      <line x1="380" y1="70" x2="380" y2="100" stroke="#1b1b18" />
      <polygon points="380,100 550,165 380,230 210,165" fill="#fff" stroke="#1b1b18" strokeWidth="1.4" />
      {lines.map((l, i) => <text key={i} x="380" y={165 - (lines.length - 1) * 8 + i * 16} textAnchor="middle" fontSize="12.5">{l.trim()}</text>)}
      <path d="M210 165 H160 V270" fill="none" stroke="#1b1b18" opacity={hl === 'Yes' ? 0.35 : 1} /><text x="172" y="158" fontSize="12" fontWeight="700">No</text>
      <path d="M550 165 H600 V270" fill="none" stroke="#1b1b18" opacity={hl === 'No' ? 0.35 : 1} /><text x="565" y="158" fontSize="12" fontWeight="700">Yes</text>
      {w.no.map((a, i) => box(160, 270 + i * 70, a, '#f1f1ee', hl === 'Yes' ? 0.35 : 1))}
      {w.yes.map((a, i) => box(600, 270 + i * 70, i === 0 ? a + dl : a, '#fdf6dc', hl === 'No' ? 0.35 : 1))}
    </svg>
  )
}

export default function WorkflowBuilder({ readOnly }) {
  const { orders } = useNetwork()
  const { user } = useAuth()
  const toast = useToast()
  const f = wfG()
  const [addA, setAddA] = useState({ yes: WFA[0], no: WFA[0] })
  const [tid, setTid] = useState('')
  if (!f) return <Empty>No workflows</Empty>
  const w = wfW(f)
  const d = f.draft
  const by = user?.name ?? 'Unknown'
  const active = f.vers.find((v) => v.st === 'Active')
  const T = WF_UI.test?.wf === f.id ? WF_UI.test : null
  const testOs = orders.filter((o) => o.st !== 'DEL').slice(-25)
  const cf = WFF.find((c) => c[0] === w.cond.f)
  return (
    <>
      <PageHead title="Workflow builder" sub="Automations built from a trigger, one condition and actions on each branch. Changes are drafted, tested, then published by a second person." actions={<>
        <select className={`${inputCls} min-w-[220px]`} value={f.id} onChange={(e) => { WF_UI.wf = e.target.value; WF_UI.test = null; bump() }} aria-label="Workflow">{WFS.map((x) => <option key={x.id} value={x.id}>{x.id} · {x.name}</option>)}</select>
        {!readOnly && <Button small onClick={() => wfNew(by)}>New workflow</Button>}
      </>} />
      <Grid cols="g21">
        <Card title={`${w.name}${d ? ' · editing draft' : ''}`}>
          <Canvas w={w} hl={T?.path} />
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[13.5px] text-muted">
            {active ? <>Version {active.v} active · {f.on ? <Badge tone="g">Running</Badge> : <Badge>Paused</Badge>}</> : 'Not published yet'}
            {active && !readOnly && <Button small onClick={() => toast(wfToggle())}>{f.on ? 'Pause' : 'Resume'}</Button>}
          </div>
        </Card>
        <div className="flex flex-col gap-4">
          <Card title="Editor">
            {!d && <p className="mb-2 text-[14px]">Viewing the active version. {!readOnly && <Button small onClick={wfEdit}>Edit as draft</Button>}</p>}
            <fieldset disabled={!d || readOnly} className="flex flex-col gap-2.5">
              <label className={lbl}>Name<input className={inputCls} value={w.name} onChange={(e) => wfSet('name', e.target.value)} /></label>
              <label className={lbl}>Trigger<select className={inputCls} value={w.tr} onChange={(e) => wfSet('tr', e.target.value)}>{WFTR.map((x) => <option key={x}>{x}</option>)}</select></label>
              <label className={lbl}>Condition<select className={inputCls} value={w.cond.f} onChange={(e) => wfSet('cf', e.target.value)}>{WFF.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
              {cf[2] !== 'yes' && (
                <div className="flex gap-2">
                  {w.cond.f !== 'biz' && <label className={lbl}>Operator<select className={inputCls} value={w.cond.op} onChange={(e) => wfSet('op', e.target.value)}><option value=">">greater than</option><option value="<">less than</option><option value="=">equals</option></select></label>}
                  <label className={`${lbl} flex-1`}>Value{w.cond.f === 'biz' ? <select className={inputCls} value={w.cond.v} onChange={(e) => wfSet('cv', e.target.value)}>{WFBIZ.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select> : <input type="number" className={inputCls} value={w.cond.v} onChange={(e) => wfSet('cv', e.target.value)} />}</label>
                </div>
              )}
              <div className="flex gap-2">
                <label className={lbl}>Delay before Yes actions (min)<input type="number" min="0" className={inputCls} value={w.delay} onChange={(e) => wfSet('delay', e.target.value)} /></label>
                <label className={lbl}>Timeout (min)<input type="number" min="5" className={inputCls} value={w.to.min} onChange={(e) => wfSet('tmin', e.target.value)} /></label>
              </div>
              <label className={lbl}>On timeout<select className={inputCls} value={w.to.esc} onChange={(e) => wfSet('tesc', e.target.value)}>{WFESC.map((x) => <option key={x}>{x}</option>)}</select></label>
              <label className={lbl}>Approval step<select className={inputCls} value={w.ap.on ? w.ap.role : '0'} onChange={(e) => wfSet('ap', e.target.value)}><option value="0">None</option><option value="Supervisor">Supervisor approves actions</option><option value="City operations">City operations approves actions</option></select></label>
              {['yes', 'no'].map((br) => (
                <div key={br}>
                  <b className="text-[14px]">{br === 'yes' ? 'Yes' : 'No'} branch</b>
                  <ul className="my-1 flex flex-col gap-1 text-[14px]">{w[br].map((a, i) => <li key={i} className="flex items-center justify-between gap-2">{i + 1}. {a}{d && <button type="button" className="text-[13px] font-semibold text-accent" onClick={() => wfRm(br, i)}>Remove</button>}</li>)}</ul>
                  {d && <div className="flex gap-2"><select className={`${inputCls} flex-1`} value={addA[br]} onChange={(e) => setAddA({ ...addA, [br]: e.target.value })} aria-label={`Action for ${br} branch`}>{WFA.map((x) => <option key={x}>{x}</option>)}</select><Button small onClick={() => wfAdd(br, addA[br])}>Add action</Button></div>}
                </div>
              ))}
            </fieldset>
            {d && !readOnly && <div className="mt-3 flex flex-wrap gap-2"><Button small variant="primary" onClick={() => say(toast, wfSub(by))}>Submit for publish approval</Button><Button small variant="red" onClick={wfDisc}>Discard draft</Button></div>}
          </Card>
          <Card title="Test mode">
            <div className="flex gap-2">
              <select className={`${inputCls} flex-1`} value={tid} onChange={(e) => setTid(e.target.value)} aria-label="Test shipment"><option value="">Pick a shipment</option>{testOs.map((o) => <option key={o.id} value={o.id}>{o.awb || o.id} · {o.st}{wfFits(w, o) ? ' · fits trigger' : ''}</option>)}</select>
              <Button small disabled={readOnly} onClick={() => say(toast, wfTest(tid))}>Run test</Button>
            </div>
            <p className="mt-2 text-[13.5px] text-muted">Test mode never sends messages or changes shipments.</p>
            {T && <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5 text-[14px]">{T.log.map((l, i) => <li key={i}>{l}</li>)}</ol>}
          </Card>
        </div>
      </Grid>
      <Card title="Version history">
        {f.vers.length ? (
          <Table cols={['Version', 'Status', 'By', 'Approved by', '']}>
            {f.vers.slice().reverse().map((v) => <tr key={v.v}><Td>v{v.v}</Td><Td><Badge tone={v.st === 'Active' ? 'g' : v.st === 'Pending approval' ? 'y' : 'n'}>{v.st}</Badge></Td><Td>{v.by} · {fT(v.t)}</Td><Td>{v.ap ?? '—'}</Td><Td>{!readOnly && (v.st === 'Pending approval' ? <Button small variant="primary" onClick={() => say(toast, wfPub(v, by))}>Approve and publish</Button> : v.st === 'Retired' ? <Button small onClick={() => say(toast, wfRoll(v, by))}>Roll back</Button> : null)}</Td></tr>)}
          </Table>
        ) : <Empty>Not submitted yet</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Publishing needs someone other than the author; the previous version is kept and can be restored.</p>
      </Card>
      <Card title="Execution logs">
        {WFL.some((l) => l.wf === f.id) ? (
          <Table cols={['Time', 'Reference', 'Mode', 'Branch', 'Actions', 'Result']}>
            {WFL.filter((l) => l.wf === f.id).slice().reverse().slice(0, 15).map((l, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(l.t)}</Td><Td className="font-mono">{l.ref}</Td><Td><Badge tone={l.mode === 'Test' ? 'b' : 'g'}>{l.mode}</Badge></Td><Td>{l.path}</Td><Td className="text-[13.5px]">{l.steps.join(' → ') || '—'}</Td><Td>{l.res}</Td></tr>)}
          </Table>
        ) : <Empty>No runs yet</Empty>}
      </Card>
      <Card title="Trigger library">
        <div className="flex flex-wrap gap-1.5">{WFTR.map((x) => <Chip key={x}>{x}</Chip>)}</div>
        <p className="mt-2 text-[13.5px] text-muted">Action library: {WFA.join(', ')}.</p>
      </Card>
    </>
  )
}
