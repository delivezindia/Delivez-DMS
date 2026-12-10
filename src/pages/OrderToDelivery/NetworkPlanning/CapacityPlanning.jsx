import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { NETWORK, RIDERS } from '@/data/network.js'
import { FLEET } from '@/data/fleet.js'
import { bump } from '@/data/store.js'
import { Button, Card, Chip, Empty, Field, Grid, LinkBtn, Meter, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { day0, fromYmd, i2d, relieversOf, shiftedOut } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { CAPS, NETPLAN, capDay, capDetail, reserveCap, shiftRiders, slotsOf } from './services/networkPlan.js'

const VTYPES = [...new Set(FLEET.map((f) => f.t))]
const barTone = (u) => (u > 100 ? '#D40511' : u > 85 ? '#e0a800' : '#0b7a4b')
const FC_OPEN = ['NEW', 'RTD', 'MAN']

export default function CapacityPlanning({ readOnly }) {
  const { stations, scope, cityOK } = useNetwork()
  const toast = useToast()
  const [f, setF] = useState({ hub: stations[0], dt: 0, sl: '', vt: '', crew: 100 })
  const [sim, setSim] = useState(null)
  const [res, setRes] = useState({ for: 'Kaveri Retail sale event', n: '40', from: '', riders: '1' })
  const fcs = Object.keys(FCS).filter((x) => (scope.hub ? x === scope.hub : cityOK(FCS[x].city)))
  const fcCard = fcs.length > 0 && (
    <Card title="Fulfilment centres">
      <Table cols={['Fulfilment centre', 'To ship#', 'Storage#', 'Staging#', 'Load']}>
        {fcs.map((x) => {
          const n = NETWORK.orders.filter((o) => o.fc === x && FC_OPEN.includes(o.st)).length
          return (
            <tr key={x}>
              <Td><b>{FCS[x].name}</b></Td>
              <Td num>{n}</Td>
              <Td num>{CAPS.fc.store}</Td>
              <Td num>{CAPS.fc.stage * 40}</Td>
              <Td className="min-w-[110px]"><Meter value={Math.round((n / CAPS.fc.store) * 100)} warn={n > CAPS.fc.store * 0.85} /></Td>
            </tr>
          )
        })}
      </Table>
      <p className="mt-2 text-[13.5px] text-muted">Orders received, packed or manifested at the FC against its storage ({CAPS.fc.store} parcels) and staging ({CAPS.fc.stage} bays × 40).</p>
    </Card>
  )

  if (!stations.length)
    return (
      <>
        <PageHead title="Capacity planning" sub="Capacity at each hub by every constraint (weight, volume, sorting, storage, staging, slots, crew, vehicles) against demand, with reservations and shifts." />
        {fcCard}
        <Card><Empty>No delivery station in this scope. Pick a city or a delivery station in the header to plan station capacity.</Empty></Card>
      </>
    )

  const k = stations.includes(f.hub) ? f.hub : stations[0]
  const d = day0(f.dt)
  const det = capDetail(k, d, f)
  const loads = det.rows.map((r) => (r[1] ? det.dem / r[1] : Infinity))
  const bi = loads.indexOf(Math.max(...loads))
  const minCap = det.hol ? 0 : Math.min(...det.rows.map((r) => r[1]))
  const s = sim ?? { cap: minCap, dem: det.dem }
  const u = s.cap ? (s.dem / s.cap) * 100 : null
  const setFilter = (key, v) => {
    setF({ ...f, [key]: v })
    setSim(null)
  }
  const others = stations.filter((x) => x !== k)
  const from = others.includes(res.from) ? res.from : others[0]
  const freeFrom = from ? (RIDERS[from] || []).filter((r) => !shiftedOut(from, d).includes(r)).length : 0
  const reservations = NETPLAN.capRes.filter((r) => stations.includes(r.k))
  const reps = relieversOf(k, d)
  const out = shiftedOut(k, d)

  const reserve = () => {
    const n = +res.n
    if (!Number.isInteger(n) || n < 1 || n > 2000) return toast('Enter a whole number of shipments from 1 to 2,000', true)
    reserveCap(k, d, n, res.for.trim())
    const after = capDay(k, d)
    toast(`${n} shipments reserved at ${STATIONS[k].name} for ${i2d(d)}${after.u != null && after.u > 100 ? ' · the station is now over capacity' : ''}`, after.u != null && after.u > 100)
  }
  const shift = () => {
    const n = +res.riders
    if (!Number.isInteger(n) || n < 1) return toast('Enter a whole number of riders', true)
    const moved = shiftRiders(k, from, d, n)
    if (!moved.length) return toast(`${STATIONS[from].name} has no riders free on ${i2d(d)}`, true)
    toast(`${plural(moved.length, 'rider')} shifted from ${STATIONS[from].name}: ${moved.join(', ')}${moved.length < n ? ` (only ${moved.length} free)` : ''}`)
  }

  return (
    <>
      <PageHead title="Capacity planning" sub="Capacity at each hub by every constraint (weight, volume, sorting, storage, staging, slots, crew, vehicles) against demand, with reservations and shifts." />
      <Card>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-x-3">
          <Field label="Hub"><select className={inputCls} value={k} onChange={(e) => setFilter('hub', e.target.value)}>{stations.map((x) => <option key={x} value={x}>{STATIONS[x].name}</option>)}</select></Field>
          <Field label="Date"><select className={inputCls} value={f.dt} onChange={(e) => setFilter('dt', +e.target.value)}>{[0, 1, 2].map((i) => <option key={i} value={i}>{i2d(day0(i))}</option>)}</select></Field>
          <Field label="Slot"><select className={inputCls} value={f.sl} onChange={(e) => setFilter('sl', e.target.value)}><option value="">All slots</option>{slotsOf(k).map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Vehicle type"><select className={inputCls} value={f.vt} onChange={(e) => setFilter('vt', e.target.value)}><option value="">All</option>{VTYPES.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label={`Crew availability ${f.crew}%`}><input type="range" min={40} max={120} step={5} className="mt-3 accent-ink" value={f.crew} onChange={(e) => setFilter('crew', +e.target.value)} /></Field>
        </div>
      </Card>
      <Grid>
        <Card title={`Hub capacity simulator · ${STATIONS[k].name}`}>
          {det.hol && <p className="mb-2 text-sm font-semibold text-accent">{i2d(d)} is a holiday ({det.hol}): no deliveries.</p>}
          {[['cap', 'Daily handling capacity'], ['dem', 'Expected shipment demand']].map(([key, l]) => (
            <Field key={key} label={`${l}: ${s[key]}`}>
              <input type="range" min={0} max={Math.max(2000, 2 * minCap, det.dem)} className="accent-ink" value={s[key]} onChange={(e) => setSim({ ...s, [key]: +e.target.value })} />
            </Field>
          ))}
          <div className="my-2 h-4 overflow-hidden rounded-[5px] bg-panel-2"><i className="block h-full" style={{ width: `${u == null ? (s.dem ? 100 : 0) : Math.min(100, u)}%`, background: barTone(u ?? 101) }} /></div>
          <p className="text-sm">Utilisation <b>{u == null ? 'no capacity' : `${u.toFixed(1)}%`}</b> · Remaining capacity <b className={s.cap - s.dem < 0 ? 'text-accent' : ''}>{s.cap - s.dem}</b></p>
          <p className="mt-1 text-sm">{u == null || u > 100 ? 'Demand exceeds capacity: reserve elsewhere, shift capacity or move promises to the next day.' : u > 85 ? 'Tight: little room for surges.' : 'Capacity is sufficient for the simulated demand.'}</p>
          {sim && <LinkBtn onClick={() => setSim(null)}>Reset to actual</LinkBtn>}
        </Card>
        <Card title="Constraints">
          <Table cols={['Constraint', 'Capacity#', 'Load', 'How it is worked out']}>
            {det.rows.map(([l, cap, how], i) => (
              <tr key={l} className={i === bi ? '[&>td]:bg-brand-soft' : ''}>
                <Td><b>{l}</b> {i === bi && <span className="rounded-md bg-accent px-1.5 text-xs font-bold text-white">Bottleneck</span>}</Td>
                <Td num>{cap}</Td>
                <Td className="min-w-[110px]">{cap ? <Meter value={Math.round((det.dem / cap) * 100)} warn={det.dem > cap * 0.85} /> : <small className="font-semibold text-accent">None</small>}</Td>
                <Td><small className="text-muted">{how}</small></Td>
              </tr>
            ))}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">Demand {det.dem} shipments including {det.reserved} reserved. Daily capacity is the tightest constraint; the same figure drives the delivery promise and the planner.</p>
          {(reps.length > 0 || out.length > 0) && (
            <p className="mt-2 text-sm">
              {reps.length > 0 && <><Chip>Extra riders</Chip> {reps.join(', ')} </>}
              {out.length > 0 && <><Chip>Shifted away</Chip> {out.join(', ')}</>}
            </p>
          )}
        </Card>
      </Grid>
      {!readOnly && (
        <Card title="Reserve or shift capacity">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] items-end gap-x-3">
            <Field label="Reserve for"><input className={inputCls} value={res.for} onChange={(e) => setRes({ ...res, for: e.target.value })} /></Field>
            <Field label={`Shipments on ${i2d(d)}`}><input type="number" min={1} step={1} className={inputCls} value={res.n} onChange={(e) => setRes({ ...res, n: e.target.value })} /></Field>
            <div className="mb-2.5"><Button variant="primary" onClick={reserve}>Reserve capacity</Button></div>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] items-end gap-x-3">
            <Field label={`Shift riders from (${i2d(d)})`}><select className={inputCls} value={from ?? ''} disabled={!others.length} onChange={(e) => setRes({ ...res, from: e.target.value })}>{others.length ? others.map((x) => <option key={x} value={x}>{STATIONS[x].name}</option>) : <option value="">No other station in scope</option>}</select></Field>
            <Field label={`Riders (${freeFrom} free)`}><input type="number" min={1} step={1} className={inputCls} value={res.riders} onChange={(e) => setRes({ ...res, riders: e.target.value })} /></Field>
            <div className="mb-2.5"><Button disabled={!others.length || !freeFrom} onClick={shift}>Shift capacity to {STATIONS[k].name}</Button></div>
          </div>
        </Card>
      )}
      {reservations.length > 0 && (
        <Card title="Reservations">
          <Table cols={['Reservation', 'Date', 'Shipments#', '']}>
            {reservations.map((r, i) => (
              <tr key={i}><Td>{r.for} · {STATIONS[r.k].name}</Td><Td>{i2d(fromYmd(r.d))}</Td><Td num>{r.n}</Td><Td>{!readOnly && <LinkBtn onClick={() => { NETPLAN.capRes.splice(NETPLAN.capRes.indexOf(r), 1); bump() }}>Release</LinkBtn>}</Td></tr>
            ))}
          </Table>
        </Card>
      )}
      <Card title="All stations · next three days">
        <Table cols={['Station', ...[0, 1, 2].map((i) => i2d(day0(i)))]}>
          {stations.map((x) => (
            <tr key={x}>
              <Td><b>{STATIONS[x].name}</b></Td>
              {[0, 1, 2].map((i) => {
                const c = capDay(x, day0(i))
                return <Td key={i} className="min-w-[150px]">{c.u == null ? <small className="font-semibold text-accent">{c.hol ? `Holiday · ${c.hol}` : 'No capacity'}</small> : <Meter value={c.u} warn={c.u > 85} />}<small className="block text-muted">{c.dem} due · capacity {c.lim}</small></Td>
              })}
            </tr>
          ))}
        </Table>
      </Card>
      {fcCard}
    </>
  )
}
