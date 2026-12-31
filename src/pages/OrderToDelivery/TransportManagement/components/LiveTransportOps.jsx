// Transport management steps on live data (api mode): plan trips from the sealed bags waiting at the warehouses,
// line-haul and feeder trips, closure, expenses, schedules, driver relay, backhaul, empty km, freight
// consolidation, multi-modal and milk runs. Same screens and wording as the reference. A trip is a WMS dispatch:
// the server plans it with the WMS functions; departure (gate out) stays in Outbound dispatch, arrival in the hub's
// receiving. Rules live on the server (Backend src/dms/services/transportOps.js).
import { useCallback, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { pickupApi, receivingApi, transportApi } from '@/services/dmsApi.js'
import { stnBlocked } from '@/config/permissions.js'
import { DAYS, PKWIN, vNeed } from '@/data/pickups.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { useCanEdit } from '@/hooks/useCanEdit.js'
import { Badge, Button, Card, Chip, Empty, Grid, Kpis, Modal, PageHead, Table, Td, inputCls } from '@/components/ui'
import { fT, fmtN, inr, plural } from '@/utils/format.js'
import { COMPAT, DIESEL, DOW, MODES, POU } from '../services/transport.js'
import { FEEDER_VT, LH_VT, Waiting, hubsOf, kmBetween, ms, nextDep, useLive, useStep } from './LiveTransport.jsx'
import { Checks, Frm, HT, KV, MErr, PBar, Sub, UBar, lk } from './parts.jsx'

const H = 36e5
const Fld = ({ label, children }) => <label className="flex flex-col gap-1 text-[13.5px] text-muted"><span>{label}</span>{children}</label>
const low = (v) => String(v ?? '').trim().toLowerCase()
const hhmm = (t) => new Date(t).toTimeString().slice(0, 5)
const sumKg = (L) => +L.reduce((a, b) => a + (b.kg || 0), 0).toFixed(1)
const tType = (t) => t.plan?.type || (t.kind === 'Line-haul' ? 'Intercity' : 'Round')
const planKm = (t) => (t.km || 0) * (tType(t) === 'Round' ? 2 : 1)
// km per litre of diesel by WMS vehicle type (planning figures)
const KMPL = { Bike: 45, '3 Wheeler': 25, 'Tata Ace': 14, Pickup: 12, '14 FT': 7, '17 FT': 5.5, '19 FT': 5.2, '20 FT': 5, '22 FT': 4.8, '24 FT': 4.5, '32 FT SXL': 3.5, '32 FT MXL': 3.5, Container: 3.2, Reefer: 5.5, Trailer: 3 }
// artifact expEst: fuel by mileage, tolls by axle class, ₹150 parking per stop, ₹650 allowance per day (two drivers on a relay)
const expEst = (t) => {
  const km = planKm(t)
  const vt = t.vehicle.type
  const air = t.plan?.mode === 'Air'
  const rail = t.plan?.mode === 'Rail'
  const fuel = air || rail ? 0 : (km / (KMPL[vt] || 5)) * DIESEL
  const toll = t.kind === 'Line-haul' && !air && !rail ? km * (/32|24/.test(vt) ? 3.1 : 2.2) : 0
  const park = 150 * (t.to.length + 1)
  const allow = Math.max(1, Math.ceil((t.hrs || 2) / 24)) * 650 * (t.plan?.relay ? 2 : 1)
  const frt = air || rail ? t.weightKg * (air ? 38 : 6) : 0
  return { fuel, toll, park, allow, frt, tot: fuel + toll + park + allow + frt }
}
// the smallest WMS vehicle type that carries the load with 10% room (feeder or line-haul list)
const vSug = (types, kg, feeder) => types.filter((x) => (feeder ? FEEDER_VT : LH_VT).includes(x.type) && (x.capKg || 0) >= kg * 1.1).sort((a, b) => a.capKg - b.capKg)[0]?.type || '—'
const lhHrs = (a, b) => {
  const km = a && b ? kmBetween(a, b) : 0
  return km ? +(1 + km / 45).toFixed(1) : null
}

// trips plus the planning data (bags waiting, vehicles, drivers, hubs, schedules)
function useTripsPlan() {
  const a = useLive(transportApi.trips)
  const b = useLive(transportApi.planData)
  const reload = useCallback(() => Promise.all([a.load(), b.load()]), [a, b])
  return { d: a.d, p: b.d, err: a.err || b.err, load: reload, ready: Boolean(a.d && b.d) }
}
// the first stop of a trip with no arrival recorded yet (multi-stop trips arrive hub by hub)
const nextStop = (t) => t.to.find((x) => !t.receipt?.hubs?.includes(x.id))
const lookup = (p) => ({
  wh: new Map(p.warehouses.map((w) => [w.id, w])),
  hub: new Map(p.hubs.map((h) => [h.id, h])),
})

/* ---------- Trip creation ---------- */
export function LiveTripCreation({ readOnly }) {
  const { p, err, load, ready } = useTripsPlan()
  const navigate = useNavigate()
  const [n, setN] = useState({ fc: '', ids: [], veh: '', drv: '', dep: '' })
  const { busy, go } = useStep(load)
  const title = 'Trip creation'
  const sub = 'Build a trip from sealed bags: vehicle, driver, origin, destination and planned stops. Capacity, availability and statutory checks must pass before the trip is created.'
  if (!ready) return <Waiting title={title} sub={sub} err={err} load={load} />
  const { wh, hub } = lookup(p)
  const fcs = [...new Set(p.bags.map((b) => b.warehouseId))].filter((id) => wh.has(id))
  const fc = fcs.includes(+n.fc) ? +n.fc : fcs[0] || 0
  const W0 = wh.get(fc)
  const L = p.bags.filter((b) => b.warehouseId === fc)
  const sel = L.filter((b) => n.ids.includes(b.bagNo))
  const wt = sumKg(sel)
  const dests = [...new Set(sel.map((b) => b.hubId))].map((id) => hub.get(id)).filter(Boolean)
    .sort((a, b) => (kmBetween(W0?.at, a.at) || 1e9) - (kmBetween(W0?.at, b.at) || 1e9))
  const home = (v) => v.warehouseId === fc
  const V2 = p.vehicles.slice().sort((a, b) => (home(a) ? 0 : 1) - (home(b) ? 0 : 1) || (a.capKg || 0) - (b.capKg || 0))
  const fv = V2.find((v) => v.no === n.veh)
  const dv = p.drivers.find((x) => x.name === n.drv)
  const feeder = dests.length > 0 && dests.every((h) => low(h.city) === low(W0?.city))
  const chk = [
    ['Bags selected', sel.length > 0, sel.length ? `${plural(sel.length, 'bag')} · ${wt.toFixed(0)} kg` : 'Pick at least one sealed bag'],
    ['Vehicle capacity', !!fv && wt <= (fv.capKg || 0), fv ? `${wt.toFixed(0)} of ${fmtN(fv.capKg || 0)} kg` : 'Choose a vehicle'],
    ['Vehicle available', !!fv && !fv.busy, fv ? (fv.busy ? `On ${fv.busy}` : 'Active') : '—'],
    ['Driver available', !!dv && !dv.busy, dv ? (dv.busy ? `On ${dv.busy}` : 'Free') : 'Choose a driver'],
  ]
  const ok = chk.every((c) => c[1])
  const set = (k) => (e) => setN({ ...n, [k]: e.target.value, ...(k === 'fc' ? { ids: [] } : {}) })
  const tog = (id) => (e) => setN({ ...n, ids: e.target.checked ? [...n.ids, id] : n.ids.filter((x) => x !== id) })
  const create = async () => {
    if (!ok) return
    const [hh, mm] = (n.dep || hhmm(Date.now() + H)).split(':').map(Number)
    let etd = new Date(new Date().setHours(hh, mm, 0, 0)).getTime()
    if (etd < Date.now()) etd += 864e5
    const r = await go(() => transportApi.plan({
      warehouseId: fc, hubIds: dests.map((h) => h.id), bagNos: sel.map((b) => b.bagNo), vehicleNumber: fv.no, vehicleType: fv.type,
      driverName: dv.name, driverPhone: dv.phone, etd: new Date(etd).toISOString(), tripType: dests.length > 1 ? 'Multi-stop' : feeder ? 'Single' : 'Intercity',
    }), (x) => `${x.trip} created: ${x.vehicle} with ${x.driver || dv.name}, ${plural(x.bags, 'bag')}, ${plural(x.stops, 'stop')}`)
    if (r) navigate('/transport-management/trip-monitoring')
  }

  return (
    <>
      <PageHead title={title} sub={sub} />
      {fcs.length ? (
        <Grid>
          <Card title="Bags at origin">
            <Frm>
              <Fld label="Origin"><select className={inputCls} value={fc} onChange={set('fc')}>{fcs.map((f) => <option key={f} value={f}>{wh.get(f).name}</option>)}</select></Fld>
            </Frm>
            <HT cols={['', 'Bag', 'Destination', 'Weight#']}>
              {L.map((b) => (
                <tr key={b.bagNo}>
                  <Td><input type="checkbox" className="size-5" checked={n.ids.includes(b.bagNo)} onChange={tog(b.bagNo)} disabled={readOnly} aria-label={`Select ${b.bagNo}`} /></Td>
                  <Td className="font-mono">{b.bagNo}</Td><Td>{hub.get(b.hubId)?.name ?? '—'}</Td><Td num>{b.kg} kg</Td>
                </tr>
              ))}
            </HT>
          </Card>
          <Card title="Trip details">
            <Frm>
              <Fld label="Vehicle">
                <select className={inputCls} value={n.veh} onChange={set('veh')} disabled={readOnly}>
                  <option value="">Select</option>
                  {V2.map((v) => (
                    <option key={v.no} value={v.no} disabled={!!v.busy}>
                      {v.no} · {v.type} · {fmtN(v.capKg || 0)} kg{v.busy ? ' · on a trip' : !home(v) ? ' · other city' : ''}
                    </option>
                  ))}
                </select>
              </Fld>
              <Fld label="Driver">
                <select className={inputCls} value={n.drv} onChange={set('drv')} disabled={readOnly}>
                  <option value="">Select</option>
                  {p.drivers.map((x) => <option key={x.name} value={x.name} disabled={!!x.busy}>{x.name}{x.busy ? ` · on ${x.busy}` : ''}</option>)}
                </select>
              </Fld>
              <Fld label="Planned departure"><input type="time" className={inputCls} value={n.dep || hhmm(Date.now() + H)} onChange={set('dep')} disabled={readOnly} /></Fld>
            </Frm>
            <KV rows={[
              ['Origin', W0?.name || '—'],
              ['Destination', dests.length ? dests.at(-1).name : '—'],
              ['Planned stops', dests.length ? dests.map((h, i) => <div key={h.id}>{i + 1}. {h.name}</div>) : '—'],
              ['Suggested vehicle', sel.length ? vSug(p.types, wt, feeder) : '—'],
            ]} />
            <Checks rows={chk} />
            {!readOnly && <Button variant="primary" disabled={!ok || busy} onClick={create}>Create trip</Button>}
          </Card>
        </Grid>
      ) : <Empty>No sealed bags are waiting for a vehicle in this scope</Empty>}
    </>
  )
}

/* ---------- Trip management ---------- */
const TYPES = ['Single', 'Round', 'Multi-stop', 'Intercity']
const CAP = {
  Single: 'One origin to one destination, one way.',
  Round: 'Out to a destination and back to origin, carrying returns on the way back.',
  'Multi-stop': 'One origin, several destinations in order.',
  Intercity: 'Gateway to gateway in another city.',
}
export function LiveTripManagement({ readOnly }) {
  const { d, p, err, load, ready } = useTripsPlan()
  const lm = useLive(transportApi.lastMile)
  const [s, setS] = useState({ type: 'Single', ids: [] })
  const { busy, go, toast } = useStep(load)
  const title = 'Trip management'
  const sub = 'Single, round, multi-stop and intercity trips. Build a trip from sealed bags waiting for a vehicle.'
  if (!ready) return <Waiting title={title} sub={sub} err={err} load={load} />
  const { wh, hub } = lookup(p)
  const W = p.bags.filter((b) => wh.has(b.warehouseId))
  const sel = W.filter((b) => s.ids.includes(b.bagNo))
  const wt = sumKg(sel)
  const dests = [...new Set(sel.map((b) => b.hubId))]
  const fcs = new Set(sel.map((b) => b.warehouseId))
  const w0 = wh.get(sel[0]?.warehouseId)
  const feeder = dests.length > 0 && dests.every((id) => low(hub.get(id)?.city) === low(w0?.city))
  const tog = (id) => (e) => setS({ ...s, ids: e.target.checked ? [...s.ids, id] : s.ids.filter((x) => x !== id) })
  const create = async () => {
    if (!sel.length) return
    if (fcs.size > 1) return toast('Pick bags from one warehouse', true)
    const r = await go(() => transportApi.plan({ warehouseId: sel[0].warehouseId, hubIds: dests, bagNos: sel.map((b) => b.bagNo), tripType: s.type }),
      (x) => `${x.trip}: ${s.type.toLowerCase()} trip · ${dests.map((id) => hub.get(id)?.name ?? id).join(' → ')}`)
    if (r) setS({ ...s, ids: [] })
  }
  const runs = (lm.d?.sheets || []).filter((x) => x.st === 'Open').length

  return (
    <>
      <PageHead title={title} sub={sub} />
      <Kpis items={[...TYPES.map((x) => ({ v: d.trips.filter((t) => tType(t) === x).length, l: `${x} trips` })), { v: runs, l: 'Multi-stop rider runs' }]} />
      <Card title="Plan a trip">
        <Frm>
          <label className="flex flex-col gap-1 text-[13.5px] text-muted"><span>Trip type</span>
            <select className={inputCls} value={s.type} onChange={(e) => setS({ ...s, type: e.target.value })}>{TYPES.map((x) => <option key={x}>{x}</option>)}</select>
          </label>
        </Frm>
        <p className="mb-2 text-[13.5px] text-muted">{CAP[s.type]}</p>
        <HT cols={['', 'Bag', 'From', 'To', 'Weight#']}>
          {W.map((b) => (
            <tr key={b.bagNo}>
              <Td><input type="checkbox" className="size-5" checked={s.ids.includes(b.bagNo)} onChange={tog(b.bagNo)} disabled={readOnly || (sel.length > 0 && !fcs.has(b.warehouseId))} aria-label={`Select ${b.bagNo}`} /></Td>
              <Td className="font-mono">{b.bagNo}</Td><Td>{wh.get(b.warehouseId)?.code || wh.get(b.warehouseId)?.name}</Td><Td>{hub.get(b.hubId)?.name ?? '—'}</Td><Td num>{b.kg} kg</Td>
            </tr>
          ))}
        </HT>
        {sel.length > 0 && <p className="my-2.5">{plural(sel.length, 'bag')} · {wt.toFixed(0)} kg · {plural(dests.length, 'destination')} · suggested {vSug(p.types, wt, feeder)}</p>}
        {!readOnly && <Button variant="yellow" disabled={!sel.length || busy} onClick={create}>Create {s.type.toLowerCase()} trip</Button>}
        {fcs.size > 1 && <p className="mt-2 text-[14px] font-semibold text-accent">Bags must leave from the same warehouse.</p>}
      </Card>
      <Card title="Trips">
        <HT cols={['Trip', 'Type', 'Route', 'Vehicle', 'Status']}>
          {d.trips.slice(0, 30).map((t) => (
            <tr key={t.no}>
              <Td className="font-mono">{t.no}</Td>
              <Td><Chip>{tType(t)}</Chip></Td>
              <Td>{t.from.name} → {t.to.map((h) => h.name).join(' → ') || '—'}{tType(t) === 'Round' ? ' → back' : ''}</Td>
              <Td>{t.vehicle.no || '—'}<br /><small className="text-muted">{t.vehicle.type}</small></Td>
              <Td>{t.st}</Td>
            </tr>
          ))}
        </HT>
      </Card>
    </>
  )
}

/* ---------- Line-haul & feeder trips ---------- */
export function LiveLineHaulTrips({ readOnly }) {
  const { d, p, err, load, ready } = useTripsPlan()
  const { user } = useAuth()
  const navigate = useNavigate()
  const canHub = useCanEdit('hub-operations') // arrival is recorded by Hub operations receiving
  const can = (a) => !readOnly && !stnBlocked(user?.role, a) && (a !== 'arr' || canHub) // station-level roles do not plan, depart or arrive line-haul trips
  const [plan, setPlan] = useState(null)
  const [arr, setArr] = useState(null)
  const [mErr, setErr] = useState('')
  const [saving, setSaving] = useState(false) // plan / arrival on the way: a second click sends nothing
  const { busy, go } = useStep(load)
  const title = 'Line-haul & feeder trips'
  const sub = 'Plan vehicles for closed manifests, seal the truck, and track it gateway to gateway. Arrival requires a seal check before shipments move to station inbound.'
  if (!ready) return <Waiting title={title} sub={sub} err={err} load={load} />
  const { wh, hub } = lookup(p)
  // artifact laneKey: feeder runs by warehouse and station, line-haul by origin city and destination
  const g = {}
  p.bags.filter((b) => wh.has(b.warehouseId)).forEach((b) => {
    const f = low(wh.get(b.warehouseId).city) === low(hub.get(b.hubId)?.city) ? 'F' : 'L'
    ;(g[`${f}|${b.warehouseId}|${b.hubId}`] ??= []).push(b)
  })
  const openPlan = (k) => {
    const [f, w] = k.split('|')
    const v = p.vehicles.find((x) => !x.busy && x.warehouseId === +w && (f === 'F' ? FEEDER_VT : LH_VT).includes(x.type))
    setErr('')
    setPlan({ k, f, veh: v?.no || '', vt: v?.type || (f === 'F' ? FEEDER_VT : LH_VT)[0], drv: v?.driver || '', ph: v?.phone || '' })
  }
  const planGo = async () => {
    if (saving) return
    const [, w, h] = plan.k.split('|')
    const veh = plan.veh.trim()
    // a driver only goes with a named vehicle: a blank vehicle is picked by the server with its own driver
    if (!veh && plan.drv.trim()) return setErr('Enter a valid vehicle number (e.g. KA01AB1234)')
    setSaving(true)
    try {
      const r = await transportApi.plan({ warehouseId: +w, hubIds: [+h], vehicleNumber: veh, vehicleType: plan.vt, driverName: plan.drv, driverPhone: plan.ph, tripType: plan.f === 'F' ? 'Single' : 'Intercity' })
      setPlan(null)
      await go(async () => r, `Trip ${r.trip} planned`)
    } catch (e) { setErr(e.message || 'Could not save') } finally { setSaving(false) }
  }
  const arrGo = async () => {
    if (saving) return
    const t = arr.t
    const s = arr.s.trim().toUpperCase()
    if (!s) return setErr('Scan or type the seal number')
    const h = nextStop(t)
    if (!h) return setArr(null)
    setSaving(true)
    try {
      const r = await receivingApi.arrive(t.no, h.id, { seal: s, confirm: !!arr.w })
      setArr(null)
      await go(async () => true, r?.vehicleSealOk === false ? `${t.no} arrived with seal exception` : `${t.no} arrived, seal intact`)
    } catch (e) {
      if (e.status === 409 && e.data?.needsConfirm) {
        setArr({ ...arr, w: 1 })
        return setErr(e.message)
      }
      setErr(e.message || 'Could not save')
    } finally {
      setSaving(false)
    }
  }
  const set = (k) => (e) => setPlan({ ...plan, [k]: e.target.value })
  const nPlan = plan ? g[plan.k]?.length || 0 : 0

  return (
    <>
      <PageHead title={title} sub={sub} />
      <Card title="Manifests waiting for a vehicle">
        {Object.keys(g).length ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-2.5">
            {Object.entries(g).map(([k, bs]) => {
              const [f, w, h] = k.split('|')
              const W0 = wh.get(+w)
              return (
                <div key={k} className="rounded-lg border border-line bg-white p-3">
                  <h3 className="font-display text-[15.5px] font-bold">{f === 'F' ? `Feeder · ${W0.code || W0.name} → ${hub.get(+h)?.name ?? h}` : `${W0.city || W0.name} → ${hub.get(+h)?.name ?? h} line-haul`}</h3>
                  <p className="my-1.5 text-[13.5px] text-muted">{plural(bs.length, 'bag')} · {bs.reduce((x, b) => x + (b.shipments || 0), 0)} shipments · {sumKg(bs).toFixed(1)} kg</p>
                  {can('planTrip') && <Button small variant="primary" onClick={() => openPlan(k)}>Plan vehicle</Button>}
                </div>
              )
            })}
          </div>
        ) : <Empty>All manifests have a vehicle.</Empty>}
      </Card>
      <Card title="Trips">
        <Table cols={['Trip', 'Lane', 'Vehicle', 'Driver', 'Seal', 'Load#', 'Progress', 'Status', '']}>
          {d.trips.map((t) => {
            const pc = t.st === 'Arrived' ? 100 : t.st === 'Planned' || !t.eta ? 0 : Math.min(95, Math.max(3, ((Date.now() - ms(t.dep)) / (ms(t.eta) - ms(t.dep))) * 100))
            return (
              <tr key={t.no}>
                <Td className="font-mono">{t.no}<br /><small className="font-sans text-muted">{t.kind}</small></Td>
                <Td>{t.from.code || t.from.name} → {hubsOf(t)}</Td>
                <Td><span className="font-mono">{t.vehicle.no || '—'}</span><br /><small className="text-muted">{t.vehicle.type}</small></Td>
                <Td>{t.driver || '—'}<br /><small className="text-muted">{t.driverPhone}</small></Td>
                <Td className="font-mono">{t.seal || '—'}{t.receipt?.sealOk === false && <><br /><Badge tone="r">Seal exception</Badge></>}</Td>
                <Td num>{t.shipments} shp<br /><small className="text-muted">{t.bags.filter((b) => !b.loose).length} bags</small></Td>
                <Td className="min-w-[120px]"><PBar p={pc} /><small className="text-muted">{t.st === 'Arrived' ? `Arrived ${fT(ms(t.arr))}` : t.st === 'Departed' ? (t.eta ? `ETA ${fT(ms(t.eta))}` : '—') : `ETD ${fT(ms(t.etd))}`}</small></Td>
                <Td><Badge tone={t.st === 'Arrived' ? 'g' : t.st === 'Departed' ? 'b' : 'y'}>{t.st}</Badge></Td>
                <Td className="whitespace-nowrap">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {/* gate out (seal, odometer, approval) is the Outbound dispatch step */}
                    {can('dep') && t.st === 'Planned' && <Button small variant="primary" onClick={() => navigate('/outbound-dispatch/dispatch-execution')}>Depart</Button>}
                    {can('arr') && t.st === 'Departed' && nextStop(t) && <Button small variant="yellow" onClick={() => { setErr(''); setArr({ t, s: '' }) }}>Arrive</Button>}
                  </div>
                </Td>
              </tr>
            )
          })}
        </Table>
      </Card>

      {plan && (
        <Modal title="Plan vehicle" onClose={() => setPlan(null)} footer={<><Button onClick={() => setPlan(null)}>Cancel</Button><Button variant="primary" disabled={busy || saving} onClick={planGo}>Create trip</Button></>}>
          <p className="mb-2">{plan.f === 'F' ? 'Same-city feeder run' : 'Line-haul'} for {plural(nPlan, 'bag')}.</p>
          <Frm>
            <Fld label="Vehicle number"><input className={inputCls} value={plan.veh} onChange={set('veh')} /></Fld>
            <Fld label="Vehicle type"><select className={inputCls} value={plan.vt} onChange={set('vt')}>{(plan.f === 'F' ? FEEDER_VT : LH_VT).map((v) => <option key={v}>{v}</option>)}</select></Fld>
            <Fld label="Driver"><input className={inputCls} value={plan.drv} onChange={set('drv')} /></Fld>
            <Fld label="Driver phone"><input className={inputCls} value={plan.ph} onChange={set('ph')} /></Fld>
          </Frm>
          <MErr>{mErr}</MErr>
        </Modal>
      )}
      {arr && (
        <Modal title={`Arrival · ${arr.t.no}`} onClose={() => setArr(null)} footer={<><Button onClick={() => setArr(null)}>Cancel</Button><Button variant="primary" disabled={busy || saving} onClick={arrGo}>Record arrival</Button></>}>
          <p className="mb-2">{arr.t.vehicle.no} from {arr.t.from.name} with {plural(arr.t.bags.filter((b) => !b.loose).length, 'bag')}. Scan the vehicle seal before unloading.</p>
          <Fld label={<>Seal scanned <em>expected {arr.t.seal || '—'}</em></>}>
            <input className={inputCls} value={arr.s} onChange={(e) => setArr({ ...arr, s: e.target.value, w: 0 })} placeholder={arr.t.seal} autoFocus />
          </Fld>
          <MErr>{mErr}</MErr>
        </Modal>
      )}
    </>
  )
}

