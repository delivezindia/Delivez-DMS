import { bump } from '@/data/store.js'
import { Button, Card, LinkBtn, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import CommitInput from './components/CommitInput.jsx'
import { SJ, SVADD, SVK, SVX, now, svCfg, svSteps } from './services/specialized.js'

// Artifact sv-cfg: per service on/off, SLA hours, mandatory capability steps and custom steps.
export default function WorkflowConfig({ readOnly }) {
  const toast = useToast()
  const add = (k) => {
    const v = (SVADD[k] || '').trim()
    if (!v) return toast('Type a step name', true)
    svCfg(k).extra.push(v)
    SVADD[k] = ''
    bump()
  }
  const remove = (k, i) => {
    svCfg(k).extra.splice(i, 1)
    // Not in the artifact (its job view breaks when the step a job is on is removed): open jobs keep their place in the
    // remaining steps, and a job whose remaining steps are all completed is closed instead of repeating the last one.
    const r = SVX[k].steps.length + i
    const n = svSteps(k).length
    SJ.filter((j) => j.svc === k).forEach((j) => {
      if (j.st !== 'Active') return (j.step = Math.min(j.step, n - 1))
      if (j.step > r) j.step--
      if (j.step < n) return
      if (j.svc === 'spare' && j.d.down && !j.d.down.end) j.d.down.end = now()
      j.st = 'Done'
      j.step = n - 1
      j.log.push([now(), 'Job closed'])
    })
    bump()
  }

  return (
    <>
      <PageHead title="Workflow configuration" sub="Turn services on or off, set the SLA, make capability steps mandatory or optional, and add your own steps." />
      {SVK.map((k) => {
        const c = SVX[k]
        const cfg = svCfg(k)
        const base = c.steps.length
        return (
          <Card key={k} title={c.n}>
            <div className="mb-2.5 flex flex-wrap items-end gap-4">
              <label className="flex items-center gap-2 text-[14.5px]"><input type="checkbox" className="size-4" disabled={readOnly} checked={!!cfg.on} onChange={(e) => { cfg.on = e.target.checked ? 1 : 0; bump() }} /> Service enabled</label>
              <label className="flex max-w-[140px] flex-col gap-1 text-[13px] text-muted"><span>SLA hours</span><CommitInput v={cfg.sla} type="number" min="1" className={inputCls} disabled={readOnly} onCommit={(x, el) => { cfg.sla = Math.max(1, +x || 1); el.value = cfg.sla; bump() }} /></label>
            </div>
            <Table cols={['#', 'Step', 'Capability', 'Mandatory', '']}>
              {svSteps(k).map(([l, ci], i) => (
                <tr key={i}>
                  <Td num>{i + 1}</Td><Td>{l}</Td><Td>{ci ? c.caps[ci].l : <small className="text-muted">Confirm only</small>}</Td>
                  <Td>{ci ? <input type="checkbox" className="size-4" disabled={readOnly} checked={!cfg.opt[i]} aria-label="Mandatory" onChange={(e) => { if (e.target.checked) delete cfg.opt[i]; else cfg.opt[i] = 1; bump() }} /> : '—'}</Td>
                  <Td>{i >= base && !readOnly && <LinkBtn onClick={() => remove(k, i - base)}>Remove</LinkBtn>}</Td>
                </tr>
              ))}
            </Table>
            {!readOnly && (
              <div className="mt-2 flex flex-wrap gap-2">
                <input className={`${inputCls} max-w-[280px]`} placeholder="New step name" defaultValue={SVADD[k] || ''} key={cfg.extra.length} onChange={(e) => (SVADD[k] = e.target.value)} />
                <Button small onClick={() => add(k)}>Add step</Button>
              </div>
            )}
          </Card>
        )
      })}
    </>
  )
}
