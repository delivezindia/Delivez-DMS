import { bump } from '@/data/store.js'
import { Button, Card, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { SJ, SVADD, SVK, SVX, svCfg, svSteps } from './services/specialized.js'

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
    const cfg = svCfg(k)
    cfg.extra.splice(i, 1)
    const n = svSteps(k).length
    SJ.filter((j) => j.svc === k && j.st === 'Active' && j.step >= n).forEach((j) => (j.step = n - 1)) // keep jobs on a valid step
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
            <div className="mb-3 flex flex-wrap items-end gap-4">
              <label className="flex items-center gap-2 text-[14.5px]"><input type="checkbox" className="size-4" disabled={readOnly} checked={!!cfg.on} onChange={(e) => { cfg.on = e.target.checked ? 1 : 0; bump() }} />Service enabled</label>
              <label className="flex flex-col gap-1 text-[13px] text-muted">SLA hours<input type="number" min="1" className={`${inputCls} w-[110px]`} disabled={readOnly} value={cfg.sla} onChange={(e) => { cfg.sla = Math.max(1, +e.target.value || 1); bump() }} /></label>
            </div>
            <Table cols={['#', 'Step', 'Capability', 'Mandatory', '']}>
              {svSteps(k).map(([l, ci], i) => (
                <tr key={i}>
                  <Td>{i + 1}</Td><Td>{l}</Td><Td>{ci ? c.caps[ci].l : <span className="text-muted">Confirm only</span>}</Td>
                  <Td>{ci ? <input type="checkbox" className="size-4" disabled={readOnly} checked={!cfg.opt[i]} aria-label={`${l} mandatory`} onChange={(e) => { if (e.target.checked) delete cfg.opt[i]; else cfg.opt[i] = 1; bump() }} /> : '—'}</Td>
                  <Td>{i >= base && !readOnly && <Button small onClick={() => remove(k, i - base)}>Remove</Button>}</Td>
                </tr>
              ))}
            </Table>
            {!readOnly && (
              <div className="mt-3 flex flex-wrap gap-2">
                <input className={`${inputCls} max-w-xs`} placeholder="New step name" defaultValue={SVADD[k] || ''} key={cfg.extra.length} onChange={(e) => (SVADD[k] = e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add(k)} />
                <Button onClick={() => add(k)}>Add step</Button>
              </div>
            )}
            <p className="mt-2 text-[13px] text-muted">SLA changes apply to new jobs.</p>
          </Card>
        )
      })}
    </>
  )
}
