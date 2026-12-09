import { useState } from 'react'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { inspItems, inspOf, inspSave } from './services/fleet.js'
import { ClassTabs, say, sel, useFleet } from './components/parts.jsx'

/* ---------- Daily inspection ---------- */
export default function DailyInspection({ readOnly }) {
  const { V } = useFleet()
  const toast = useToast()
  const [form, setForm] = useState(null) // { f, k, ok: [] }
  const pre = V.filter((f) => inspOf(f, 'pre'))
  const def = V.filter((f) => ['pre', 'post'].some((k) => inspOf(f, k)?.ok.includes(0)))
  const cell = (x) => (x ? (x.ok.includes(0) ? <span className="font-semibold text-accent">Defect · {fT(x.t).slice(-5)}</span> : <span className="text-ok">Passed · {fT(x.t).slice(-5)}</span>) : '—')
  return (
    <>
      <PageHead title="Daily inspection" sub="Pre-trip and post-trip condition checks. A failed item grounds the vehicle until it is fixed." />
      <ClassTabs />
      <Kpis items={[{ v: pre.length, l: 'Pre-trip done' }, { v: V.length - pre.length, l: 'Pre-trip pending' }, { v: V.filter((f) => inspOf(f, 'post')).length, l: 'Post-trip done' }, { v: def.length, l: 'Defects found', tone: 'r' }]} />
      {form && (
        <Card title={`${form.k === 'pre' ? 'Pre' : 'Post'}-trip · ${form.f.id}`}>
          <div className="grid gap-2 sm:grid-cols-2">
            {inspItems(form.f).map((it, n) => (
              <label key={it} className="flex items-center justify-between gap-2 rounded-lg border border-line p-2 text-[14px]">{it}
                <select className={sel} value={form.ok[n]} onChange={(e) => setForm({ ...form, ok: form.ok.map((x, j) => (j === n ? +e.target.value : x)) })}><option value={1}>OK</option><option value={0}>Defect</option></select>
              </label>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <Button variant="yellow" onClick={() => { say(toast, inspSave(form.f, form.k, form.ok)); setForm(null) }}>Submit inspection</Button>
            <Button onClick={() => setForm(null)}>Cancel</Button>
          </div>
        </Card>
      )}
      <Card title="Today">
        <Table cols={['Vehicle', 'Driver', 'Pre-trip', 'Post-trip', 'Status', '']}>
          {V.map((f) => {
            const p = inspOf(f, 'pre')
            const q = inspOf(f, 'post')
            return (
              <tr key={f.id}>
                <Td className="font-mono text-[13.5px]">{f.id}<br /><small className="font-sans text-muted">{f.t}</small></Td><Td>{f.who || '—'}</Td><Td className="text-[13.5px]">{cell(p)}</Td><Td className="text-[13.5px]">{cell(q)}</Td>
                <Td><Badge tone={f.st === 'Active' ? 'g' : 'r'}>{f.st === 'Active' ? 'Fit' : 'Grounded'}</Badge></Td>
                <Td>{!readOnly && f.st === 'Active' && <Button small onClick={() => setForm({ f, k: p ? 'post' : 'pre', ok: inspItems(f).map(() => 1) })}>{p ? 'Post-trip' : 'Pre-trip'}</Button>}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}
