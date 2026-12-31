// Fleet management on live data (api mode), Group A: vehicle master, fleet dashboard, vehicle details, allocation,
// capacity, utilisation, total cost of ownership and reservations. Same screens and wording as the reference.
// Vehicles are the DMS vehicle master plus the vehicles DMS already knows (WMS trips, riders' own) that nobody has
// added yet; availability, load, km, hours and cost come from the live trips and run sheets. Values DMS does not
// have yet (GPS, fuel level, inspection) show a dash. Rules live on the server (Backend src/dms/services/fleet.js).
import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { DATE_RANGES } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { fleetApi } from '@/services/dmsApi.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { useLive, useStep, Waiting } from '@/pages/OrderToDelivery/TransportManagement/components/LiveTransport.jsx'
import { Badge, Button, Card, Empty, Grid, Kpis, Modal, PageHead, Table, Td, inputCls } from '@/components/ui'
import { fD, fT, fmtN, inr } from '@/utils/format.js'
import { DIMS, FLEET_UI, INSP, SVCKM, VCLS, clsName, daysTo } from '../services/fleet.js'
import { Bar, ClassTabs, KV } from './parts.jsx'

const DAYS = { today: 1, yday: 2, '7d': 7, '30d': 30, all: 90 }
const TYRES = { '2W': 2, ECL: 3, C3W: 3, MINI: 4, T14: 6, T32: 10, REEF: 6, SPEC: 4 }
const isEV = (v) => v.fuel === 'EV' || v.cls === 'ECL'
const unit = (v) => (v.capKg > 50 ? 'kg' : 'drops')
const dash = (x) => (x == null || x === '' ? '—' : x)
const EV_ITEMS = ['Battery above 30%', 'Charging port and cable']
const checklist = (v) => [...INSP, ...(isEV(v) ? EV_ITEMS : [])]
const left = (v) => (v.nextKm == null || v.odo == null ? null : v.nextKm - v.odo)

// the vehicles in scope (for the header date range), optionally of the selected class
export function useFleetLive(byClass = true) {
  const { scope } = useNetwork()
  const days = DAYS[scope.rng] ?? 7
  const fn = useCallback(() => fleetApi.vehicles(days), [days])
  const live = useLive(fn)
  const all = live.d?.vehicles ?? []
  const V = byClass && FLEET_UI.cls ? all.filter((v) => v.cls === FLEET_UI.cls) : all
  return { ...live, all, V, rng: scope.rng }
}
const wait = (L, title, sub) => (!L.d ? <Waiting title={title} sub={sub} err={L.err} load={L.load} /> : null)

