import { useState } from 'react'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { KMPL, clsOf, fuelLog, fuelNew, fv, isEV } from './services/fleet.js'
import { say, useFleet } from './components/parts.jsx'

/* ---------- Fuel management ---------- */
export default function FuelManagement({ readOnly }) {
  const { V } = useFleet(false)
  const toast = useToast()
  const ids = new Set(V.map((f) => f.id))
  const L = fuelLog().filter((x) => ids.has(x.veh))
  const by = {}
  L.forEach((x) => (by[x.veh] ??= []).push(x))
  const rows = Object.entries(by).map(([id, T]) => {
    const f = fv(id)
    const km = T.reduce((a, x) => a + x.km, 0)
    const l = T.reduce((a, x) => a + x.l, 0)
    const kmpl = km / l
    const bench = KMPL[f.t] || 10
    return { f, n: T.length, km, l, kmpl, bench, bad: kmpl < bench * 0.8 }
  })
  const fuelV = V.filter((f) => !isEV(f) && clsOf(f) !== '2W')
  const [form, setForm] = useState({ v: '', km: 400, l: '' })
  return (
    <>
      <PageHead title="Fuel management" sub="Fuel and CNG transactions from fuel cards, consumption per vehicle against benchmark, and anomalies." />
      <Kpis items={[{ v: inr(L.reduce((a, x) => a + x.amt, 0)), l: 'Fuel spend' }, { v: Math.round(L.reduce((a, x) => a + x.l, 0)).toLocaleString('en-IN'), l: 'Litres' }, { v: rows.filter((r) => r.bad).length, l: 'Anomalies', tone: 'r' }]} />
      {!readOnly && (
        <Card title="Add fuel entry">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[13px] text-muted">Vehicle<select className={inputCls} value={form.v} onChange={(e) => setForm({ ...form, v: e.target.value })}><option value="">Select</option>{fuelV.slice(0, 80).map((f) => <option key={f.id} value={f.id}>{f.id} · {f.t}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Km since last fill<input type="number" min="1" className={`${inputCls} w-32`} value={form.km} onChange={(e) => setForm({ ...form, km: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Litres<input type="number" min="1" step="0.1" className={`${inputCls} w-28`} value={form.l} onChange={(e) => setForm({ ...form, l: e.target.value })} /></label>
            <Button variant="primary" onClick={() => say(toast, fuelNew(fv(form.v), form.km, form.l))}>Add fuel entry</Button>
          </div>
        </Card>
      )}
      <Card title="Consumption">
        <Table cols={['Vehicle', 'Fills#', 'Km#', 'Litres#', 'Km per litre', 'Benchmark', 'Status']}>
          {rows.map((r) => <tr key={r.f.id} className={r.bad ? '[&>td]:bg-[#fdeff0]' : ''}><Td className="font-mono text-[13.5px]">{r.f.id}<br /><small className="font-sans text-muted">{r.f.t}</small></Td><Td num>{r.n}</Td><Td num>{r.km.toLocaleString('en-IN')}</Td><Td num>{r.l.toFixed(0)}</Td><Td>{r.kmpl.toFixed(1)}</Td><Td>{r.bench}</Td><Td><Badge tone={r.bad ? 'r' : 'g'}>{r.bad ? 'Below benchmark · check' : 'Normal'}</Badge></Td></tr>)}
        </Table>
      </Card>
      <Card title="Transactions">
        <Table cols={['Ref', 'Date', 'Vehicle', 'Pump', 'Card', 'Km since last#', 'Litres#', 'Amount#', 'Km/l']}>
          {L.slice(0, 30).map((x) => <tr key={x.id}><Td className="font-mono">{x.id}</Td><Td>{fT(x.t)}</Td><Td className="font-mono text-[13px]">{x.veh}</Td><Td>{x.pump}</Td><Td className="font-mono">{x.card}</Td><Td num>{x.km}</Td><Td num>{x.l}</Td><Td num>{inr(x.amt)}</Td><Td>{(x.km / x.l).toFixed(1)}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
