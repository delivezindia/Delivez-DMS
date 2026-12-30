import { useState } from 'react'
import { Badge, Button, Card, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { PURPOSES, VRES, reserve, unreserve } from './services/fleet.js'
import { say, useFleet } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveVehicleReservation } from './components/LiveFleet.jsx'

const inputDT = (t) => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 16)

/* ---------- Vehicle reservation ---------- */
function SampleVehicleReservation({ readOnly }) {
  const { V } = useFleet()
  const toast = useToast()
  const t0 = new Date()
  t0.setDate(t0.getDate() + 1)
  t0.setMinutes(0, 0, 0)
  const [f, setF] = useState({ v: '', a: inputDT(t0.getTime()), h: 8, p: PURPOSES[0] })
  const R = VRES.slice().sort((a, b) => a.a - b.a)
  const vSel = V.some((x) => x.id === f.v) ? f.v : V[0]?.id ?? ''
  const st = (r) => (r.b < Date.now() ? ['Finished', 'n'] : r.a <= Date.now() ? ['In use', 'g'] : ['Reserved', 'y'])
  return (
    <>
      <PageHead title="Vehicle reservation" sub="Hold vehicles ahead of time for trips, specialised service jobs or events. Overlapping bookings are refused." />
      {!readOnly && (
        <Card title="Reserve a vehicle">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[13px] text-muted">Vehicle<select className={inputCls} value={vSel} onChange={(e) => setF({ ...f, v: e.target.value })}>{V.slice(0, 100).map((x) => <option key={x.id} value={x.id}>{x.id} · {x.t}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">From<input type="datetime-local" className={inputCls} value={f.a} onChange={(e) => setF({ ...f, a: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Hours<input type="number" min="1" max="72" step="1" className={`${inputCls} w-24`} value={f.h} onChange={(e) => setF({ ...f, h: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Purpose<select className={inputCls} value={f.p} onChange={(e) => setF({ ...f, p: e.target.value })}>{PURPOSES.map((x) => <option key={x}>{x}</option>)}</select></label>
            <Button variant="primary" onClick={() => say(toast, reserve(vSel, new Date(f.a).getTime(), f.h, f.p))}>Reserve</Button>
          </div>
        </Card>
      )}
      <Card title={`Reservations · ${R.length}`}>
          <Table empty cols={['Ref', 'Vehicle', 'From', 'To', 'Purpose', 'Status', '']}>
            {R.map((r) => { const [l, t] = st(r); return <tr key={r.id}><Td className="font-mono">{r.id}</Td><Td className="font-mono text-[13px]">{r.v}</Td><Td>{fT(r.a)}</Td><Td>{fT(r.b)}</Td><Td>{r.p}</Td><Td><Badge tone={t}>{l}</Badge></Td><Td>{!readOnly && r.a > Date.now() && <button className="font-semibold text-info hover:underline" onClick={() => unreserve(r.id)}>Cancel</button>}</Td></tr> })}
          </Table>
      </Card>
    </>
  )
}

// api mode: the live screen (components/LiveFleet.jsx); otherwise the reference sample
export default function VehicleReservation(props) {
  return USE_API ? <LiveVehicleReservation {...props} /> : <SampleVehicleReservation {...props} />
}
