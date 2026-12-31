import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { STATIONS } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, Field, Grid, LinkBtn, Meter, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD, fmtN, plural } from '@/utils/format.js'
import { VCLS, clsOf } from '@/pages/WorkforceFleet/FleetManagement/services/fleet.js'
import { day0, ymd } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { NETPLAN, capDay, capDetail, reserveCap, ridersAt, shiftRiders, slotsOf } from './services/networkPlan.js'
import { Sub } from '@/pages/OrderToDelivery/Planning/components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveCapacity } from './components/LiveNetwork.jsx'

const SUB = 'Capacity at each hub by every constraint (weight, volume, sorting, staging, slots, crew hours, vehicles) against demand, with reservations and shifts.'
const barTone = (u) => (u > 100 ? '#D40511' : u > 85 ? '#e09a00' : '#2aa26b')

function SampleCapacityPlanning({ readOnly }) {
  const { stations } = useNetwork()
  const toast = useToast()
  const [f, setF] = useState({ hub: stations[0], dt: 0, sl: '', vt: '', crew: 100 })
  const [sim, setSim] = useState(null)
  const [res, setRes] = useState({ for: 'Kaveri Retail sale event', n: '40', from: '', riders: '1' })

  // A fulfilment centre (or any scope without a delivery station) has no station capacity to plan.
  if (!stations.length)
    return (
      <>
        <PageHead title="Capacity planning" sub={SUB} />
        <Card><Empty>No delivery station in this scope</Empty></Card>
      </>
    )

  const k = stations.includes(f.hub) ? f.hub : stations[0]
  const d = day0(f.dt)
  const cls = VCLS.find((v) => v[1] === f.vt)?.[0]
  const det = capDetail(k, d, { sl: f.sl, crew: f.crew, vtOk: cls ? (x) => clsOf(x) === cls : null })
  const rows = det.rows.map((r) => [...r, Math.round((det.dem / Math.max(1, r[1])) * 100)])
  const bn = rows.reduce((a, r) => (r[3] > a[3] ? r : a), rows[0])
  const s = sim ?? { cap: Math.min(...rows.map((r) => r[1])), dem: det.dem }
  const u = s.cap ? (s.dem / s.cap) * 100 : 0
  const max = Math.max(2000, s.cap * 2)
  // Hub, date and crew availability reset the simulator to actual; slot and vehicle type do not.
  const setFilter = (key, v) => {
    setF((q) => ({ ...q, [key]: v }))
    if (['hub', 'dt', 'crew'].includes(key)) setSim(null)
  }
  const others = stations.filter((x) => x !== k)
  const from = others.includes(res.from) ? res.from : others[0]
  const R = NETPLAN.capRes.filter((x) => x.k === k)

  const reserve = () => {
    reserveCap(k, d, +res.n || 0, res.for)
    toast('Capacity reserved')
  }
  const shift = () => {
    if (!from) return
    const max = ridersAt(from)
    const n = String(res.riders).trim() === '' ? 1 : Number(res.riders)
    if (!max) return toast(`No riders at ${STATIONS[from].name}`, true)
    if (!Number.isInteger(n) || n < 1 || n > max) return toast(`Enter 1 to ${max} riders`, true)
    shiftRiders(k, from, d, n)
    toast(`${plural(n, 'rider')} shifted from ${STATIONS[from].name}`)
  }

  return (
    <>
      <PageHead title="Capacity planning" sub={SUB} />
      <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-x-3">
        <Field label="Hub"><select className={inputCls} value={k} onChange={(e) => setFilter('hub', e.target.value)}>{stations.map((x) => <option key={x} value={x}>{STATIONS[x].name}</option>)}</select></Field>
        <Field label="Date"><select className={inputCls} value={f.dt} onChange={(e) => setFilter('dt', +e.target.value)}>{[0, 1, 2].map((i) => <option key={i} value={i}>{i ? fD(day0(i)) : 'Today'}</option>)}</select></Field>
        <Field label="Slot"><select className={inputCls} value={f.sl} onChange={(e) => setFilter('sl', e.target.value)}><option value="">All slots</option>{slotsOf(k).map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Vehicle type"><select className={inputCls} value={f.vt} onChange={(e) => setFilter('vt', e.target.value)}><option value="">All</option>{VCLS.map((v) => <option key={v[0]}>{v[1]}</option>)}</select></Field>
        <Field label={`Crew availability ${f.crew}%`}><input type="range" min={40} max={120} step={5} className="mt-3 accent-ink" value={f.crew} onChange={(e) => setFilter('crew', +e.target.value)} /></Field>
      </div>
      <Grid>
        <Card title={`Hub capacity simulator · ${STATIONS[k].name}`}>
          {[['cap', 'Daily handling capacity'], ['dem', 'Expected shipment demand']].map(([key, l]) => (
            <div key={key} className="mb-2 grid grid-cols-[1fr_auto] items-center gap-x-2 text-sm">
              <label className="text-muted">{l}</label>
              <b>{fmtN(s[key])}</b>
              <input type="range" min={0} max={max} className="col-span-2 accent-ink" value={s[key]} onChange={(e) => setSim({ ...s, [key]: +e.target.value })} />
            </div>
          ))}
          <div className="my-2 h-[14px] overflow-hidden rounded-[5px] bg-panel-2"><i className="block h-full" style={{ width: `${Math.min(100, u)}%`, background: barTone(u) }} /></div>
          <div className="mt-2.5 flex gap-6">
            <div><small className="block text-muted">Utilisation</small><b>{u.toFixed(1)}%</b></div>
            <div><small className="block text-muted">Remaining capacity</small><b className={s.cap - s.dem < 0 ? 'text-accent' : ''}>{fmtN(s.cap - s.dem)}</b></div>
          </div>
          <p className="mt-2 text-[13.5px] text-muted">{u > 100 ? 'Demand exceeds capacity: reserve elsewhere, shift capacity or move promises to the next day.' : u > 85 ? 'Tight: little room for surges.' : 'Capacity is sufficient for the simulated demand.'}</p>
          <LinkBtn onClick={() => setSim(null)}>Reset to actual</LinkBtn>
        </Card>
        <Card title="Constraints">
          <Sub>Demand {det.dem} shipments including {R.filter((x) => x.d === ymd(d)).reduce((a, x) => a + x.n, 0)} reserved.</Sub>
          <Table cols={['Constraint', 'Capacity#', 'Load', 'How it is worked out']}>
            {rows.map((r) => (
              <tr key={r[0]} className={r === bn ? '[&>td]:bg-brand-soft' : ''}>
                <Td><b>{r[0]}</b>{r === bn && <> <span className="rounded-md bg-accent px-1.5 text-xs font-bold text-white">Bottleneck</span></>}</Td>
                <Td num>{fmtN(r[1])}</Td>
                <Td className="min-w-[110px]"><Meter value={r[3]} warn={r[3] > 85} /></Td>
                <Td><small>{r[2]}</small></Td>
              </tr>
            ))}
          </Table>
        </Card>
      </Grid>
      <Card title="Reserve or shift capacity">
        <fieldset disabled={readOnly} className="m-0 min-w-0 border-0 p-0">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-3">
            <Field label="Reserve for"><input className={inputCls} value={res.for} onChange={(e) => setRes((q) => ({ ...q, for: e.target.value }))} /></Field>
            <Field label="Shipments"><input type="number" className={inputCls} value={res.n} onChange={(e) => setRes((q) => ({ ...q, n: e.target.value }))} /></Field>
          </div>
          {!readOnly && <div className="mt-2"><Button variant="primary" onClick={reserve}>Reserve capacity</Button></div>}
          <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-3">
            <Field label="Shift riders from"><select className={inputCls} value={from ?? ''} onChange={(e) => setRes((q) => ({ ...q, from: e.target.value }))}>{others.map((x) => <option key={x} value={x}>{STATIONS[x].name}</option>)}</select></Field>
            <Field label="Riders"><input type="number" min={1} max={from ? ridersAt(from) : undefined} step={1} className={inputCls} value={res.riders} onChange={(e) => setRes((q) => ({ ...q, riders: e.target.value }))} /></Field>
          </div>
          {!readOnly && <div className="mt-2"><Button onClick={shift}>Shift capacity to {STATIONS[k].name}</Button></div>}
        </fieldset>
        {R.length > 0 && (
          <Table cols={['Reservation', 'Date', 'Shipments#', '']}>
            {R.map((x) => (
              <tr key={NETPLAN.capRes.indexOf(x)}><Td>{x.for}</Td><Td>{x.d}</Td><Td num>{x.n}</Td><Td>{!readOnly && <LinkBtn onClick={() => { NETPLAN.capRes.splice(NETPLAN.capRes.indexOf(x), 1); bump() }}>Release</LinkBtn>}</Td></tr>
            ))}
          </Table>
        )}
      </Card>
      <Card title="All stations · next three days">
        <Table cols={['Station', ...[0, 1, 2].map((i) => fD(day0(i)))]}>
          {stations.map((x) => (
            <tr key={x}>
              <Td><b>{STATIONS[x].name}</b></Td>
              {[0, 1, 2].map((i) => {
                const c = capDay(x, day0(i))
                return <Td key={i} className="min-w-[140px]"><Meter value={c.u} warn={c.u > 85} /><small className="block text-muted">{c.dem} due · capacity {c.lim}</small></Td>
              })}
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}

// API mode: live data from the DMS backend (Network planning service); otherwise the reference sample.
export default function CapacityPlanning(props) {
  return USE_API ? <LiveCapacity {...props} /> : <SampleCapacityPlanning {...props} />
}
