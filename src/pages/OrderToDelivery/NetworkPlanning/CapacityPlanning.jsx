import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { STATIONS } from '@/config/scope.js'
import { RIDERS } from '@/data/network.js'
import { FLEET } from '@/data/fleet.js'
import { bump } from '@/data/store.js'
import { Button, Card, Chip, Field, Grid, LinkBtn, Meter, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { day0, i2d, ymd } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { NETPLAN, capDay, capDetail, slotsOf } from './services/networkPlan.js'

const VTYPES = [...new Set(FLEET.map((f) => f.t))]
const barTone = (u) => (u > 100 ? '#D40511' : u > 85 ? '#e0a800' : '#0b7a4b')

export default function CapacityPlanning({ readOnly }) {
  const { stations } = useNetwork()
  const toast = useToast()
  const [f, setF] = useState({ hub: stations[0], dt: 0, sl: '', vt: '', crew: 100 })
  const [sim, setSim] = useState(null)
  const [res, setRes] = useState({ for: 'Kaveri Retail sale event', n: 40, from: '', riders: 1 })
  const k = stations.includes(f.hub) ? f.hub : stations[0]
  const d = day0(f.dt)
  const det = capDetail(k, d, f)
  const loads = det.rows.map((r) => (r[1] ? det.dem / r[1] : 9))
  const bi = loads.indexOf(Math.max(...loads))
  const minCap = Math.min(...det.rows.map((r) => r[1]))
  const s = sim ?? { cap: minCap, dem: det.dem }
  const u = s.cap ? (s.dem / s.cap) * 100 : 999
  const setFilter = (key, v, reset = true) => {
    setF({ ...f, [key]: v })
    if (reset) setSim(null)
  }
  const others = stations.filter((x) => x !== k)
  const reservations = NETPLAN.capRes.filter((r) => stations.includes(r.k))

  const reserve = () => {
    NETPLAN.capRes.push({ k, d: ymd(d), n: Math.max(1, +res.n || 0), for: res.for || 'Reservation' })
    bump()
    toast('Capacity reserved')
  }
  const shift = () => {
    const from = res.from || others[0]
    const n = Math.max(1, +res.riders || 1)
    const L = (NETPLAN.reps[`${k}|${ymd(d)}`] ??= [])
    RIDERS[from].slice(0, n).forEach((r) => L.push(`${r} (from ${STATIONS[from].name})`))
    bump()
    toast(`${plural(Math.min(n, RIDERS[from].length), 'rider')} shifted from ${STATIONS[from].name}`)
  }

  return (
    <>
      <PageHead title="Capacity planning" sub="Capacity at each hub by every constraint (weight, volume, sorting, staging, slots, crew hours, vehicles) against demand, with reservations and shifts." />
      <Card>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-x-3">
          <Field label="Hub"><select className={inputCls} value={k} onChange={(e) => setFilter('hub', e.target.value)}>{stations.map((x) => <option key={x} value={x}>{STATIONS[x].name}</option>)}</select></Field>
          <Field label="Date"><select className={inputCls} value={f.dt} onChange={(e) => setFilter('dt', +e.target.value)}>{[0, 1, 2].map((i) => <option key={i} value={i}>{i2d(day0(i))}</option>)}</select></Field>
          <Field label="Slot"><select className={inputCls} value={f.sl} onChange={(e) => setFilter('sl', e.target.value, false)}><option value="">All slots</option>{slotsOf(k).map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Vehicle type"><select className={inputCls} value={f.vt} onChange={(e) => setFilter('vt', e.target.value, false)}><option value="">All</option>{VTYPES.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label={`Crew availability ${f.crew}%`}><input type="range" min={40} max={120} step={5} className="mt-3 accent-ink" value={f.crew} onChange={(e) => setFilter('crew', +e.target.value)} /></Field>
        </div>
      </Card>
      <Grid>
        <Card title={`Hub capacity simulator · ${STATIONS[k].name}`}>
          {[['cap', 'Daily handling capacity'], ['dem', 'Expected shipment demand']].map(([key, l]) => (
            <Field key={key} label={`${l}: ${s[key]}`}>
              <input type="range" min={0} max={Math.max(2000, 2 * minCap)} className="accent-ink" value={s[key]} onChange={(e) => setSim({ ...s, [key]: +e.target.value })} />
            </Field>
          ))}
          <div className="my-2 h-4 overflow-hidden rounded-[5px] bg-panel-2"><i className="block h-full" style={{ width: `${Math.min(100, u)}%`, background: barTone(u) }} /></div>
          <p className="text-sm">Utilisation <b>{u.toFixed(1)}%</b> · Remaining capacity <b className={s.cap - s.dem < 0 ? 'text-accent' : ''}>{s.cap - s.dem}</b></p>
          <p className="mt-1 text-sm">{u > 100 ? 'Demand exceeds capacity: reserve elsewhere, shift capacity or move promises to the next day.' : u > 85 ? 'Tight: little room for surges.' : 'Capacity is sufficient for the simulated demand.'}</p>
          {sim && <LinkBtn onClick={() => setSim(null)}>Reset to actual</LinkBtn>}
        </Card>
        <Card title="Constraints">
          <Table cols={['Constraint', 'Capacity#', 'Load', 'How it is worked out']}>
            {det.rows.map(([l, cap, how], i) => (
              <tr key={l} className={i === bi ? '[&>td]:bg-brand-soft' : ''}>
                <Td><b>{l}</b> {i === bi && <span className="rounded-md bg-accent px-1.5 text-xs font-bold text-white">Bottleneck</span>}</Td>
                <Td num>{cap}</Td>
                <Td className="min-w-[110px]"><Meter value={Math.round((det.dem / Math.max(1, cap)) * 100)} warn={det.dem > cap * 0.85} /></Td>
                <Td><small className="text-muted">{how}</small></Td>
              </tr>
            ))}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">Demand {det.dem} shipments including {det.reserved} reserved.</p>
        </Card>
      </Grid>
      {!readOnly && (
        <Card title="Reserve or shift capacity">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] items-end gap-x-3">
            <Field label="Reserve for"><input className={inputCls} value={res.for} onChange={(e) => setRes({ ...res, for: e.target.value })} /></Field>
            <Field label="Shipments"><input type="number" className={inputCls} value={res.n} onChange={(e) => setRes({ ...res, n: e.target.value })} /></Field>
            <div className="mb-2.5"><Button variant="primary" onClick={reserve}>Reserve capacity</Button></div>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] items-end gap-x-3">
            <Field label="Shift riders from"><select className={inputCls} value={res.from || others[0]} onChange={(e) => setRes({ ...res, from: e.target.value })}>{others.map((x) => <option key={x} value={x}>{STATIONS[x].name}</option>)}</select></Field>
            <Field label="Riders"><input type="number" min={1} className={inputCls} value={res.riders} onChange={(e) => setRes({ ...res, riders: e.target.value })} /></Field>
            <div className="mb-2.5"><Button disabled={!others.length} onClick={shift}>Shift capacity to {STATIONS[k].name}</Button></div>
          </div>
          {reservations.length > 0 && (
            <Table cols={['Reservation', 'Date', 'Shipments#', '']}>
              {reservations.map((r, i) => (
                <tr key={i}><Td>{r.for} · {STATIONS[r.k].name}</Td><Td>{r.d}</Td><Td num>{r.n}</Td><Td><LinkBtn onClick={() => { NETPLAN.capRes.splice(NETPLAN.capRes.indexOf(r), 1); bump() }}>Release</LinkBtn></Td></tr>
              ))}
            </Table>
          )}
          {(NETPLAN.reps[`${k}|${ymd(d)}`] ?? []).length > 0 && <p className="mt-2 text-sm"><Chip>Relievers</Chip> {NETPLAN.reps[`${k}|${ymd(d)}`].join(', ')}</p>}
        </Card>
      )}
      <Card title="All stations · next three days">
        <Table cols={['Station', ...[0, 1, 2].map((i) => i2d(day0(i)))]}>
          {stations.map((x) => (
            <tr key={x}>
              <Td><b>{STATIONS[x].name}</b></Td>
              {[0, 1, 2].map((i) => {
                const c = capDay(x, day0(i))
                return <Td key={i} className="min-w-[150px]"><Meter value={c.u} warn={c.u > 85} /><small className="text-muted">{c.dem} due · capacity {c.lim}</small></Td>
              })}
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