/* ---------- Trip closure ---------- */
const formOf = (t) => {
  const e = expEst(t)
  return {
    no: t.no, km: Math.round(planKm(t)), fuel: Math.round(e.fuel), toll: Math.round(e.toll), oth: Math.round(e.park + e.allow + e.frt),
    pou: { seal: t.receipt && t.receipt.sealOk !== false ? 1 : 0, bags: t.receipt?.closed ? 1 : 0 },
  }
}
export function LiveTripClosure({ readOnly }) {
  const { d, err, load } = useLive(transportApi.trips)
  const [tcl, setTcl] = useState('')
  const [f, setF] = useState(null)
  const { busy, go } = useStep(load)
  const title = 'Trip closure'
  const sub = 'Close each arrived trip with actual distance, fuel, tolls and expenses, plus proof of unloading. Closed trips feed expense approval and vehicle costing.'
  if (!d) return <Waiting title={title} sub={sub} err={err} load={load} />
  const A2 = d.trips.filter((t) => t.st === 'Arrived')
  const open = A2.filter((t) => !t.closure).slice(0, 20)
  const done = A2.filter((t) => t.closure).slice(0, 15)
  const t = open.find((x) => x.no === tcl) || open[0]
  const c = t ? (f && f.no === t.no ? f : formOf(t)) : null
  const set = (k) => (e) => setF({ ...c, [k]: Math.max(0, +e.target.value || 0) })
  const setP = (k) => (e) => setF({ ...c, pou: { ...c.pou, [k]: e.target.checked ? 1 : 0 } })
  const close = async () => {
    const e = expEst(t)
    const r = await go(() => transportApi.close(t.no, {
      actualKm: c.km, fuel: c.fuel, toll: c.toll, other: c.oth, allowance: Math.round(e.allow), freight: Math.round(e.frt),
      proof: Object.fromEntries(POU.map(([k]) => [k, !!c.pou[k]])),
    }), `${t.no} closed · expenses sent for approval`)
    if (r) setF(null)
  }

  let form = null
  if (t) {
    const e = expEst(t)
    const pk = Math.round(planKm(t))
    const okP = POU.every(([k]) => c.pou[k])
    const fld = (k, l) => <label className="flex flex-col gap-1 text-[13.5px] text-muted"><span>{l}</span><input type="number" min="0" className={inputCls} value={c[k]} onChange={set(k)} disabled={readOnly} /></label>
    form = (
      <Card title={`Close ${t.no}`}>
        <KV rows={[['Route', `${t.from.name} → ${hubsOf(t)}`], ['Vehicle and driver', `${t.vehicle.no || '—'} · ${t.vehicle.type || '—'} · ${t.driver || '—'}`], ['Arrived', fT(ms(t.arr))], ['Planned distance', pk ? `${pk} km` : '—']]} />
        <Frm>
          {fld('km', 'Actual distance (km)')}
          {fld('fuel', 'Fuel (₹)')}
          {fld('toll', 'Tolls (₹)')}
          {fld('oth', 'Other expenses: parking, allowance, freight (₹)')}
        </Frm>
        <p className="mt-2 text-[13.5px] text-muted">
          Distance {pk && c.km > pk * 1.1 ? <span className="font-semibold text-accent">{Math.round((c.km / pk - 1) * 100)}% over plan, needs a reason in route deviation</span> : 'within 10% of plan'} · total cost {inr(c.fuel + c.toll + c.oth)} against estimate {inr(Math.round(e.tot))}
        </p>
        <h3 className="mb-1.5 mt-3 font-display text-[16px] font-bold">Proof of unloading</h3>
        {POU.map(([k, l]) => (
          <label key={k} className="flex items-center gap-2 py-1 text-[14.5px]">
            <input type="checkbox" className="size-5" checked={!!c.pou[k]} disabled={readOnly || (['seal', 'bags'].includes(k) && !!formOf(t).pou[k])} onChange={setP(k)} /> {l}
            {k === 'seal' && t.receipt?.sealOk === false && <span className="font-semibold text-accent">(seal exception recorded)</span>}
          </label>
        ))}
        {!readOnly && <Button variant="primary" className="mt-2.5" disabled={!(okP && c.km > 0) || busy} onClick={close}>Close trip</Button>}
      </Card>
    )
  }

  return (
    <>
      <PageHead title={title} sub={sub} />
      <Kpis items={[
        { v: open.length, l: 'Arrived, to close' },
        { v: done.length, l: 'Closed' },
        { v: done.filter((x) => planKm(x) && x.closure.km > Math.round(planKm(x)) * 1.1).length, l: 'Over planned distance', tone: 'r' },
      ]} />
      {open.length ? (
        <Grid>
          <Card title="Arrived trips">
            <HT cols={['Trip', 'Route', 'Arrived', '']}>
              {open.map((x) => (
                <tr key={x.no} className={x === t ? '[&>td]:bg-[#fff2bd]' : ''}>
                  <Td className="font-mono">{x.no}</Td>
                  <Td><small>{x.from.name} → {hubsOf(x)}</small></Td>
                  <Td>{fT(ms(x.arr))}</Td>
                  <Td>{!readOnly && <Button small onClick={() => { setTcl(x.no); setF(null) }}>Close</Button>}</Td>
                </tr>
              ))}
            </HT>
          </Card>
          {form}
        </Grid>
      ) : <Empty>Every arrived trip is closed</Empty>}
      <Card title="Closed trips">
        {done.length ? (
          <HT cols={['Trip', 'Distance#', 'Fuel#', 'Tolls#', 'Other#', 'Total#', 'Proof of unloading', 'Closed by']}>
            {done.map((x) => {
              const k = x.closure
              return (
                <tr key={x.no}>
                  <Td className="font-mono">{x.no}</Td><Td num>{k.km} km</Td><Td num>{inr(k.fuel)}</Td><Td num>{inr(k.toll)}</Td><Td num>{inr(k.other)}</Td>
                  <Td num><b>{inr(k.fuel + k.toll + k.other)}</b></Td><Td><span className="text-ok">Complete</span></Td>
                  <Td>{k.by}<br /><small className="text-muted">{fT(ms(k.at))}</small></Td>
                </tr>
              )
            })}
          </HT>
        ) : <Empty>No trips closed yet</Empty>}
      </Card>
    </>
  )
}

