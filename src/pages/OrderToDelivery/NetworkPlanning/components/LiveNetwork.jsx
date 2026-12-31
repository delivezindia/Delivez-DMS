// Network planning on live data (api mode): the six screens with the reference's layout and wording. Rules are the
// DMS setting "network.config" (Backend src/dms/services/networkRules.js, decided 31 Dec 2026): a suspended PIN, a
// disabled zone or a restricted service stops new DMS bookings; relievers and shifted riders are Crew management
// covers that Planning's capacity counts; orchestration only suggests (it never changes an OMS order).
import { useEffect, useRef, useState } from 'react'
import { networkApi } from '@/services/dmsApi.js'
import { Badge, Button, Card, Chip, Empty, Field, Grid, Kpis, LinkBtn, Meter, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
/* an OMS order not yet taken into DMS has no shipment page: its id is shown, not linked */
const OrderRef = ({ o }) => <span className="whitespace-nowrap font-mono text-[.88em] font-semibold">{o.awb || o.id}</span>
import { fD, fT, fmtN, inr, plural } from '@/utils/format.js'
import { once } from '@/pages/OrderToDelivery/LastMileDispatch/components/LiveLastMile.jsx'
import { Sub } from '@/pages/OrderToDelivery/Planning/components/parts.jsx'

const CARGOC = [['gen', 'General parcel', null], ['hv', 'High value', ['Two-wheeler', 'Secure van']], ['ph', 'Pharma', null], ['cc', 'Cold chain', ['Refrigerated vehicle']], ['dg', 'Dangerous goods', ['Mini-truck', '8–14 ft truck']], ['od', 'Oversize', ['8–14 ft truck', '17–32 ft truck']]]
const VEHC = ['Two-wheeler', 'Electric cargo loader', 'Cargo three-wheeler', 'Mini-truck', '8–14 ft truck', '17–32 ft truck', 'Refrigerated vehicle', 'Secure van']
const VCLS = [['2W', 'Two-wheeler'], ['ECL', 'Electric cargo loader'], ['C3W', 'Cargo three-wheeler'], ['MINI', 'Mini-truck'], ['T14', '8–14 ft truck'], ['T32', '17–32 ft truck'], ['REEF', 'Refrigerated vehicle'], ['SPEC', 'Specialized vehicle']]
const dt = (d) => new Date(`${d}T00:00:00`)
const fDy = (d) => dt(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })

// the PIN and ships-from warehouse shared by Serviceability and Delivery promise (artifact NETPLAN.pin / .fc)
const SHARED = { pin: '', fc: '' }

/* one GET with its query; reloads when the query changes */
function useLoad(fn, key) {
  const toast = useToast()
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const had = useRef(false)
  const live = useRef(true)
  const seq = useRef(0)
  const reload = () => {
    const n = ++seq.current
    return fn().then(
      (x) => { if (live.current && n === seq.current) { had.current = true; setD(x); setErr('') } return x },
      // once the screen shows data, a failed reload is said out loud (the old figures stay on screen)
      (e) => { if (live.current && n === seq.current) { setErr(e.message || 'Could not load'); if (had.current) toast(e.message || 'Could not load', true) } },
    )
  }
  useEffect(() => {
    live.current = true
    reload()
    return () => { live.current = false }
  }, [key])
  return { d, err, reload }
}
function useAct(reload) {
  const toast = useToast()
  const run = useRef(once()).current
  return (fn, msg) => run(async () => {
    try {
      const r = await fn()
      await reload()
      const m = typeof msg === 'function' ? msg(r) : msg
      if (m) toast(...(Array.isArray(m) ? m : [m]))
    } catch (e) {
      toast(e.message || 'Could not save', true)
    }
  })
}
const Loading = ({ head, err, reload }) => <>{head}<Card><p className="text-[14.5px] text-muted">{err ? <>{err} <LinkBtn onClick={reload}>Try again</LinkBtn></> : 'Loading…'}</p></Card></>
const NoStation = ({ head }) => <>{head}<Card><Empty>No delivery station in this scope</Empty></Card></>

/* ── Serviceability ────────────────────────────────────────────────────────────── */