/* ---------- add or edit a vehicle (labels are the master's own columns) ---------- */
const DATES = [['insuranceValidTill', 'Insurance'], ['fitnessValidTill', 'Fitness certificate'], ['pucValidTill', 'Pollution (PUC)'], ['permitValidTill', 'Goods permit'], ['rcValidTill', 'Registration (RC)']]
const formOf = (v, d) => ({
  regNo: v?.regNo ?? '', vehicleType: v?.type ?? d.types[0], vehicleClass: v?.cls ?? '', fuel: v?.fuel ?? '', makeModel: v?.makeModel ?? '', year: v?.year ?? '',
  payloadKg: v?.capKg ?? '', ownership: v?.own ?? d.ownership[0], base: v?.base?.id ? `${v.base.kind}:${v.base.id}` : d.bases[0] ? `${d.bases[0].kind}:${d.bases[0].id}` : '',
  chassisNo: v?.chassis ?? '', driverName: v?.driver ?? '', driverPhone: /\*/.test(v?.phone || '') ? '' : v?.phone ?? '', /* a masked number (from a live trip) is not an input */ odometerKm: v?.odo ?? '', nextServiceKm: v?.nextKm ?? '', purchaseCost: v?.purchaseCost ?? '',
  insurer: v?.insurer ?? '', policyNo: v?.policyNo ?? '', insuranceValidTill: v?.insTill ?? '', fitnessValidTill: v?.fitTill ?? '', pucValidTill: v?.pucTill ?? '', permitValidTill: v?.permitTill ?? '', rcValidTill: v?.rcTill ?? '',
  status: v?.status ?? 'active',
})
export function VehicleForm({ dlg, setDlg, d, onSaved }) {
  const edit = dlg.v?.registered
  const [init] = useState(() => formOf(dlg.v, d))
  const [f, setF] = useState(init)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const save = async () => {
    if (busy) return
    const [kind, id] = f.base.split(':')
    const { base: _b, status, regNo, ...rest } = f
    const baseIds = { baseHubId: kind === 'hub' ? Number(id) : null, baseWarehouseId: kind === 'warehouse' ? Number(id) : null }
    // an edit sends only what was changed: the shown driver, class or payload may come from the live trip or the type
    const body = edit
      ? { ...Object.fromEntries(Object.entries(rest).filter(([k, x]) => x !== init[k])), ...(f.base !== init.base ? baseIds : {}) }
      : { ...rest, ...baseIds }
    setBusy(true)
    setErr('')
    try {
      const r = edit ? (Object.keys(body).length ? await fleetApi.edit(dlg.v.regNo, body) : null) : await fleetApi.add({ ...body, regNo })
      if (edit && status !== dlg.v.status) await fleetApi.status(dlg.v.regNo, status)
      setDlg(null)
      onSaved(r?.msg || (edit ? `${dlg.v.regNo} updated` : `${regNo} added to the vehicle master`))
    } catch (e) {
      setErr(e.message || 'Could not save')
    } finally {
      setBusy(false)
    }
  }
  const inp = (k, l, p = {}) => <label key={k} className="flex flex-col gap-1 text-[13.5px] text-muted">{l}<input className={inputCls} value={f[k]} onChange={set(k)} {...p} /></label>
  const sel = (k, l, opts) => <label key={k} className="flex flex-col gap-1 text-[13.5px] text-muted">{l}<select className={inputCls} value={f[k]} onChange={set(k)}>{opts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
  return (
    <Modal title={edit ? dlg.v.regNo : 'Add vehicle'} onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" disabled={busy} onClick={save}>{edit ? 'Save' : 'Add vehicle'}</Button></>}>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-2.5">
        {!edit && inp('regNo', 'Registration', { placeholder: 'e.g. KA01AB1234', autoCapitalize: 'characters' })}
        {sel('vehicleType', 'Type', d.types.map((t) => [t, t]))}
        {sel('vehicleClass', 'Class', [['', '—'], ...VCLS.filter(([k]) => d.classes.includes(k)).map(([k, l]) => [k, l])])}
        {sel('fuel', 'Fuel', [['', '—'], ...d.fuels.map((x) => [x, x])])}
        {inp('makeModel', 'Make and model')}
        {inp('year', 'Year', { inputMode: 'numeric' })}
        {inp('payloadKg', 'Payload', { inputMode: 'decimal' })}
        {sel('ownership', 'Ownership', d.ownership.map((x) => [x, x]))}
        {sel('base', 'Base', d.bases.map((b) => [`${b.kind}:${b.id}`, b.name]))}
        {inp('chassisNo', 'Chassis')}
        {inp('driverName', 'Driver')}
        {inp('driverPhone', 'Phone', { inputMode: 'tel' })}
        {inp('odometerKm', 'Odometer', { inputMode: 'numeric' })}
        {inp('nextServiceKm', 'Next service', { inputMode: 'numeric' })}
        {inp('purchaseCost', 'Acquisition', { inputMode: 'decimal' })}
        {inp('insurer', 'Insurance')}
        {inp('policyNo', 'Number or detail')}
        {DATES.map(([k, l]) => inp(k, `${l} · Valid until`, { type: 'date' }))}
        {edit && sel('status', 'Status', [['active', 'Available'], ['maintenance', 'In workshop'], ['inactive', 'Inactive']])}
      </div>
      {err && <p role="alert" className="mt-2 font-semibold text-accent">{err}</p>}
    </Modal>
  )
}

/* ---------- vehicle summary drawer ---------- */
function Drawer({ v, onClose }) {
  const two = v.cls === '2W'
  return (
    <div className="fixed inset-0 z-[85] flex justify-end bg-black/30" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside role="dialog" aria-modal="true" aria-label={`Vehicle ${v.regNo}`} className="h-full w-[min(520px,100%)] overflow-auto bg-white p-5 shadow-[-10px_0_30px_rgba(0,0,0,.2)]">
        <header className="mb-3 flex items-center justify-between border-b border-line pb-3">
          <div><b className="font-mono text-lg">{v.regNo}</b><br /><small className="text-muted">{clsName(v.cls)} · {v.type}</small></div>
          <button onClick={onClose} aria-label="Close" className="grid size-11 place-items-center"><X className="size-5" /></button>
        </header>
        <div className="mb-3 flex gap-2"><Badge tone={v.av[1]}>{v.av[0]}</Badge>{v.special && <Badge>{v.special}</Badge>}</div>
        <KV rows={[
          ['Driver', dash(v.driver)], ['Current hub', v.hub], ['GPS', v.gps],
          ['Capacity', `${v.capKg ? fmtN(v.capKg) : '—'} ${unit(v)} · payload used ${v.pay}%`], [isEV(v) ? 'Battery' : 'Fuel', '—'],
          ['Odometer', v.odo == null ? '—' : `${fmtN(v.odo)} km${v.nextKm != null ? ` · next service at ${fmtN(v.nextKm)} km` : ''}`],
          ['Insurance', v.insTill ? fD(v.insTill) : '—'], ['Fitness', v.fitTill ? fD(v.fitTill) : '—'],
          ['Inspection', v.inspection ? 'Done today' : v.registered ? 'Due' : '—'], ['Ownership', v.own], ['Operating cost', `${inr(v.cost)} for ${fmtN(v.km)} km · ₹${v.ratePerKm}/km`],
        ]} />
        <h3 className="mb-1 mt-4 font-display text-lg font-bold">Trip history</h3>
        {two && v.rider ? (
          <Table empty cols={['Run sheet', 'Created', 'Shipments#', 'Status']}>{v.runs.map((r) => <tr key={r.no}><Td className="font-mono">{r.no}</Td><Td>{fT(r.at)}</Td><Td num>{r.n}</Td><Td>{r.st}</Td></tr>)}</Table>
        ) : (
          <Table empty cols={['Trip', 'Lane', 'Departed', 'Load', 'Status']}>{v.trips.map((t) => <tr key={t.no}><Td className="font-mono">{t.no}</Td><Td>{t.from} → {t.to || '—'}</Td><Td>{t.dep ? fT(t.dep) : '—'}</Td><Td>{fmtN(Math.round(t.kg || 0))} kg</Td><Td>{t.st}</Td></tr>)}</Table>
        )}
        <Link to="/fleet-management/vehicle-details" onClick={() => { FLEET_UI.vd = v.regNo; FLEET_UI.vdT = 'Overview'; onClose() }} className="mt-4 inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-white px-3.5 text-[15px] font-semibold text-ink">Vehicle details</Link>
      </aside>
    </div>
  )
}
function useDrawer() {
  const [v, setV] = useState(null)
  const node = v ? <Drawer v={v} onClose={() => setV(null)} /> : null
  const VehLink = ({ v: x }) => <button className="font-mono text-[13.5px] font-semibold text-info hover:underline" onClick={() => setV(x)}>{x.regNo}</button>
  return { node, VehLink }
}

/* ---------- Vehicle master ---------- */
export function LiveVehicleMaster({ readOnly }) {
  const L = useFleetLive()
  const { node, VehLink } = useDrawer()
  const { go } = useStep(L.load)
  const [dlg, setDlg] = useState(null)
  const w = wait(L, 'Vehicle master', 'Vehicle master: ownership, registration and specifications for every vehicle.')
  if (w) return w
  const saved = (msg) => go(async () => null, msg)
  return (
    <>
      <PageHead title={`${L.V.length} vehicles`} sub="Vehicle master: ownership, registration and specifications for every vehicle." actions={!readOnly && L.d.bases.length > 0 && <Button onClick={() => setDlg({ v: null })}>Add vehicle</Button>} />
      <ClassTabs />
      <Card title="Vehicle master">
        <Table cols={['Registration', 'Make and model', 'Class', 'Fuel', 'Year', 'Payload · GVW', 'Ownership', 'Base', 'Chassis', 'Registration doc', '']} empty>
          {L.V.map((v) => (
            <tr key={v.regNo}>
              <Td><VehLink v={v} /></Td><Td>{dash(v.makeModel)}</Td><Td>{clsName(v.cls)}</Td><Td>{v.fuel}</Td><Td>{dash(v.year)}</Td>
              <Td>{v.capKg ? fmtN(v.capKg) : '—'} {unit(v)} · {v.gvwKg ? `${fmtN(v.gvwKg)} kg` : '—'}</Td><Td>{v.own}</Td><Td>{dash(v.base.name)}</Td>
              <Td className="font-mono"><small>{dash(v.chassis)}</small></Td><Td><small>{v.rcTill ? `RC valid till ${fD(v.rcTill)}` : '—'}</small></Td>
              <Td>{!readOnly && (v.registered ? <Button small onClick={() => setDlg({ v })}>Edit</Button> : <Button small onClick={() => setDlg({ v })}>Add vehicle</Button>)}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      {dlg && <VehicleForm dlg={dlg} setDlg={setDlg} d={L.d} onSaved={saved} />}
      {node}
    </>
  )
}

/* ---------- Fleet dashboard ---------- */
export function LiveFleetDashboard({ readOnly }) {
  const L = useFleetLive()
  const { node, VehLink } = useDrawer()
  const { go, busy } = useStep(L.load)
  const record = (v) => go(() => fleetApi.inspect({ regNo: v.regNo, kind: 'pre', items: checklist(v).map((item) => ({ item, ok: true })) }), 'Inspection recorded: tyres, brakes, lights, documents OK')
  const w = wait(L, 'Fleet dashboard', 'Every vehicle type in scope with availability, driver, location, load, energy, maintenance, documents, inspection and operating cost.')
  if (w) return w
  const A = L.all
  const exp = A.filter((v) => (v.insTill && daysTo(v.insTill) < 30) || (v.fitTill && daysTo(v.fitTill) < 30)).length
  const n = (k) => A.filter((v) => v.av[0] === k).length
  return (
    <>
      <PageHead title="Fleet dashboard" sub="Every vehicle type in scope with availability, driver, location, load, energy, maintenance, documents, inspection and operating cost." />
      <Kpis items={[
        { v: A.length, l: 'Vehicles' }, { v: n('Available'), l: 'Available' }, { v: n('In use'), l: 'In use' },
        { v: n('In workshop'), l: 'In workshop', tone: 'r' }, { v: exp, l: 'Documents expiring', tone: exp ? 'r' : undefined },
        { v: inr(A.reduce((a, v) => a + v.cost, 0)), l: 'Operating cost · period' },
      ]} />
      <div className="mb-4 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
        {[['', 'All types', ''], ...VCLS].map(([k, l, d]) => (
          <button key={k || 'all'} onClick={() => { FLEET_UI.cls = k; bump() }} className={`rounded-lg border p-2.5 text-left ${FLEET_UI.cls === k ? 'border-ink bg-brand/15' : 'border-line bg-panel hover:border-ink'}`}>
            <b className="font-display text-2xl">{k ? A.filter((v) => v.cls === k).length : A.length}</b><br /><b className="text-[13.5px]">{l}</b>{d && <><br /><small className="text-muted">{d}</small></>}
          </button>
        ))}
      </div>
      <Card title={`${L.V.length} vehicles`}>
        <Table cols={['Vehicle', 'Status', 'Driver', 'Current hub', 'GPS', 'Trips#', 'Payload', 'Fuel / battery', 'Maintenance', 'Insurance', 'Inspection', 'Cost#']} empty>
          {L.V.map((v) => {
            const k = left(v)
            const ins = v.insTill ? daysTo(v.insTill) : null
            return (
              <tr key={v.regNo}>
                <Td><VehLink v={v} /><br /><small className="text-muted">{v.type}{v.special ? ` · ${v.special}` : ''}</small></Td>
                <Td><Badge tone={v.av[1]}>{v.av[0]}</Badge></Td><Td>{dash(v.driver)}</Td><Td className="text-[13px]">{v.hub}</Td>
                <Td className="text-[12.5px]">{v.gps}</Td>
                <Td num>{v.cls === '2W' && v.rider ? `${v.runsN} runs` : v.tripsN}</Td>
                <Td><Bar p={v.pay} /></Td>
                <Td>—</Td>
                <Td className={k != null && k < 500 ? 'font-semibold text-[#b06000]' : ''}>{k == null ? '—' : k < 0 ? 'Overdue' : `Service in ${fmtN(k)} km`}</Td>
                <Td className={ins != null && ins < 0 ? 'font-semibold text-accent' : ins != null && ins < 30 ? 'font-semibold text-[#b06000]' : ''}>{ins == null ? '—' : ins < 0 ? 'Expired' : fD(v.insTill)}</Td>
                <Td>{v.inspection ? <Badge tone={v.inspection.defects ? 'r' : 'g'}>{v.inspection.defects ? 'Defect' : 'Done today'}</Badge> : v.registered && v.status === 'active' && !readOnly ? <Button small disabled={busy} onClick={() => record(v)}>Record</Button> : '—'}</Td>
                <Td num>{inr(v.cost)}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Payload is the average load of the vehicle's trips, or current drops for two-wheelers. Cost uses per-km rates by vehicle type.</p>
      </Card>
      {node}
    </>
  )
}

/* ---------- Vehicle details ---------- */
const VDT = ['Overview', 'Specifications', 'Allocation', 'Telemetry', 'Inspection', 'Maintenance', 'Expenses', 'Documents', 'Incidents', 'Utilization', 'Ownership costs']
const mono = (t) => <span className="font-mono">{t}</span>
const docSt = (e) => (daysTo(e) < 0 ? <Badge tone="r">Expired</Badge> : daysTo(e) < 30 ? <Badge tone="y">Due soon</Badge> : <Badge tone="g">Valid</Badge>)
function Tab({ v, t, rng }) {
  const ev = isEV(v)
  switch (t) {
    case 'Overview':
      return <KV rows={[['Vehicle ID', mono(v.registered ? v.regNo : '—')], ['Registration', mono(v.regNo)], ['Type', `${clsName(v.cls)} · ${v.type}`], ['Ownership', v.own], ['Make and model', v.makeModel ? `${v.makeModel}${v.year ? ` (${v.year})` : ''}` : '—'], ['Status', <Badge key="s" tone={v.av[1]}>{v.av[0]}</Badge>]]} />
    case 'Specifications':
      return <KV rows={[['Payload', `${v.capKg ? fmtN(v.capKg) : '—'} ${unit(v)} · GVW ${v.gvwKg ? `${fmtN(v.gvwKg)} kg` : '—'}`], ['Dimensions', DIMS[v.cls] ?? '—'], ['Volume', `${v.m3 ?? '—'} m³`], ['Fuel type', v.fuel], ['Chassis', mono(dash(v.chassis))], ['Tyres', TYRES[v.cls] ?? 4]]} />
    case 'Allocation':
      return <KV rows={[['Driver', dash(v.driver)], ['Hub', dash(v.base.name)], ['Current trip', v.cur ? <span key="c"><span className="font-mono">{v.cur.no}</span> · {v.cur.to}</span> : v.use ? 'On delivery run' : 'None'], ['Availability', <Badge key="a" tone={v.av[1]}>{v.av[0]}</Badge>]]} />
    case 'Telemetry':
      return <KV rows={[['GPS', v.gps], ['Speed', '—'], ['Mileage', v.odo == null ? '—' : `${fmtN(v.odo)} km odometer`], [ev ? 'Battery' : 'Fuel', '—'], ['Device', '—']]} />
    case 'Inspection': {
      const pre = v.inspection
      const post = v.inspectionPost
      const m = (x, it) => { const r = x?.items?.find((y) => y.item === it); return !x || !r ? '—' : r.ok ? <span className="text-ok">OK</span> : <span className="font-semibold text-accent">Issue</span> }
      return (
        <>
          <Table cols={['Checklist item', 'Pre-trip', 'Post-trip']}>{checklist(v).map((x) => <tr key={x}><Td>{x}</Td><Td>{m(pre, x)}</Td><Td>{m(post, x)}</Td></tr>)}</Table>
          <p className="mt-2 text-[13.5px] text-muted">Pre-trip: {pre ? `${fT(pre.at)} by ${pre.by}` : 'not done today'} · post-trip: {post ? fT(post.at) : 'not done'}. <Link to="/fleet-management/daily-inspection" className="font-semibold text-info">Daily inspection</Link></p>
        </>
      )
    }
    case 'Maintenance': {
      const k = left(v)
      return (
        <>
          <KV rows={[['Next service', v.nextKm == null ? '—' : `${fmtN(v.nextKm)} km${k != null ? ` (${fmtN(k)} km to go)` : ''}`], ['Interval', `${fmtN(v.serviceKm || SVCKM[v.cls] || 10000)} km`]]} />
          <Table empty cols={['Date', 'Odometer#', 'Work', 'Workshop', 'Cost#']}>
            {(v.jobs || []).map((j) => <tr key={j.id}><Td>{j.at ? fD(j.at) : '—'}</Td><Td num>{j.odo == null ? '—' : fmtN(j.odo)}</Td><Td>{j.fault} <Badge tone={j.st === 'Closed' ? 'g' : 'y'}>{j.st}</Badge></Td><Td>{j.workshop}</Td><Td num>{j.cost == null ? '—' : inr(j.cost)}</Td></tr>)}
          </Table>
        </>
      )
    }
    case 'Expenses':
      return <KV rows={[[ev ? 'Charging' : 'Fuel', inr(v.exp.fuel)], ['Tolls', inr(v.exp.toll)], ['Parking', inr(v.exp.parking)], ['Repairs', v.registered ? inr(v.repairs || 0) : '—'], ['Period', DATE_RANGES.find((r) => r[0] === rng)?.[1] ?? '']]} />
    case 'Documents': {
      const permit = ['T14', 'T32', 'REEF', 'MINI', 'SPEC'].includes(v.cls)
      const rows = [
        ['Insurance', [v.insurer, v.policyNo].filter(Boolean).join(' · ') || '—', v.insTill],
        ['Registration (RC)', '—', v.rcTill],
        ['Fitness certificate', 'RTO fitness', v.fitTill],
        ['Pollution (PUC)', ev ? 'Not required for EV' : 'PUC certificate', ev ? null : v.pucTill],
        ...(permit ? [['Goods permit', v.cls === 'T32' ? 'National permit' : 'State goods permit', v.permitTill]] : []),
      ]
      return <Table cols={['Document', 'Number or detail', 'Valid until', 'Status']}>{rows.map(([d, n, e]) => <tr key={d}><Td>{d}</Td><Td><small>{n}</small></Td><Td>{e ? fD(e) : '—'}</Td><Td>{e ? docSt(e) : ev && d === 'Pollution (PUC)' ? <Badge tone="g">Valid</Badge> : '—'}</Td></tr>)}</Table>
    }
    case 'Incidents':
      return v.incidents.length ? (
        <Table cols={['Ref', 'Type', 'Where', 'When', 'Status']}>
          {v.incidents.map((i) => <tr key={i.id}><Td className="font-mono">{i.id}</Td><Td>{i.type}{i.note ? ` · ${i.note}` : ''}</Td><Td><small>{i.lane}</small></Td><Td>{fT(i.at)}</Td><Td>{i.st}</Td></tr>)}
        </Table>
      ) : <Empty>No breakdowns, accidents or damage recorded</Empty>
    case 'Utilization':
      return <Kpis items={[{ v: `${v.util.u}%`, l: 'Utilisation' }, { v: `${fmtN(v.util.km)} km`, l: 'Loaded km per day' }, { v: '—', l: 'Idle hours per day' }, v.cls === '2W' && v.rider ? { v: v.dropsR, l: 'Productive drops' } : { v: v.tripsR, l: 'Productive trips' }]} />
    default: {
      const c = v.tco
      return <KV rows={[['Acquisition', inr(c.cost)], ['Book value', inr(c.book)], ['Depreciation', `${inr(c.dep)} a year`], ['Energy', `${inr(c.eng)} a year`], ['Repairs and tyres', `${inr(c.rep + c.tyr)} a year`], ['Insurance', `${inr(c.ins)} a year`], ['Total cost per km', `₹${c.perKm.toFixed(2)}`]]} />
    }
  }
}
export function LiveVehicleDetails({ readOnly }) {
  const L = useFleetLive(false)
  const { go } = useStep(L.load)
  const [dlg, setDlg] = useState(null)
  const w = wait(L, 'Vehicle details', '')
  if (w) return w
  if (!L.all.length) return <><PageHead title="Vehicle details" sub="" /><Card><Empty>No vehicles in scope</Empty></Card></>
  const v = L.all.find((x) => x.regNo === FLEET_UI.vd) ?? L.all[0]
  const t = FLEET_UI.vdT || 'Overview'
  return (
    <>
      <PageHead
        title={<span className="font-mono">{v.regNo}</span>}
        sub={`${v.type}${v.makeModel ? ` · ${v.makeModel}` : ''} · ${dash(v.base.name)}`}
        actions={<>
          {!readOnly && <Button onClick={() => setDlg({ v })}>{v.registered ? 'Edit' : 'Add vehicle'}</Button>}
          <select aria-label="Vehicle" className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" value={v.regNo} onChange={(e) => { FLEET_UI.vd = e.target.value; bump() }}>{L.all.map((x) => <option key={x.regNo} value={x.regNo}>{x.regNo} · {x.type}</option>)}</select>
        </>}
      />
      <Segment value={t} onChange={(k) => { FLEET_UI.vdT = k; bump() }} items={VDT.map((x) => [x, x])} />
      <Card title={t}><Tab v={v} t={t} rng={L.rng} /></Card>
      {dlg && <VehicleForm dlg={dlg} setDlg={setDlg} d={L.d} onSaved={(msg) => go(async () => null, msg)} />}
    </>
  )
}

/* ---------- Allocation ---------- */
export function LiveAllocation() {
  const L = useFleetLive(false)
  const w = wait(L, 'Allocation', 'Which vehicle is on which trip or run right now.')
  if (w) return w
  const used = L.all.filter((v) => v.use)
  const free = L.all.filter((v) => v.status === 'active' && v.av[0] === 'Available')
  return (
    <>
      <PageHead title={`${used.length} vehicles in use, ${free.length} free`} sub="Which vehicle is on which trip or run right now." />
      <Grid>
        <Card title="In use">
          {used.length ? <Table cols={['Vehicle', 'Type', 'Assignment', 'Driver / rider']}>{used.map((v) => <tr key={v.regNo}><Td className="font-mono text-[13px]">{v.regNo}</Td><Td>{v.type}</Td><Td>{v.use}</Td><Td>{dash(v.driver)}</Td></tr>)}</Table> : <Empty>Nothing to show in this scope</Empty>}
        </Card>
        <Card title="Available">
          {free.length ? <Table cols={['Vehicle', 'Type', 'Base']}>{free.map((v) => <tr key={v.regNo}><Td className="font-mono text-[13px]">{v.regNo}</Td><Td>{v.type}</Td><Td>{dash(v.base.name)}</Td></tr>)}</Table> : <Empty>Nothing to show in this scope</Empty>}
        </Card>
      </Grid>
    </>
  )
}

/* ---------- Fleet capacity ---------- */
export function LiveCapacity() {
  const L = useFleetLive(false)
  const w = wait(L, 'Fleet capacity', 'Vehicles by type, how many are working, and how full line-haul trucks run.')
  if (w) return w
  const g = {}
  L.all.forEach((v) => {
    const x = (g[v.type] ??= { n: 0, cap: 0, inUse: 0 })
    x.n++
    x.cap += v.capKg || 0
    if (v.use) x.inUse++
  })
  return (
    <>
      <PageHead title="Fleet capacity" sub="Vehicles by type, how many are working, and how full line-haul trucks run." />
      <Card title="By vehicle type">
        <Table empty cols={['Type', 'Vehicles#', 'In use#', 'Total capacity#', 'Utilisation']}>
          {Object.entries(g).map(([t, x]) => <tr key={t}><Td><b>{t}</b></Td><Td num>{x.n}</Td><Td num>{x.inUse}</Td><Td num>{fmtN(x.cap)} {x.cap / x.n > 50 ? 'kg' : 'drops'}</Td><Td><Bar p={Math.round((x.inUse / x.n) * 100)} /></Td></tr>)}
        </Table>
      </Card>
      <Card title="Line-haul load factor">
        <Table empty cols={['Trip', 'Vehicle', 'Load#', 'Capacity#', 'Fill']}>
          {L.d.lineHaul.map((t) => {
            const c = t.capKg || 5000
            return <tr key={t.no}><Td className="font-mono">{t.no}</Td><Td>{t.type}</Td><Td num>{(t.kg || 0).toFixed(0)} kg</Td><Td num>{fmtN(c)} kg</Td><Td><Bar p={Math.round(((t.kg || 0) / c) * 100)} /></Td></tr>
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Low fill means loads could be consolidated onto fewer trucks.</p>
      </Card>
    </>
  )
}

/* ---------- Vehicle utilisation ---------- */
export function LiveVehicleUtilisation() {
  const L = useFleetLive()
  const w = wait(L, 'Vehicle utilisation', 'Operating hours, idle time and kilometres for every vehicle, against 12 available hours a day.')
  if (w) return w
  const U = L.V.slice().sort((a, b) => a.util.u - b.util.u)
  const avg = U.length ? Math.round(U.reduce((a, v) => a + v.util.u, 0) / U.length) : 0
  return (
    <>
      <PageHead title="Vehicle utilisation" sub="Operating hours, idle time and kilometres for every vehicle, against 12 available hours a day." />
      <ClassTabs />
      <Kpis items={[{ v: `${avg}%`, l: 'Average utilisation' }, { v: U.filter((v) => v.util.u < 30).length, l: 'Under 30%', tone: 'r' }, { v: '—', l: 'Idle hours a day' }]} />
      <Card title="By vehicle">
        <Table cols={['Vehicle', 'Operating h/day', 'Idle h/day', 'Km/day', 'Utilisation']} empty>
          {U.map((v) => <tr key={v.regNo}><Td className="font-mono text-[13px]">{v.regNo}<br /><small className="font-sans text-muted">{v.type}</small></Td><Td num>{v.util.op}</Td><Td num>—</Td><Td num>{fmtN(v.util.km)}</Td><Td><Bar p={v.util.u} /></Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Idle means engine on but not moving. Low-utilisation vehicles are candidates to move to busier stations or return to the lessor.</p>
      </Card>
    </>
  )
}

/* ---------- Total cost of ownership ---------- */
export function LiveTotalCost() {
  const L = useFleetLive()
  const w = wait(L, 'Total cost of ownership', 'Yearly cost of every vehicle: depreciation, energy, repairs, tyres and insurance, and the cost per kilometre.')
  if (w) return w
  const T = L.V
  return (
    <>
      <PageHead title="Total cost of ownership" sub="Yearly cost of every vehicle: depreciation, energy, repairs, tyres and insurance, and the cost per kilometre." />
      <ClassTabs />
      <Card title="By vehicle class">
        <Table cols={['Class', 'Vehicles#', 'Yearly cost#', 'Per vehicle#', 'Per km']} empty>
          {[...new Set(T.map((v) => v.cls))].map((k) => { const X = T.filter((v) => v.cls === k); const tot = X.reduce((a, v) => a + v.tco.tot, 0); const km = X.reduce((a, v) => a + v.tco.kmy, 0); return <tr key={k}><Td><b>{clsName(k)}</b></Td><Td num>{X.length}</Td><Td num>{inr(tot)}</Td><Td num>{inr(tot / X.length)}</Td><Td>₹{(tot / km).toFixed(2)}</Td></tr> })}
        </Table>
      </Card>
      <Card title="By vehicle">
        <Table cols={['Vehicle', 'Depreciation#', 'Fuel / energy#', 'Repairs#', 'Tyres#', 'Insurance#', 'Total a year#', 'Per km', 'Book value#']} empty>
          {T.slice().sort((a, b) => b.tco.perKm - a.tco.perKm).slice(0, 60).map((v) => { const c = v.tco; return <tr key={v.regNo}><Td className="font-mono text-[13px]">{v.regNo}<br /><small className="font-sans text-muted">{v.makeModel || v.type}{v.year ? ` · ${v.year}` : ''}</small></Td><Td num>{inr(c.dep)}</Td><Td num>{inr(c.eng)}</Td><Td num>{inr(c.rep)}</Td><Td num>{inr(c.tyr)}</Td><Td num>{inr(c.ins)}</Td><Td num><b>{inr(c.tot)}</b></Td><Td>₹{c.perKm.toFixed(2)}</Td><Td num>{inr(c.book)}</Td></tr> })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Straight-line depreciation over 5 years for two-wheelers and 8 for others. Repairs rise with age.</p>
      </Card>
    </>
  )
}

/* ---------- Vehicle reservation ---------- */
const inputDT = (t) => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 16)
export function LiveVehicleReservation({ readOnly }) {
  const L = useFleetLive()
  const { go, busy } = useStep(L.load)
  const t0 = new Date()
  t0.setDate(t0.getDate() + 1)
  t0.setMinutes(0, 0, 0)
  const [f, setF] = useState({ v: '', a: inputDT(t0.getTime()), h: 8, p: '' })
  const w = wait(L, 'Vehicle reservation', 'Hold vehicles ahead of time for trips, specialised service jobs or events. Overlapping bookings are refused.')
  if (w) return w
  const V = L.V.filter((v) => v.registered)
  const mine = new Set(L.all.map((v) => v.regNo))
  const R = L.d.reservations.filter((r) => mine.has(r.regNo))
  const vSel = V.some((x) => x.regNo === f.v) ? f.v : V[0]?.regNo ?? ''
  const pSel = f.p || L.d.purposes[0]
  const st = (r) => (Date.parse(r.to) < Date.now() ? ['Finished', 'n'] : Date.parse(r.from) <= Date.now() ? ['In use', 'g'] : ['Reserved', 'y'])
  const reserve = () => go(() => fleetApi.reserve({ regNo: vSel, fromAt: f.a ? new Date(f.a).toISOString() : '', hours: Number(f.h), purpose: pSel }), (r) => r?.msg || 'Reserved')
  return (
    <>
      <PageHead title="Vehicle reservation" sub="Hold vehicles ahead of time for trips, specialised service jobs or events. Overlapping bookings are refused." />
      {!readOnly && (
        <Card title="Reserve a vehicle">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[13px] text-muted">Vehicle<select className={inputCls} value={vSel} onChange={(e) => setF({ ...f, v: e.target.value })}>{V.slice(0, 100).map((x) => <option key={x.regNo} value={x.regNo}>{x.regNo} · {x.type}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">From<input type="datetime-local" className={inputCls} value={f.a} onChange={(e) => setF({ ...f, a: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Hours<input type="number" min="1" max="72" step="1" className={`${inputCls} w-24`} value={f.h} onChange={(e) => setF({ ...f, h: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Purpose<select className={inputCls} value={pSel} onChange={(e) => setF({ ...f, p: e.target.value })}>{L.d.purposes.map((x) => <option key={x}>{x}</option>)}</select></label>
            <Button variant="primary" disabled={busy} onClick={reserve}>Reserve</Button>
          </div>
        </Card>
      )}
      <Card title={`Reservations · ${R.length}`}>
        <Table empty cols={['Ref', 'Vehicle', 'From', 'To', 'Purpose', 'Status', '']}>
          {R.map((r) => { const [l, t] = st(r); return <tr key={r.id}><Td className="font-mono">{r.id}</Td><Td className="font-mono text-[13px]">{r.regNo}</Td><Td>{fT(r.from)}</Td><Td>{fT(r.to)}</Td><Td>{r.purpose}</Td><Td><Badge tone={t}>{l}</Badge></Td><Td>{!readOnly && Date.parse(r.from) > Date.now() && <button className="font-semibold text-info hover:underline" disabled={busy} onClick={() => go(() => fleetApi.cancel(r.id), (x) => x?.msg || `${r.id} cancelled`)}>Cancel</button>}</Td></tr> })}
        </Table>
      </Card>
    </>
  )
}