/* ---------- Trip expenses ---------- */
const KS = ['fuel', 'toll', 'park', 'allow', 'frt']
const actualOf = (x) => (x ? { fuel: x.fuel, toll: x.toll, park: x.parking, allow: x.allowance, frt: x.freight, st: x.st } : null)
export function LiveTripExpenses({ readOnly }) {
  const { d, err, load } = useLive(transportApi.trips)
  const { busy, go } = useStep(load)
  const title = 'Trip expense management'
  const sub = 'Fuel, tolls, parking and driver allowances for every trip: estimate at planning, actuals with receipts, then approval.'
  if (!d) return <Waiting title={title} sub={sub} err={err} load={load} />
  // expenses waiting for approval always listed (first), then the latest trips
  const due = d.trips.filter((t) => t.expense?.st === 'submitted')
  const E = [...due, ...d.trips.filter((t) => !due.includes(t)).slice(0, Math.max(0, 30 - due.length))].map((t) => [t, expEst(t), actualOf(t.expense)])
  const sum = (k) => E.reduce((a, [, e, x]) => a + ((x && x[k]) ?? e[k]), 0)

  return (
    <>
      <PageHead title={title} sub={sub} />
      <Kpis items={[
        { v: inr(sum('fuel')), l: 'Fuel' },
        { v: inr(sum('toll')), l: 'Tolls' },
        { v: inr(sum('park')), l: 'Parking' },
        { v: inr(sum('allow')), l: 'Allowances' },
        { v: inr(sum('frt')), l: 'Rail and air freight' },
      ]} />
      <Card title="Trips">
        <Sub>Fuel at ₹{DIESEL}/litre by vehicle mileage, tolls by axle class, ₹150 parking per stop, ₹650 driver allowance per day. Approved totals go to finance.</Sub>
        <HT cols={['Trip', 'Vehicle', 'Fuel#', 'Tolls#', 'Parking#', 'Allowance#', 'Total#', 'Status', '']}>
          {E.map(([t, e, x]) => {
            const v = (k) => (x ? x[k] : e[k])
            const tot = KS.reduce((a, k) => a + v(k), 0)
            const over = x && tot > e.tot * 1.1
            return (
              <tr key={t.no} className={over ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td className="font-mono">{t.no}<br /><small className="font-sans text-muted">{tType(t)} · {t.km ? `${fmtN(t.km)} km` : '—'}</small></Td>
                <Td>{t.vehicle.type || '—'}</Td>
                <Td num>{inr(v('fuel'))}</Td><Td num>{inr(v('toll'))}</Td><Td num>{inr(v('park'))}</Td><Td num>{inr(v('allow'))}</Td>
                <Td num><b>{inr(tot)}</b>{x && <><br /><small className="text-muted">est. {inr(e.tot)}</small></>}</Td>
                <Td>{!x ? <Badge>Estimate</Badge> : x.st === 'approved' ? <Badge tone="g">Approved</Badge> : <Badge tone={over ? 'r' : 'y'}>{over ? 'Over 10%' : 'Submitted'}</Badge>}</Td>
                <Td>
                  {/* actuals come with the trip closure (distance, fuel, tolls, proof of unloading) */}
                  {!readOnly && t.st === 'Arrived' && !x && <Link to="/transport-management/trip-closure" className={lk}>Add actuals</Link>}
                  {!readOnly && x && x.st === 'submitted' && <Button small variant="primary" disabled={busy} onClick={() => go(() => transportApi.approveExpense(t.no), `${t.no} approved`)}>Approve</Button>}
                </Td>
              </tr>
            )
          })}
        </HT>
      </Card>
    </>
  )
}

/* ---------- Transport scheduling ---------- */
export function LiveTransportScheduling({ readOnly }) {
  const { d: p, err, load } = useLive(transportApi.planData)
  const [f, setF] = useState(null)
  const { busy, go, toast } = useStep(load)
  const title = 'Transport scheduling'
  const sub = "Recurring line-haul routes with fixed departure days and times. Generate today's trips from waiting freight."
  if (!p) return <Waiting title={title} sub={sub} err={err} load={load} />
  const { wh, hub } = lookup(p)
  const ff = f || { from: p.warehouses[0]?.id || '', to: p.hubs[0]?.id || '', dep: '22:00', vt: LH_VT[0] }
  const L = p.schedules
  const today = new Date().getDay()
  const gen = () => go(() => transportApi.generate(), (r) => {
    if (r.failed?.length) setTimeout(() => toast(`${r.failed[0].code}: ${r.failed[0].why}`, true), 50)
    return `${plural(r.n, 'scheduled trip')} created · ${r.skip} skipped with no freight`
  })
  const add = () => go(() => transportApi.addSchedule({ warehouseId: +ff.from, hubId: +ff.to, departAt: ff.dep, vehicleType: ff.vt }), 'Schedule added')
  const tog = (s) => go(() => transportApi.toggleSchedule(s.code, !s.active))

  return (
    <>
      <PageHead title={title} sub={sub} actions={!readOnly && <Button variant="yellow" disabled={busy} onClick={gen}>Generate today&apos;s trips</Button>} />
      <Card title={`${L.length} schedules`}>
        <HT cols={['Route', 'Days', 'Departs', 'Vehicle', 'Transit', 'Next departure', 'Active', '']}>
          {L.map((s) => {
            const hrs = lhHrs(wh.get(s.warehouseId)?.at, hub.get(s.hubId)?.at)
            return (
              <tr key={s.code} className={s.active ? '' : '[&>td]:bg-[#fde8ea]'}>
                <Td><b>{s.from?.name ?? '—'} → {s.to?.name ?? '—'}</b><br /><small className="font-mono text-muted">{s.code}</small></Td>
                <Td>{s.days.length === 7 ? 'Daily' : s.days.map((x) => DOW[x]).join(', ')}</Td>
                <Td>{s.departAt}</Td><Td>{s.vehicleType}</Td><Td>{hrs ? `${hrs} h` : '—'}</Td>
                <Td>{s.active ? fT(nextDep(s)) : '—'}{s.active && s.days.includes(today) && <> <Chip>Today</Chip></>}</Td>
                <Td>{s.active ? <Badge tone="g">On</Badge> : <Badge>Paused</Badge>}</Td>
                <Td>{!readOnly && <Button small disabled={busy} onClick={() => tog(s)}>{s.active ? 'Pause' : 'Resume'}</Button>}</Td>
              </tr>
            )
          })}
        </HT>
      </Card>
      <Card title="Add a schedule">
        <Frm>
          <Fld label="From"><select className={inputCls} value={ff.from} onChange={(e) => setF({ ...ff, from: e.target.value })} disabled={readOnly}>{p.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></Fld>
          <Fld label="To"><select className={inputCls} value={ff.to} onChange={(e) => setF({ ...ff, to: e.target.value })} disabled={readOnly}>{p.hubs.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></Fld>
          <Fld label="Departs"><input type="time" className={inputCls} value={ff.dep} onChange={(e) => setF({ ...ff, dep: e.target.value })} disabled={readOnly} /></Fld>
          <Fld label="Vehicle"><select className={inputCls} value={ff.vt} onChange={(e) => setF({ ...ff, vt: e.target.value })} disabled={readOnly}>{LH_VT.map((v) => <option key={v}>{v}</option>)}</select></Fld>
        </Frm>
        <p className="mb-2.5 text-[13.5px] text-muted">Runs daily. Edit days after creating.</p>
        {!readOnly && <Button variant="primary" disabled={busy || !ff.from || !ff.to} onClick={add}>Add schedule</Button>}
      </Card>
    </>
  )
}

/* ---------- Driver relay ---------- */
const relayDue = (t) => t.st === 'Departed' && !t.plan?.relay?.doneAt && t.dep && Date.now() > ms(t.dep) + (t.hrs / 2) * H
export function LiveDriverRelay({ readOnly }) {
  const { d, p, err, load, ready } = useTripsPlan()
  const [dlg, setDlg] = useState(null)
  const [mErr, setErr] = useState('')
  const { busy, go } = useStep(load)
  const title = 'Driver relay management'
  const sub = 'Trips longer than 10 hours of driving change drivers at a relay hub so no driver exceeds the limit.'
  if (!ready) return <Waiting title={title} sub={sub} err={err} load={load} />
  const T = d.trips.filter((t) => t.kind === 'Line-haul' && t.st !== 'Arrived' && (t.hrs || 0) > 10 && !['Rail', 'Air'].includes(t.plan?.mode))
  const done = (t) => t.plan?.relay?.doneAt
  const leg1 = (t) => (done(t) ? t.plan.relay.from : t.driver)
  const ok = async () => {
    const t = dlg.t
    if (!dlg.drv) return setErr('Choose a driver')
    setErr('')
    const r = dlg.now
      ? await go(() => transportApi.relayDone(t.no, dlg.drv), (x) => `${t.no}: ${x.from} handed over to ${x.driver} at ${x.hub}`)
      : await go(() => transportApi.relayPlan(t.no, dlg.drv), (x) => `Relay at ${x.hub} · ${x.driver}`)
    if (r) setDlg(null)
  }
  const doIt = (t) => {
    if (t.plan?.relay?.driver) return go(() => transportApi.relayDone(t.no), (x) => `${t.no}: ${x.from} handed over to ${x.driver} at ${x.hub}`)
    setErr('')
    setDlg({ t, drv: '', now: 1 })
  }

  return (
    <>
      <PageHead title={title} sub={sub} />
      <Kpis items={[
        { v: T.length, l: 'Trips needing a relay' },
        { v: T.filter(done).length, l: 'Driver changed' },
        { v: T.filter(relayDue).length, l: 'Relay overdue', tone: 'r' },
      ]} />
      <Card title="Long-distance trips">
        <HT cols={['Trip', 'Lane', 'Hours#', 'Relay hub', 'Leg 1 driver', 'Leg 2 driver', 'Status', '']}>
          {T.map((t) => {
            const rl = t.plan?.relay
            const due = relayDue(t)
            return (
              <tr key={t.no} className={due ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td className="font-mono">{t.no}</Td>
                <Td>{t.from.name} → {hubsOf(t)}</Td>
                <Td num>{t.hrs}</Td>
                <Td>{rl?.hub || t.relayHub?.name || '—'}</Td>
                <Td>{leg1(t) || '—'}</Td>
                <Td>{rl?.driver || <small className="text-muted">Not planned</small>}</Td>
                <Td>{done(t) ? <Badge tone="g">Changed {fT(ms(rl.doneAt)).split(', ')[1] ?? fT(ms(rl.doneAt))}</Badge> : due ? <Badge tone="r">Due now</Badge> : t.st === 'Planned' ? 'Loading' : 'On leg 1'}</Td>
                <Td>
                  <div className="flex flex-wrap gap-1.5">
                    {!readOnly && !rl?.driver && <Button small disabled={busy} onClick={() => { setErr(''); setDlg({ t, drv: '' }) }}>Plan relay</Button>}
                    {!readOnly && t.st === 'Departed' && !done(t) && <Button small variant="primary" disabled={busy} onClick={() => doIt(t)}>Record driver change</Button>}
                  </div>
                </Td>
              </tr>
            )
          })}
        </HT>
      </Card>
      {dlg && (
        <Modal title={dlg.now ? 'Record driver change' : 'Plan relay'} onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" disabled={busy} onClick={ok}>{dlg.now ? 'Record driver change' : 'Plan relay'}</Button></>}>
          <Frm>
            <Fld label="Driver">
              <select className={inputCls} value={dlg.drv} onChange={(e) => setDlg({ ...dlg, drv: e.target.value })}>
                <option value="">Select</option>
                {p.drivers.filter((x) => low(x.name) !== low(dlg.t.driver)).map((x) => <option key={x.name} value={x.name} disabled={!!x.busy}>{x.name}{x.busy ? ` · on ${x.busy}` : ''}</option>)}
              </select>
            </Fld>
          </Frm>
          <MErr>{mErr}</MErr>
        </Modal>
      )}
    </>
  )
}

/* ---------- Backhaul ---------- */
export function LiveBackhaul({ readOnly }) {
  const a = useLive(transportApi.trips)
  const b = useLive(transportApi.backhaul)
  const reload = useCallback(() => Promise.all([a.load(), b.load()]), [a, b])
  const { busy, go } = useStep(reload)
  const title = 'Backhaul management'
  const sub = 'Vehicles that finished a line-haul trip and would otherwise drive back empty, matched with freight going their way.'
  if (!a.d || !b.d) return <Waiting title={title} sub={sub} err={a.err || b.err} load={reload} />
  const C = b.d.candidates

  return (
    <>
      <PageHead title={title} sub={sub} />
      <Kpis items={[
        { v: C.length, l: 'Vehicles returning' },
        { v: C.filter((c) => c.bags.length).length, l: 'With freight available' },
        { v: a.d.trips.filter((t) => t.plan?.backhaulOf).length, l: 'Backhauls assigned' },
      ]} />
      <Card title="Returning vehicles">
        <Sub>Freight going the opposite way on the same lane: bags at the destination city bound for the origin, and returns heading back.</Sub>
        <HT cols={['Vehicle', 'Arrived on', 'Return lane', 'Freight waiting', 'Capacity left', '']}>
          {C.map((c) => {
            const w = sumKg(c.bags)
            return (
              <tr key={c.trip}>
                <Td className="font-mono">{c.vehicle}<br /><small className="font-sans text-muted">{c.type} · {c.driver || '—'}</small></Td>
                <Td className="font-mono">{c.trip}<br /><small className="font-sans text-muted">{fT(ms(c.arr))}</small></Td>
                <Td>{c.to.map((h) => h.name).join(', ')} → {c.from.name}</Td>
                <Td>{c.bags.length > 0 ? `${plural(c.bags.length, 'bag')} · ${w.toFixed(0)} kg` : <small className="text-muted">None yet</small>}</Td>
                <Td className="min-w-[110px]"><UBar u={Math.round((w / (c.capKg || 5000)) * 100)} /></Td>
                <Td>{!readOnly && c.bags.length > 0 && <Button small variant="primary" disabled={busy} onClick={() => go(() => transportApi.backhaulGo(c.trip), (r) => `${r.trip}: ${c.vehicle} carries ${plural(r.bags, 'bag')} back`)}>Assign backhaul</Button>}</Td>
              </tr>
            )
          })}
        </HT>
      </Card>
    </>
  )
}

/* ---------- Empty km ---------- */
const ecost = (t) => (t.km || 0) * (t.vehicle.ratePerKm || 40) * 0.7
export function LiveEmptyKm({ readOnly }) {
  const a = useLive(transportApi.trips)
  const b = useLive(transportApi.backhaul)
  const reload = useCallback(() => Promise.all([a.load(), b.load()]), [a, b])
  const { busy, go } = useStep(reload)
  const title = 'Empty kilometre reduction'
  const sub = 'How many return kilometres run empty, what they cost, and which can still be matched with freight.'
  if (!a.d || !b.d) return <Waiting title={title} sub={sub} err={a.err || b.err} load={reload} />
  const T = a.d.trips.filter((t) => t.kind === 'Line-haul' && t.st === 'Arrived')
  const km = T.reduce((x, t) => x + (t.km || 0), 0)
  const E = T.filter((t) => !t.backhaulBy)
  const ekm = E.reduce((x, t) => x + (t.km || 0), 0)
  const c = E.reduce((x, t) => x + ecost(t), 0)
  const M = b.d.candidates.filter((x) => x.bags.length)
  // artifact ekmAll: every returning vehicle with freight gets its backhaul
  const all = () => go(async () => {
    let n = 0
    let first = null
    for (const x of M) {
      try { await transportApi.backhaulGo(x.trip); n++ } catch (e) { first ||= e /* the next one still goes */ }
    }
    if (!n && first) throw first // none matched: say why instead of '0 return trips matched'
    return n
  }, (n) => `${plural(n, 'return trip')} matched with freight`)

  return (
    <>
      <PageHead title={title} sub={sub} actions={!readOnly && M.length > 0 && <Button variant="yellow" disabled={busy} onClick={all}>Match {plural(M.length, 'return trip')}</Button>} />
      <Kpis items={[
        { v: `${fmtN(km)} km`, l: 'Loaded line-haul km' },
        { v: `${fmtN(ekm)} km`, l: 'Empty return km', tone: 'r' },
        { v: km ? `${Math.round((ekm / (km + ekm)) * 100)}%` : '—', l: 'Empty share' },
        { v: inr(c), l: 'Cost of empty running', tone: 'r' },
        { v: a.d.trips.filter((t) => t.backhaulBy).length, l: 'Returns matched' },
      ]} />
      <Card title="Return legs">
        <Sub>Empty running is costed at 70% of the loaded per-km rate.</Sub>
        <HT cols={['Vehicle', 'Return lane', 'Km#', 'Status', 'Cost#']}>
          {T.slice(0, 25).map((t) => (
            <tr key={t.no} className={t.backhaulBy ? '' : '[&>td]:bg-[#fde8ea]'}>
              <Td className="font-mono">{t.vehicle.no || '—'}</Td>
              <Td>{hubsOf(t)} → {t.from.name}</Td>
              <Td num>{t.km ? fmtN(t.km) : '—'}</Td>
              <Td>{t.backhaulBy ? <Badge tone="g">Loaded · {t.backhaulBy}</Badge> : <Badge tone="r">Empty</Badge>}</Td>
              <Td num>{t.backhaulBy ? '—' : inr(ecost(t))}</Td>
            </tr>
          ))}
        </HT>
      </Card>
    </>
  )
}

/* ---------- Freight consolidation ---------- */
const consLanes = (p) => {
  const { wh, hub } = lookup(p)
  const g = {}
  p.bags.filter((b) => wh.has(b.warehouseId)).forEach((b) => (g[`${b.warehouseId}|${wh.get(b.warehouseId).city}>${hub.get(b.hubId)?.city ?? ''}`] ??= []).push(b))
  return Object.entries(g)
    .filter(([, L]) => L.length >= 2)
    .map(([k, L]) => {
      // one origin warehouse per lane: a trip leaves from one warehouse
      const [a, b] = k.slice(k.indexOf('|') + 1).split('>')
      const cls = [...new Set(L.map((x) => x.cls))]
      const ok = cls.every((x) => cls.every((y) => (COMPAT[x] || []).includes(y)))
      const k0 = kmBetween(wh.get(L[0].warehouseId)?.at, hub.get(L[0].hubId)?.at)
      const km = low(a) === low(b) ? 35 : k0 || 0
      return { k, a, b, L, cls, ok, wt: sumKg(L), saved: L.length - 1, saving: (L.length - 1) * km * 30 }
    })
}
export function LiveFreightConsolidation({ readOnly }) {
  const { d: p, err, load } = useLive(transportApi.planData)
  const { busy, go } = useStep(load)
  const title = 'Freight consolidation'
  const sub = 'Bags on the same lane that would otherwise travel on separate vehicles, combined where the cargo is compatible.'
  if (!p) return <Waiting title={title} sub={sub} err={err} load={load} />
  const G = consLanes(p)
  const cons = (r) => {
    const L = r.L
    const D = [...new Set(L.map((b) => b.hubId))]
    return go(() => transportApi.plan({ warehouseId: L[0].warehouseId, hubIds: D, bagNos: L.map((b) => b.bagNo), ...(D.length > 1 ? { tripType: 'Multi-stop' } : {}) }),
      (x) => `${x.trip}: ${plural(x.bags, 'bag')} on one vehicle`)
  }

  return (
    <>
      <PageHead title={title} sub={sub} />
      <Card title={`${plural(G.length, 'lane')} with freight to combine`}>
        <Sub>Saving assumes each bag would otherwise get its own part-load vehicle.</Sub>
        <HT cols={['Lane', 'Bags', 'Cargo', 'Compatible', 'Weight#', 'Vehicles saved', 'Saving#', '']}>
          {G.map((r) => (
            <tr key={r.k} className={r.ok ? '' : '[&>td]:bg-[#fde8ea]'}>
              <Td>{r.a || '—'} → {r.b || '—'}</Td>
              <Td className="font-mono">{r.L.map((b) => b.bagNo).join(', ')}</Td>
              <Td><div className="flex flex-wrap gap-1">{r.cls.map((c) => <Chip key={c}>{c}</Chip>)}</div></Td>
              <Td>{r.ok ? <Badge tone="g">Yes</Badge> : <Badge tone="r">Separate high value from B2B</Badge>}</Td>
              <Td num>{r.wt.toFixed(0)} kg</Td>
              <Td num>{r.saved}</Td>
              <Td num>{inr(r.saving)}</Td>
              <Td>{r.ok && !readOnly && <Button small variant="primary" disabled={busy} onClick={() => cons(r)}>Consolidate</Button>}</Td>
            </tr>
          ))}
        </HT>
      </Card>
    </>
  )
}

/* ---------- Multi-modal ---------- */
// rail and air are listed as options with their transit and cost; booking them needs a rail or air partner
// (WMS trips carry a road vehicle number), so every bag goes by road for now; no drone corridor is approved yet
export function LiveMultiModal() {
  const a = useLive(transportApi.trips)
  const b = useLive(transportApi.planData)
  const reload = useCallback(() => Promise.all([a.load(), b.load()]), [a, b])
  const title = 'Multi-modal transportation'
  const sub = 'Road, rail, air and approved drone operations, chosen per shipment by transit time and cost.'
  if (!a.d || !b.d) return <Waiting title={title} sub={sub} err={a.err || b.err} load={reload} />
  const p = b.d
  const { wh, hub } = lookup(p)
  const W = p.bags.filter((x) => wh.has(x.warehouseId) && low(wh.get(x.warehouseId).city) !== low(hub.get(x.hubId)?.city))
  const T = a.d.trips.filter((t) => t.plan?.mode && t.plan.mode !== 'Road')
  const opts = (m) => {
    const km = kmBetween(wh.get(m.warehouseId)?.at, hub.get(m.hubId)?.at) || 0
    const L = [['Road', lhHrs(wh.get(m.warehouseId)?.at, hub.get(m.hubId)?.at) ?? '—', m.kg * 4.2]]
    if (km > 700) L.push(['Rail', +(km / 55 + 8).toFixed(1), m.kg * 6 + 800])
    if (km > 900) L.push(['Air', 8, m.kg * 38])
    return L
  }

  return (
    <>
      <PageHead title={title} sub={sub} />
      <Grid>
        <Card title="Modes">
          <HT cols={['Mode', 'Use']}>{MODES.map(([m, u]) => <tr key={m}><Td><b>{m}</b></Td><Td>{u}</Td></tr>)}</HT>
        </Card>
        <Card title="Approved drone corridors">
          <HT cols={['Corridor', 'Range', 'Approval', 'Status']}>{[]}</HT>
        </Card>
      </Grid>
      <Card title="Choose a mode for waiting intercity bags">
        <Sub>Road bags join normal trips. Rail and air are booked here.</Sub>
        <HT cols={['Bag', 'Lane', 'Weight#', 'Options', '']}>
          {W.map((m) => (
            <tr key={m.bagNo}>
              <Td className="font-mono">{m.bagNo}</Td>
              <Td>{wh.get(m.warehouseId).city || wh.get(m.warehouseId).name} → {hub.get(m.hubId)?.name ?? '—'}</Td>
              <Td num>{m.kg} kg</Td>
              <Td>{opts(m).map(([md, h, c]) => <small key={md} className="block"><b>{md}</b> {h} h · {inr(c)}</small>)}</Td>
              <Td><small className="text-muted">Road only</small></Td>
            </tr>
          ))}
        </HT>
      </Card>
      <Card title="Drone-eligible shipments · 0">
        <HT cols={['Shipment', 'Station', 'Weight#', '']}>{[]}</HT>
      </Card>
      {T.length > 0 && (
        <Card title="Rail and air bookings">
          <HT cols={['Trip', 'Mode', 'Lane', 'ETA', 'Status']}>
            {T.map((t) => <tr key={t.no}><Td className="font-mono">{t.no}</Td><Td>{t.plan.mode}</Td><Td>{t.from.name} → {hubsOf(t)}</Td><Td>{t.eta ? fT(ms(t.eta)) : '—'}</Td><Td>{t.st}</Td></tr>)}
          </HT>
        </Card>
      )}
    </>
  )
}

/* ---------- Milk runs ---------- */
// merchant collection loops come from the DMS pickups; "Combine into one run" makes a bulk pickup run
export function LiveMilkRun({ readOnly }) {
  const canPk = useCanEdit('pickup-management') // a combined run is a Pickup management bulk run
  const { d, err, load } = useLive(transportApi.firstMile)
  const { busy, go } = useStep(load)
  const title = 'Milk-run planning'
  const sub = 'One vehicle loops through several pickup and delivery points in a single run, in the shortest order.'
  if (!d) return <Waiting title={title} sub={sub} err={err} load={load} />
  const P = d.pickups.filter((x) => x.hub && ['Requested', 'Assigned'].includes(x.st) && !x.held)
  const g = {}
  P.forEach((x) => (g[x.hub.id] ??= []).push(x))
  const G = Object.entries(g).filter(([, L]) => new Set(L.map((x) => x.mer)).size > 1)
  const rs = (k) => (d.schedules || []).filter((x) => x.hub?.id === +k && x.on)
  const combine = (k, L) => {
    const ids = L.filter((x) => x.st === 'Requested' && x.ap && !x.bulk).map((x) => x.id)
    return go(() => pickupApi.consolidate(+k, ids), (r) => `${r.n} pickups consolidated into ${r.id}`)
  }

  return (
    <>
      <PageHead title={title} sub={sub} />
      <Card title="Merchant collection loops">
        <Sub>One vehicle collects from several merchants in time-window order, then returns to the station. Recurring schedules show which loops repeat each week.</Sub>
        {G.length ? (
          <HT cols={['Station', 'Merchants in order', 'Pickups#', 'Packages#', 'Weight#', 'Vehicle needed', 'Recurring schedules', '']}>
            {G.map(([k, a]) => {
              const L = a.slice().sort((x, y) => PKWIN.indexOf(x.win) - PKWIN.indexOf(y.win))
              const wt = L.reduce((s, x) => s + x.wt, 0)
              const free = L.filter((x) => x.st === 'Requested' && x.ap && !x.bulk)
              return (
                <tr key={k}>
                  <Td>{L[0].hub.name}</Td>
                  <Td><small>{L.map((x, i) => <div key={x.id}>{i + 1}. {x.mer} · {x.win || '—'}</div>)}</small></Td>
                  <Td num>{L.length}</Td><Td num>{L.reduce((s, x) => s + x.pk, 0)}</Td><Td num>{wt.toFixed(1)} kg</Td><Td>{vNeed(wt)}</Td>
                  <Td><small>{rs(k).length ? rs(k).map((x) => <div key={x.id ?? x.mer}>{x.mer}: {DAYS.filter((_, i) => x.days?.[i]).join(', ')}</div>) : 'None'}</small></Td>
                  <Td>{!readOnly && canPk && free.length >= 2 ? <Button small variant="primary" disabled={busy} onClick={() => combine(k, L)}>Combine into one run</Button> : <Link to="/pickup-management/bulk-pickup" className={lk}>Bulk runs</Link>}</Td>
                </tr>
              )
            })}
          </HT>
        ) : <Empty>No station has pickups from more than one merchant today</Empty>}
      </Card>
      <Card title="Plan a milk run">
        <HT cols={['Station', 'Pickups#', 'Deliveries#', 'Stops', 'Distance#', '']}>{[]}</HT>
      </Card>
      <Card title="Milk runs">
        <HT cols={['Run', 'Station', 'Rider / vehicle', 'Progress', 'Next stop', '']}>{[]}</HT>
      </Card>
    </>
  )
}