export function LiveServiceability({ readOnly }) {
  const [pin, setPinS] = useState(SHARED.pin)
  const setPin = (v) => { SHARED.pin = v; setPinS(v) }
  const q = /^\d{6}$/.test(pin) ? pin : ''
  const { d, err, reload } = useLoad(() => networkApi.serviceability(q), q)
  const act = useAct(reload)
  const [cg, setCg] = useState('gen')
  const [vh, setVh] = useState('Two-wheeler')
  const [addr, setAddr] = useState('')
  const [aIQ, setAIQ] = useState(null)
  const [rad, setRad] = useState(null)
  useEffect(() => {
    if (!addr) return setAIQ(null)
    let live = true
    const t = setTimeout(() => networkApi.testAddress(addr).then((r) => live && setAIQ({ addr, ...r }), () => live && setAIQ({ addr, found: false })), 300)
    return () => { live = false; clearTimeout(t) }
  }, [addr])
  useEffect(() => {
    if (d && !SHARED.pin && d.stations[0]?.pins[0]) setPin(d.stations[0].pins[0])
  }, [d])
  const head = <PageHead title="Serviceability engine" sub="Checks a PIN code against station coverage, the delivery radius around each station and service availability. Suspend a PIN to stop new orders there." />
  if (!d) return <Loading head={head} err={err} reload={reload} />
  const r = d.check && d.check.pin === q ? d.check : null
  const k = r?.station
  const mine = Boolean(k?.inScope) && !readOnly
  const cargo = CARGOC.find((c) => c[0] === cg)
  const vOk = !cargo[2] || cargo[2].includes(vh)
  const wOk = !(vh === 'Two-wheeler' && ['od', 'dg'].includes(cg))
  const radV = rad && k && rad.k === k.id ? rad.v : r?.rad ?? d.rad
  const saveRad = () => {
    if (!rad || rad.k !== k?.id || rad.v === r.rad) return
    const v = rad.v
    act(() => networkApi.setRadius(k.id, v), () => { setRad(null); return `${k.name} radius set to ${v} km` })
  }
  const suspend = () => act(() => networkApi.suspendPin(pin, d.reasons[Math.floor(Math.random() * d.reasons.length)]), `${pin} suspended · new orders will fail validation`)
  const resume = (p) => act(() => networkApi.resumePin(p), `${p} live again`)
  const toggleZone = () => act(() => networkApi.toggleZone(k.id, !r.zoneOff), (x) => `${k.name} zone ${x.off ? 'disabled' : 'enabled'}`)
  const pinField = <Field label="PIN code"><input className={inputCls} maxLength={6} inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.trim())} /></Field>
  const aOk = aIQ && aIQ.addr === addr ? aIQ : null

  return (
    <>
      {head}
      <Card title="Zone rules">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-x-3">
          {pinField}
          <Field label={`Delivery radius${k ? ` · ${k.name}` : ''}`}>
            <input type="range" min={2} max={20} className="accent-ink" disabled={!k || !mine} value={radV} onChange={(e) => setRad({ k: k.id, v: +e.target.value })} onPointerUp={saveRad} onKeyUp={saveRad} onBlur={saveRad} />
            <small className="text-ink">{radV} km</small>
          </Field>
          <Field label="Cargo category"><select className={inputCls} value={cg} onChange={(e) => setCg(e.target.value)}>{CARGOC.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Vehicle"><select className={inputCls} value={vh} onChange={(e) => setVh(e.target.value)}>{VEHC.map((v) => <option key={v}>{v}</option>)}</select></Field>
        </div>
        {k && (
          <>
            <p className="my-2.5">
              {cargo[1]} by {vh.toLowerCase()} to {pin}:{' '}
              {r.ok && vOk && wOk ? <Badge tone="g">Allowed</Badge> : <><Badge tone="r">Not allowed</Badge> <small>{!r.ok ? 'PIN suspended or zone disabled' : !vOk ? `Needs ${cargo[2].join(' or ')}` : 'Too large or hazardous for a two-wheeler'}</small></>}
            </p>
            <Table cols={['Service', 'Status', '']}>
              {r.L.map((x) => (
                <tr key={x.s}>
                  <Td>{x.s}</Td>
                  <Td>{x.on ? <Badge tone="g">On</Badge> : <><Badge tone="r">Off</Badge> <small>{x.note}</small></>}</Td>
                  <Td>{mine && <LinkBtn onClick={() => act(() => networkApi.restrict(pin, x.s, !x.restricted), (y) => `${x.s} at ${pin}: ${y.restricted ? 'restricted' : 'restriction lifted'}`)}>{x.restricted ? 'Lift restriction' : 'Restrict'}</LinkBtn>}</Td>
                </tr>
              ))}
            </Table>
            {mine && <Button small className="mt-2.5" variant={r.zoneOff ? 'primary' : 'red'} onClick={toggleZone}>{r.zoneOff ? 'Enable zone' : 'Disable zone'} {k.name}</Button>}
            <p className="mt-2 text-[13.5px] text-muted">{r.poly.length ? <>Polygon ({r.poly.length} points): {r.poly.map((p) => p.map((x) => x.toFixed(3)).join(', ')).join(' · ')}</> : 'Polygon: the station has no location on its hub record'}</p>
          </>
        )}
      </Card>
      <Card title="Test an address">
        <Field label="Address with PIN"><input className={inputCls} placeholder="e.g. 12, 5th Cross, Koramangala 5th Block 560034" value={addr} onChange={(e) => setAddr(e.target.value)} /></Field>
        {addr && aOk &&
          (aOk.found ? (
            <p>
              {aOk.station.name} · score {aOk.score}/100 · {aOk.pos ? `${aOk.pos[0]}, ${aOk.pos[1]}` : 'position not known yet'}
              {aOk.inside != null && <> · {aOk.inside ? <span className="text-ok">inside service polygon</span> : <span className="text-accent">outside service polygon</span>}</>} · {aOk.km != null ? `${aOk.km} km` : 'distance not known'} of {aOk.rad} km radius
            </p>
          ) : (
            <p className="text-accent">No serviceable PIN in that address</p>
          ))}
      </Card>
      <Card title="Check a PIN code">
        <div className="max-w-[220px]">{pinField}</div>
        {k ? (
          <>
            <p className="mb-1.5 mt-3">
              {r.ok ? <Badge tone="g">Serviceable</Badge> : <Badge tone="r">Suspended</Badge>} · {k.name}{k.city ? `, ${k.city}` : ''} · {r.km != null ? `${r.km} km from station` : 'distance from station not known'} · {r.inR ? `inside the ${r.rad} km geofence` : <span className="font-semibold text-accent">outside the {r.rad} km geofence</span>}
            </p>
            <Table cols={['Service', 'Available', 'Note']}>
              {r.L.map((x) => <tr key={x.s}><Td>{x.s}</Td><Td>{x.on ? <Badge tone="g">Yes</Badge> : <Badge tone="r">No</Badge>}</Td><Td><small>{x.note}</small></Td></tr>)}
            </Table>
            {mine && (
              <div className="mt-2.5 flex gap-2">
                {d.suspended.some((x) => x.pin === pin) ? <Button onClick={() => resume(pin)}>Resume service</Button> : <Button variant="red" onClick={suspend}>Suspend this PIN</Button>}
              </div>
            )}
            {!k.inScope && <p className="mt-2 text-[13.5px] text-muted">{k.name} is outside your stations: its rules are changed there.</p>}
          </>
        ) : (
          <p className="text-accent">{q ? r?.why || 'Checking…' : 'Enter a 6-digit PIN code'}</p>
        )}
      </Card>
      <Card title="Coverage">
        <Table cols={['Station', 'PIN codes', 'Geofence', 'Same day', 'Status']} empty>
          {d.stations.map((s) => (
            <tr key={s.id}>
              <Td>{s.name}{s.city ? `, ${s.city}` : ''}</Td>
              <Td>{s.pins.length ? s.pins.map((p, i) => <span key={p}>{i > 0 && ', '}<LinkBtn onClick={() => setPin(p)} className="font-mono">{p}</LinkBtn>{s.off.includes(p) && <> <Chip>Off</Chip></>}</span>) : <small className="text-muted">No PIN on the hub record</small>}</Td>
              <Td>{s.rad} km radius</Td>
              <Td>{s.same ? 'Yes' : 'No'}</Td>
              <Td>{s.zoneOff ? <Badge tone="r">Zone disabled</Badge> : s.off.length ? <Badge tone="y">Partly suspended</Badge> : <Badge tone="g">Live</Badge>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      {d.suspended.length > 0 && (
        <Card title="Suspended PIN codes">
          <Table cols={['PIN', 'Reason', '']}>
            {d.suspended.map((x) => (
              <tr key={x.pin}><Td className="font-mono">{x.pin}</Td><Td>{x.reason}</Td><Td>{!readOnly && <Button small onClick={() => resume(x.pin)}>Resume</Button>}</Td></tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  )
}

/* ── Capacity planning ─────────────────────────────────────────────────────────── */

const CAP_SUB = 'Capacity at each hub by every constraint (weight, volume, sorting, staging, slots, crew hours, vehicles) against demand, with reservations and shifts.'
const barTone = (u) => (u > 100 ? '#D40511' : u > 85 ? '#e09a00' : '#2aa26b')

export function LiveCapacity({ readOnly }) {
  const toast = useToast()
  const [f, setF] = useState({ hub: '', dt: '', sl: '', vt: '', crew: 100 })
  const [crewV, setCrewV] = useState(100)
  const [sim, setSim] = useState(null)
  const [res, setRes] = useState({ for: 'Kaveri Retail sale event', n: '40', from: '', riders: '1' })
  const key = JSON.stringify(f)
  const { d, err, reload } = useLoad(() => networkApi.capacity({ hubId: f.hub, day: f.dt, slot: f.sl, vclass: f.vt, crew: f.crew }), key)
  const act = useAct(reload)
  useEffect(() => {
    const t = setTimeout(() => crewV !== f.crew && setF((q) => ({ ...q, crew: crewV })), 250)
    return () => clearTimeout(t)
  }, [crewV])
  const head = <PageHead title="Capacity planning" sub={CAP_SUB} />
  if (!d) return <Loading head={head} err={err} reload={reload} />
  if (!d.stations.length) return <NoStation head={head} />
  const k = d.hub.id
  const rows = d.rows.map((r) => ({ ...r, u: Math.round((d.dem / Math.max(1, r.cap)) * 100) }))
  const bn = rows.reduce((a, r) => (r.u > a.u ? r : a), rows[0])
  const s = sim ?? { cap: Math.min(...rows.map((r) => r.cap)), dem: d.dem }
  const u = s.cap ? (s.dem / s.cap) * 100 : 0
  const max = Math.max(2000, s.cap * 2)
  const setFilter = (name, v) => {
    setF((q) => ({ ...q, [name]: v }))
    if (['hub', 'dt'].includes(name)) setSim(null)
  }
  const others = d.stations.filter((x) => x.id !== k)
  const from = others.find((x) => String(x.id) === String(res.from)) || others[0]
  const nameOf = (id) => d.stations.find((x) => x.id === id)?.name ?? ''

  const reserve = () => act(() => networkApi.reserve({ hubId: k, day: d.day, n: +res.n || 0, for: res.for }), 'Capacity reserved')
  const shift = () => {
    if (!from) return
    const mx = from.riders
    const n = String(res.riders).trim() === '' ? 1 : Number(res.riders)
    if (!mx) return toast(`No riders at ${from.name}`, true)
    if (!Number.isInteger(n) || n < 1 || n > mx) return toast(`Enter 1 to ${mx} riders`, true)
    act(() => networkApi.shift({ hubId: k, fromHubId: from.id, day: d.day, n }), `${plural(n, 'rider')} shifted from ${from.name}`)
  }

  return (
    <>
      {head}
      <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-x-3">
        <Field label="Hub"><select className={inputCls} value={k} onChange={(e) => setFilter('hub', e.target.value)}>{d.stations.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
        <Field label="Date"><select className={inputCls} value={d.day} onChange={(e) => setFilter('dt', e.target.value)}>{d.days.map((x, i) => <option key={x} value={x}>{i ? fDy(x) : 'Today'}</option>)}</select></Field>
        <Field label="Slot"><select className={inputCls} value={f.sl} onChange={(e) => setFilter('sl', e.target.value)}><option value="">All slots</option>{d.slots.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Vehicle type"><select className={inputCls} value={f.vt} onChange={(e) => setFilter('vt', e.target.value)}><option value="">All</option>{VCLS.map((v) => <option key={v[0]} value={v[0]}>{v[1]}</option>)}</select></Field>
        <Field label={`Crew availability ${crewV}%`}><input type="range" min={40} max={120} step={5} className="mt-3 accent-ink" value={crewV} onChange={(e) => { setCrewV(+e.target.value); setSim(null) }} /></Field>
      </div>
      <Grid>
        <Card title={`Hub capacity simulator · ${d.hub.name}`}>
          {[['cap', 'Daily handling capacity'], ['dem', 'Expected shipment demand']].map(([name, l]) => (
            <div key={name} className="mb-2 grid grid-cols-[1fr_auto] items-center gap-x-2 text-sm">
              <label className="text-muted">{l}</label>
              <b>{fmtN(s[name])}</b>
              <input type="range" min={0} max={max} className="col-span-2 accent-ink" aria-label={l} value={s[name]} onChange={(e) => setSim({ ...s, [name]: +e.target.value })} />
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
          <Sub>Demand {d.dem} shipments including {d.reservedToday} reserved.{d.relievers ? ` ${plural(d.relievers, 'rider')} covering from other stations.` : ''}{d.shiftedOut ? ` ${plural(d.shiftedOut, 'rider')} covering elsewhere.` : ''}</Sub>
          <Table cols={['Constraint', 'Capacity#', 'Load', 'How it is worked out']}>
            {rows.map((r) => (
              <tr key={r.n} className={r === bn ? '[&>td]:bg-brand-soft' : ''}>
                <Td><b>{r.n}</b>{r === bn && <> <span className="rounded-md bg-accent px-1.5 text-xs font-bold text-white">Bottleneck</span></>}</Td>
                <Td num>{fmtN(r.cap)}</Td>
                <Td className="min-w-[110px]"><Meter value={r.u} warn={r.u > 85} /></Td>
                <Td><small>{r.how}</small></Td>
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
            <Field label="Shift riders from"><select className={inputCls} value={from?.id ?? ''} onChange={(e) => setRes((q) => ({ ...q, from: e.target.value }))}>{others.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
            <Field label="Riders"><input type="number" min={1} max={from ? from.riders : undefined} step={1} className={inputCls} value={res.riders} onChange={(e) => setRes((q) => ({ ...q, riders: e.target.value }))} /></Field>
          </div>
          {!readOnly && <div className="mt-2"><Button onClick={shift}>Shift capacity to {d.hub.name}</Button></div>}
        </fieldset>
        {d.reserved.length > 0 && (
          <Table cols={['Reservation', 'Date', 'Shipments#', '']}>
            {d.reserved.map((x) => (
              <tr key={x.id}><Td>{x.for}</Td><Td>{x.d}</Td><Td num>{x.n}</Td><Td>{!readOnly && <LinkBtn onClick={() => act(() => networkApi.release(x.id), 'Reservation released')}>Release</LinkBtn>}</Td></tr>
            ))}
          </Table>
        )}
      </Card>
      <Card title="All stations · next three days">
        <Table cols={['Station', ...d.days.map((x) => fDy(x))]}>
          {d.all.map((x) => (
            <tr key={x.id}>
              <Td><b>{x.name || nameOf(x.id)}</b></Td>
              {x.days.map((c) => <Td key={c.d} className="min-w-[140px]"><Meter value={Math.min(c.u, 999)} warn={c.u > 85} /><small className="block text-muted">{c.dem} due · capacity {c.lim}</small></Td>)}
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}

/* ── Delivery promise ──────────────────────────────────────────────────────────── */

const READY = [[0, 'Ready now'], [2, 'Packed in 2 h'], [6, 'Merchant pickup in 6 h'], [20, 'Merchant pickup tomorrow']]
const Prm = ({ p }) => (p.no ? <span className="text-accent">{p.no}</span> : <><b>{fDy(p.d)}</b> · {p.win}</>)
function CutIn({ value, max, disabled, onCommit }) {
  const [txt, setTxt] = useState(null)
  const commit = (v) => {
    setTxt(null)
    if (+v !== value) onCommit(+v)
  }
  return <input type="number" min={8} max={max} disabled={disabled} className={inputCls} value={txt ?? value} onChange={(e) => setTxt(e.target.value)} onBlur={(e) => commit(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && commit(e.target.value)} />
}

export function LivePromise({ readOnly }) {
  const toast = useToast()
  const [fc, setFcS] = useState(SHARED.fc)
  const [pin, setPinS] = useState(SHARED.pin)
  const setFc = (v) => { SHARED.fc = v; setFcS(v) }
  const setPin = (v) => { SHARED.pin = v; setPinS(v) }
  const [rd, setRd] = useState(0)
  const [hol, setHol] = useState({ d: '', n: '' })
  const q = /^\d{6}$/.test(pin) ? pin : ''
  const { d, err, reload } = useLoad(() => networkApi.promise({ warehouse: fc, pin: q, ready: rd }), `${fc}|${q}|${rd}`)
  const act = useAct(reload)
  const head = <PageHead title="Delivery promise engine" sub="Calculates an achievable delivery date and time from stock location, cut-offs, transit time, station capacity and slot availability." />
  if (!d) return <Loading head={head} err={err} reload={reload} />
  const st = d.pin === q ? d.station : null
  const addHol = () => {
    if (!hol.d) return toast('Pick a date', true)
    act(() => networkApi.addHoliday(hol.d, hol.n || 'Holiday'), () => { setHol({ d: '', n: '' }); return 'Holiday added' })
  }
  const keptPct = d.kept.n ? Math.round((d.kept.kept / d.kept.n) * 100) : null

  return (
    <>
      {head}
      <Card title="Promise inputs">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-x-3">
          <Field label="Pickup readiness"><select className={inputCls} value={rd} onChange={(e) => setRd(+e.target.value)}>{READY.map(([h, l]) => <option key={h} value={h}>{l}</option>)}</select></Field>
          <Field label="Distance"><input className={inputCls} disabled value={st && d.km != null ? `${fmtN(d.km)} km` : '—'} /></Field>
          <Field label="Same-day cut-off"><CutIn value={d.cut.same} max={18} disabled={readOnly} onCommit={(v) => act(() => networkApi.setCutoff('same', v), 'Saved')} /></Field>
          <Field label="Standard cut-off"><CutIn value={d.cut.std} max={22} disabled={readOnly} onCommit={(v) => act(() => networkApi.setCutoff('std', v), 'Saved')} /></Field>
        </div>
        {st && d.sim && (
          <>
            <h3 className="mb-1.5 mt-3.5 font-display text-lg font-bold">Simulated promise by readiness</h3>
            <Table cols={['Service', ...READY.map((x) => x[1])]}>
              {d.sim.map((x) => (
                <tr key={x.opt}><Td><b>{x.opt}</b></Td>{x.by.map((p, i) => <Td key={READY[i][0]} className={READY[i][0] === rd ? '[&]:bg-brand-soft' : ''}><Prm p={p} /></Td>)}</tr>
              ))}
            </Table>
          </>
        )}
        <h3 className="mb-1.5 mt-3.5 font-display text-lg font-bold">Service calendar</h3>
        <Table cols={['Date', 'Holiday', '']} empty>
          {d.holidays.map((h) => (
            <tr key={h.d}><Td>{fD(dt(h.d))}</Td><Td>{h.n}</Td><Td>{!readOnly && <LinkBtn onClick={() => act(() => networkApi.removeHoliday(h.d), 'Holiday removed')}>Remove</LinkBtn>}</Td></tr>
          ))}
        </Table>
        {!readOnly && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input type="date" aria-label="Holiday date" className={`${inputCls} !w-[180px]`} value={hol.d} onChange={(e) => setHol((x) => ({ ...x, d: e.target.value }))} />
            <input className={`${inputCls} !w-[220px]`} placeholder="Holiday name" value={hol.n} onChange={(e) => setHol((x) => ({ ...x, n: e.target.value }))} />
            <Button small onClick={addHol}>Add holiday</Button>
          </div>
        )}
        <p className="mt-2 text-[13.5px] text-muted">No deliveries on holidays. B2B appointments and dock deliveries also skip Sundays.</p>
      </Card>
      <Kpis items={[{ v: keptPct == null ? '—' : `${keptPct}%`, l: 'Promises kept · period', tone: keptPct != null && keptPct >= 90 ? 'k' : 'r' }, { v: d.kept.n, l: 'Delivered · period' }, { v: d.kept.missed, l: 'Missed promises', tone: 'r' }]} />
      <Card title="Calculate a promise">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-x-3">
          <Field label="Ships from"><select className={inputCls} value={d.warehouse} onChange={(e) => setFc(e.target.value)}>{d.warehouses.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}</select></Field>
          <Field label="Delivery PIN"><input className={inputCls} maxLength={6} inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.trim())} /></Field>
        </div>
        {st && !d.blocked ? (
          <Table cols={['Service', 'Promise', 'How it was worked out']}>
            {d.calc.map(({ opt, p }) => (
              <tr key={opt}>
                <Td><b>{opt}</b></Td>
                <Td><Prm p={p} /></Td>
                <Td>{p.steps?.map(([a, b, t]) => <small key={a} className="block">{a}: {b}{t ? ` · ${fT(t)}` : ''}</small>)}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <p className="text-accent">{!q ? 'Enter the 6-digit delivery PIN' : d.pin !== q ? 'Checking…' : st ? 'This PIN is suspended' : 'PIN not serviceable'}</p>
        )}
      </Card>
      <Card title="Promised versus actual">
        <Table cols={['Shipment', 'Service', 'Promised', 'Delivered', 'Result']} empty>
          {d.recent.map((o) => {
            const late = Date.parse(o.at) - Date.parse(o.promised)
            return (
              <tr key={o.pk}>
                <Td><ShipLink o={o} /></Td>
                <Td>{o.service}</Td>
                <Td>{fT(o.promised)}</Td>
                <Td>{fT(o.at)}</Td>
                <Td>{late <= 0 ? <Badge tone="g">Kept</Badge> : <Badge tone="r">Late {Math.round(late / 3600e3)} h</Badge>}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}

/* ── Demand forecasting ────────────────────────────────────────────────────────── */

const FC_SUB = 'Next 14 days of delivery volume from 4 weeks of history, weekday pattern, service mix and season.'
const dayLabel = (d) => dt(d).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' })

export function LiveForecast({ readOnly }) {
  const toast = useToast()
  const [f, setF] = useState({ k: '', svc: '', season: 'Normal' })
  const { d, err, reload } = useLoad(() => networkApi.forecast({ hubId: f.k, season: f.season, service: f.svc }), JSON.stringify(f))
  const act = useAct(reload)
  const head = (actions) => <PageHead title="Demand forecasting" sub={FC_SUB} actions={actions} />
  if (!d) return <Loading head={head()} err={err} reload={reload} />
  if (!d.stations.length) return <NoStation head={head()} />
  const k = d.hub.id
  const refresh = () => reload().then((x) => x && toast('Forecast refreshed with the latest orders'))
  const staff = () => act(() => networkApi.planStaffing({ hubId: k, season: d.season, service: d.service }), (r) => (r.added ? `${plural(r.added, 'reliever shift')} planned` : r.short?.length ? ['No free reliever in the city for the short days', true] : 'Staffing already covers the forecast'))

  return (
    <>
      {head(
        <>
          <Button onClick={refresh}>Forecast</Button>
          {!readOnly && <Button variant="yellow" onClick={staff}>Plan staffing</Button>}
        </>,
      )}
      <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-x-3">
        <Field label="Location"><select className={inputCls} value={k} onChange={(e) => setF((q) => ({ ...q, k: e.target.value }))}>{d.stations.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
        <Field label="Service"><select className={inputCls} value={d.service} onChange={(e) => setF((q) => ({ ...q, svc: e.target.value }))}>{d.services.map((v) => <option key={v} value={v}>{v || 'All services'}</option>)}</select></Field>
        <Field label="Season"><select className={inputCls} value={d.season} onChange={(e) => setF((q) => ({ ...q, season: e.target.value }))}>{Object.keys(d.seasons).map((x) => <option key={x}>{x}</option>)}</select></Field>
      </div>
      <Card title="History and forecast">
        <div className="flex h-40 items-end gap-0.5 border-b border-line" role="img" aria-label={`Daily volume: 28 days of history then a 14-day forecast for ${d.hub.name}`}>
          {d.hist.map(([x, v]) => <i key={x} title={`${fDy(x)}: ${v}`} className="min-h-0.5 flex-1 rounded-t-[3px] bg-panel-2" style={{ height: `${(v / d.mx) * 100}%` }} />)}
          <span className="w-0.5 self-stretch bg-ink" />
          {d.fc.map((x) => <i key={x.d} title={`${fDy(x.d)}: ${x.v} (${x.lo}–${x.hi})`} className="min-h-0.5 flex-1 rounded-t-[3px] bg-brand" style={{ height: `${(x.v / d.mx) * 100}%` }} />)}
        </div>
        <p className="mt-2 text-[13.5px] text-muted">Grey: last 28 days. Yellow: forecast. The line marks today.</p>
      </Card>
      <Card title="Next 14 days">
        <Sub>Season factor {d.sf}× · {d.service || 'all services'}. Plan staffing adds relievers on every short day.</Sub>
        <Table cols={['Date', 'Forecast#', 'Range', 'Rider capacity#', 'Riders needed#', 'Gap']}>
          {d.fc.map((x) => (
            <tr key={x.d} className={x.need > x.have ? '[&>td]:bg-[#fde8ea]' : ''}>
              <Td>{dayLabel(x.d)}{x.hol && <> <Chip>Holiday</Chip></>}</Td>
              <Td num>{x.v}</Td>
              <Td>{x.lo}–{x.hi}</Td>
              <Td num>{d.riderCap}</Td>
              <Td num>{x.need}</Td>
              <Td>{x.need > x.have ? <span className="text-accent">{x.need - x.have} short</span> : <span className="text-ok">Covered</span>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}

/* ── Order orchestration ───────────────────────────────────────────────────────── */

const FT = ['WMS fulfilment', 'Merchant pickup', 'Multi-origin', 'Split', 'Consolidated']
const LC = ['Order received', 'Fulfilment readiness', 'Delivery creation', 'Hub & route allocation']
const dur = (h) => (h >= 48 ? `${Math.round(h / 24)} d` : h >= 1 ? `${Math.round(h)} h` : `${Math.max(1, Math.round(h * 60))} min`)
const slaText = (o) => {
  const h = (Date.parse(o.sla) - Date.now()) / 3600e3
  return h < 0 ? { late: true, text: `${dur(-h)} late` } : { late: false, text: `${dur(h)} left` }
}

export function LiveOrchestration({ readOnly }) {
  const toast = useToast()
  const { d, err, reload } = useLoad(() => networkApi.orchestration(), 'x')
  const [f, setF] = useState({ q: '', biz: '', mer: '', ft: '', sla: '' })
  const [show, setShow] = useState(null)
  const set = (k) => (e) => setF((q) => ({ ...q, [k]: e.target.value }))
  const head = <PageHead title="Order orchestration" sub="Splits orders that should travel separately, consolidates orders going to the same customer, and coordinates orders shipped from more than one warehouse." />
  if (!d) return <Loading head={head} err={err} reload={reload} />
  const now = Date.now()
  const merchants = [...new Set(d.rows.map((o) => o.merchant).filter(Boolean))].sort()
  const rows = d.rows.filter(
    (o) =>
      (!f.q || [o.id, o.ref, o.awb].join(' ').toUpperCase().includes(f.q.toUpperCase())) &&
      (!f.biz || o.business === f.biz) &&
      (!f.mer || o.merchant === f.mer) &&
      (!f.ft || o.ftype === f.ft) &&
      (!f.sla || (f.sla === 'breach' ? Date.parse(o.sla) < now : Date.parse(o.sla) - now < +f.sla * 3600e3)),
  )
  const splitOf = (o) => d.splits.find((x) => x.pk === o.pk) || { pk: o.pk, id: o.id, items: o.items, wt: o.wt, why: 'More than one item' }
  const create = (o) => toast(o.stage < 2 ? 'Validate the order and confirm readiness first (Delivery lifecycle)' : 'WMS issues the AWB and labels at packing', o.stage < 2)

  return (
    <>
      {head}
      <Card title="Orders">
        <Sub>Create shipment generates the AWB and labels. It works once the order is validated and ready.</Sub>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-x-3">
          <Field label="Order ID"><input className={inputCls} placeholder="OMS-… / SO-…" value={f.q} onChange={set('q')} /></Field>
          <Field label="Business"><select className={inputCls} value={f.biz} onChange={set('biz')}><option value="">All</option>{d.businesses.map((v) => <option key={v}>{v}</option>)}</select></Field>
          <Field label="Merchant"><select className={inputCls} value={f.mer} onChange={set('mer')}><option value="">All</option>{merchants.map((m) => <option key={m}>{m}</option>)}</select></Field>
          <Field label="Fulfilment type"><select className={inputCls} value={f.ft} onChange={set('ft')}><option value="">All</option>{FT.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="SLA"><select className={inputCls} value={f.sla} onChange={set('sla')}>{[['', 'Any'], ['12', 'Due within 12 h'], ['24', 'Due within 24 h'], ['breach', 'Breached']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        </div>
        <Table empty cols={['Order', 'Business', 'Merchant', 'Fulfilment', 'SLA', 'Stage', '']}>
          {rows.map((o) => {
            const s = slaText(o)
            return (
              <tr key={o.pk}>
                <Td><OrderRef o={o} /><br /><small className="text-muted">{o.ref}</small></Td>
                <Td>{o.business}</Td>
                <Td>{o.merchant || '—'}</Td>
                <Td>{o.ftype}</Td>
                <Td className={s.late ? 'font-semibold text-accent' : ''}>{s.text}</Td>
                <Td><small>{o.stage + 1}. {LC[o.stage]}</small></Td>
                <Td>
                  {!readOnly && (
                    <div className="flex gap-1.5">
                      {o.st === 'NEW' && o.items.length > 1 && <Button small onClick={() => setShow({ split: splitOf(o) })}>Split</Button>}
                      {o.group != null && <Button small onClick={() => setShow({ cons: d.groups[o.group] })}>Consolidate</Button>}
                      {o.st === 'NEW' && <Button small variant="primary" title={o.stage >= 2 ? undefined : 'Validate and confirm readiness first'} onClick={() => create(o)}>Create shipment</Button>}
                    </div>
                  )}
                </Td>
              </tr>
            )
          })}
        </Table>
      </Card>
      <Card title={`Consolidate · ${d.groups.length} groups`}>
        <Sub>Open orders for the same customer and station become one shipment: one AWB, one delivery.</Sub>
        <Table empty cols={['Customer', 'Orders', 'Station', 'Items#', '']}>
          {d.groups.map((G) => (
            <tr key={G.i}>
              <Td>{G.cust}<br /><small className="text-muted">{G.phone}</small></Td>
              <Td><span className="flex flex-wrap gap-x-1.5">{G.orders.map((o) => <OrderRef key={o.pk} o={o} />)}</span></Td>
              <Td>{G.stn}</Td>
              <Td num>{G.items}</Td>
              <Td>{!readOnly && <Button small variant="primary" onClick={() => setShow({ cons: G })}>Consolidate</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title={`Split · ${d.splits.length} candidates`}>
        <Table empty cols={['Order', 'Items', 'Weight#', 'Why', '']}>
          {d.splits.map((o) => (
            <tr key={o.pk}>
              <Td><OrderRef o={o} /></Td>
              <Td>{o.items.map((i, n) => <div key={n}>{i.n}</div>)}</Td>
              <Td num>{o.wt} kg</Td>
              <Td><small>{o.why}</small></Td>
              <Td>{!readOnly && <Button small onClick={() => setShow({ split: o })}>Split</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title={`Multi-origin orders · ${d.multi.length}`}>
        <Sub>Shipments from different warehouses wait at the station so the customer gets one delivery.</Sub>
        <Table empty cols={['Order', 'Customer', 'Shipments', 'Delivery']}>
          {d.multi.map((m) => (
            <tr key={m.id}>
              <Td className="font-mono">{m.id}</Td>
              <Td>{m.cust}<br /><small className="text-muted">{m.stn}</small></Td>
              <Td>{m.parts.map((o) => <div key={o.pk} className="mb-0.5"><OrderRef o={o} /> <small className="text-muted">{o.wh}</small> <Badge>{o.status}</Badge></div>)}</Td>
              <Td><Badge tone="y">Deliver together</Badge></Td>
            </tr>
          ))}
        </Table>
      </Card>
      {show?.split && (
        <Modal title={`Split ${show.split.id}`} onClose={() => setShow(null)} footer={<Button onClick={() => setShow(null)}>Close</Button>}>
          <p className="mb-2 text-[14.5px]">Suggested: {plural(show.split.items.length, 'shipment')}, one for each item. {show.split.why}.</p>
          <Table cols={['Shipment', 'Item', 'Qty#']}>
            {show.split.items.map((i, n) => <tr key={n}><Td className="font-mono">{show.split.id}-{n + 1}</Td><Td>{i.n}</Td><Td num>{i.q}</Td></tr>)}
          </Table>
          <p className="mt-2.5 text-[13.5px] text-muted">DMS does not change OMS orders: split the order in OMS. <OrderRef o={show.split} /></p>
        </Modal>
      )}
      {show?.cons && (
        <Modal title={`Consolidate · ${show.cons.cust}`} onClose={() => setShow(null)} footer={<Button onClick={() => setShow(null)}>Close</Button>}>
          <p className="mb-2 text-[14.5px]">Suggested: {plural(show.cons.orders.length, 'order')} to {show.cons.stn} as one shipment, {plural(show.cons.items, 'item')}: one AWB, one delivery.</p>
          <p className="flex flex-wrap gap-x-2">{show.cons.orders.map((o) => <OrderRef key={o.pk} o={o} />)}</p>
          <p className="mt-2.5 text-[13.5px] text-muted">DMS does not change OMS orders: merge them in OMS before WMS picks them.</p>
        </Modal>
      )}
    </>
  )
}

/* ── Network planning ──────────────────────────────────────────────────────────── */

const havKm = (p, q) => {
  const r = (x) => (x * Math.PI) / 180
  const h = Math.sin(r(q[0] - p[0]) / 2) ** 2 + Math.cos(r(p[0])) * Math.cos(r(q[0])) * Math.sin(r(q[1] - p[1]) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}
// average hub-to-hub time over the gateways (2 h handling at each hub), and pairs with no path (artifact simNet)
function simNet(G, lanes, closed) {
  const H = G.filter((h) => h !== closed)
  const D = (a) => {
    const dist = Object.fromEntries(H.map((h) => [h, 1e9]))
    dist[a] = 0
    const Q = new Set(H)
    while (Q.size) {
      const u = [...Q].sort((x, y) => dist[x] - dist[y])[0]
      Q.delete(u)
      if (dist[u] >= 1e9) break
      for (const l of lanes) {
        if (l.a === closed || l.b === closed) continue
        const v = l.a === u ? l.b : l.b === u ? l.a : null
        if (!v || !Q.has(v)) continue
        if (dist[u] + l.h + 2 < dist[v]) dist[v] = dist[u] + l.h + 2
      }
    }
    return dist
  }
  let sum = 0, n = 0, un = 0
  H.forEach((a, i) => {
    const dist = D(a)
    H.slice(i + 1).forEach((b) => {
      if (dist[b] >= 1e9) un++
      else { sum += dist[b]; n++ }
    })
  })
  return { avg: n ? sum / n : 0, un }
}

export function LiveNetwork({ readOnly }) {
  const toast = useToast()
  const { d, err, reload } = useLoad(() => networkApi.board(), 'x')
  const act = useAct(reload)
  const [f, setF] = useState({ sc: 'add', a: '', b: '' })
  const [sim, setSim] = useState(null)
  const head = <PageHead title="Network planning" sub="How gateways connect, which stations and PIN codes each covers, and the route hierarchy shipments follow." />
  if (!d) return <Loading head={head} err={err} reload={reload} />
  const H = d.gateways.map((g) => g.id)
  const nm = (id) => d.gateways.find((g) => g.id === id)?.name ?? id
  const a = H.includes(f.a) ? f.a : H[0]
  const b = H.includes(f.b) ? f.b : H[Math.min(H.length - 1, 1)]
  const now = simNet(H, d.lanes, '')
  const exists = (x, y) => d.lanes.some((l) => (l.a === x && l.b === y) || (l.a === y && l.b === x))
  const run = () => {
    if (f.sc === 'add' && a === b) return toast('Pick two different hubs', true)
    if (f.sc === 'add' && exists(a, b)) { setSim(null); return toast('That corridor already exists', true) }
    // a new corridor's transit from the two cities' positions (road ≈ 1.25 × straight line), as the backend does
    const pa = d.gateways.find((g) => g.id === a)?.pos
    const pb = d.gateways.find((g) => g.id === b)?.pos
    const avgH = pa && pb ? Math.round((2 + ((havKm(pa, pb) * 1.25) / 7) * 0.045) * 10) / 10 : 24
    setSim({ sc: f.sc, a, b, r: f.sc === 'add' ? simNet(H, [...d.lanes, { a, b, h: avgH }], '') : simNet(H, d.lanes, a), lanes: f.sc === 'add' ? d.lanes.length + 1 : d.lanes.filter((l) => l.a !== a && l.b !== a).length })
  }
  const add = () => {
    if (a === b) return toast('Pick two different hubs', true)
    if (exists(a, b)) return toast('That corridor already exists', true)
    act(() => networkApi.addLane(a, b), (r) => { setSim(null); return `Corridor ${r.a} ⇄ ${r.b} added` })
  }

  return (
    <>
      {head}
      <Card title="Corridor operating cost">
        <Table empty cols={['Corridor', 'Transit', 'Trip cost (32 ft)#', 'Trips a month#', 'Monthly cost#']}>
          {d.lanes.map((l) => (
            <tr key={l.a + l.b}><Td>{nm(l.a)} ⇄ {nm(l.b)}</Td><Td>{l.h} h</Td><Td num>{l.cost == null ? '—' : inr(l.cost)}</Td><Td num>{l.trips}</Td><Td num>{l.cost == null ? '—' : inr(l.cost * l.trips)}</Td></tr>
          ))}
        </Table>
      </Card>
      <Card title="Add corridor and simulate network">
        <Sub>{sim ? (sim.sc === 'add' ? `Scenario: new corridor ${nm(sim.a)} ⇄ ${nm(sim.b)}.` : `Scenario: ${nm(sim.a)} closed.`) : 'Times include 2 h handling at each hub.'}</Sub>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-x-3">
          <Field label="Scenario"><select className={inputCls} value={f.sc} onChange={(e) => setF((q) => ({ ...q, sc: e.target.value }))}><option value="add">Add a corridor</option><option value="close">Close a hub</option></select></Field>
          <Field label="From / hub"><select className={inputCls} value={a} onChange={(e) => setF((q) => ({ ...q, a: e.target.value }))}>{H.map((h) => <option key={h} value={h}>{nm(h)}</option>)}</select></Field>
          <Field label="To"><select className={inputCls} value={b} onChange={(e) => setF((q) => ({ ...q, b: e.target.value }))}>{H.map((h) => <option key={h} value={h}>{nm(h)}</option>)}</select></Field>
        </div>
        <div className="mb-3 mt-2 flex gap-2">
          <Button onClick={run}>Simulate</Button>
          {!readOnly && <Button variant="primary" onClick={add}>Add corridor</Button>}
        </div>
        <Table cols={['Measure', 'Today', sim ? 'Scenario' : '']}>
          <tr><Td>Average hub-to-hub time</Td><Td>{now.avg.toFixed(1)} h</Td><Td>{sim ? `${sim.r.avg.toFixed(1)} h` : ''}</Td></tr>
          <tr><Td>Hub pairs unreachable</Td><Td>{now.un}</Td><Td>{sim ? sim.r.un : ''}</Td></tr>
          <tr><Td>Corridors</Td><Td>{d.lanes.length}</Td><Td>{sim ? sim.lanes : ''}</Td></tr>
        </Table>
      </Card>
      <Kpis items={[{ v: H.length, l: 'Gateways' }, { v: d.lanes.length, l: 'Line-haul lanes' }, { v: d.stations, l: 'Delivery stations' }, { v: d.pins, l: 'PIN codes' }]} />
      <Card title="Route hierarchy">
        <Sub>Gateway → fulfilment centres and delivery stations → PIN codes.</Sub>
        {d.hierarchy.map((h) => (
          <div key={h.id} className="border-b border-line py-2">
            <b>{h.name}</b>
            {h.fcs.map((x) => <div key={x.code} className="pl-4 text-sm">↳ FC · {x.name} <small className="font-mono text-muted">{x.code}</small></div>)}
            {h.stations.map((x) => <div key={x.id} className="pl-4 text-sm">↳ Station · {x.name} <small className="font-mono text-muted">{x.pins.join(', ')}</small></div>)}
            {!h.stations.length && <div className="pl-4 text-sm"><small className="text-muted">Transit gateway only</small></div>}
          </div>
        ))}
      </Card>
      <Card title="Hub connectivity">
        <Table empty cols={['From', 'To', 'Distance#', 'Transit', 'Departures', 'Trips · period#']}>
          {d.lanes.map((l) => (
            <tr key={l.a + l.b}><Td>{nm(l.a)}</Td><Td>{nm(l.b)}</Td><Td num>{l.km == null ? '—' : `${fmtN(l.km)} km`}</Td><Td>{l.h} h</Td><Td>{l.deps}</Td><Td num>{l.trips}</Td></tr>
          ))}
        </Table>
      </Card>
      <Card title="Coverage gaps">
        <Table empty cols={['Gateway', 'Gap']}>
          {d.gaps.map((g) => <tr key={g.id}><Td>{g.name}</Td><Td>No delivery station · city not served for last mile</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
