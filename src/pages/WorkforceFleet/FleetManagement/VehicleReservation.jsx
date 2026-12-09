import { useState } from 'react'
import { Badge, Button, Card, Empty, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { PURPOSES, VRES, reserve, unreserve } from './services/fleet.js'
import { say, useFleet } from './components/parts.jsx'

const inputDT = (t) => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 16)

/* ---------- Vehicle reservation ---------- */
export default function VehicleReservation({ readOnly }) {
  const { V } = useFleet(false)
  const toast = useToast()
  const t0 = new Date()
  t0.setDate(t0.getDate() + 1)
  t0.setMinutes(0, 0, 0)
  const [f, setF] = useState({ v: '', a: inputDT(t0.getTime()), h: 8, p: PURPOSES[0] })
  const ids = new Set(V.map((x) => x.id))
  const R = VRES.filter((r) => ids.has(r.v)).slice().sort((a, b) => a.a - b.a)
  const st = (r) => (r.b < Date.now() ? ['Finished', 'n'] : r.a <= Date.now() ? ['In use', 'g'] : ['Reserved', 'y'])
  return (
    <>
      <PageHead title="Vehicle reservation" sub="Hold vehicles ahead of time for trips, specialised service jobs or events. Overlapping bookings are refused." />
      {!readOnly && (
        <Card title="Reserve a vehicle">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[13px] text-muted">Vehicle<select className={inputCls} value={f.v} onChange={(e) => setF({ ...f, v: e.target.value })}><option value="">Select</option>{V.filter((x) => x.st === 'Active').slice(0, 100).map((x) => <option key={x.id} value={x.id}>{x.id} · {x.t}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">From<input type="datetime-local" className={inputCls} value={f.a} onChange={(e) => setF({ ...f, a: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Hours<input type="number" min="1" className={`${inputCls} w-24`} value={f.h} onChange={(e) => setF({ ...f, h: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Purpose<select className={inputCls} value={f.p} onChange={(e) => setF({ ...f, p: e.target.value })}>{PURPOSES.map((x) => <option key={x}>{x}</option>)}</select></label>
            <Button variant="primary" onClick={() => say(toast, reserve(f.v, new Date(f.a).getTime(), f.h, f.p))}>Reserve</Button>
          </div>
        </Card>
      )}
      <Card title={`Reservations · ${R.length}`}>
        {R.length ? (
          <Table cols={['Ref', 'Vehicle', 'From', 'To', 'Purpose', 'Status', '']}>
            {R.map((r) => { const [l, t] = st(r); return <tr key={r.id}><Td className="font-mono">{r.id}</Td><Td className="font-mono text-[13px]">{r.v}</Td><Td>{fT(r.a)}</Td><Td>{fT(r.b)}</Td><Td>{r.p}</Td><Td><Badge tone={t}>{l}</Badge></Td><Td>{!readOnly && r.a > Date.now() && <Button small onClick={() => unreserve(r.id)}>Cancel</Button>}</Td></tr> })}
          </Table>
        ) : <Empty>No reservations</Empty>}
      </Card>
    </>
  )
}
