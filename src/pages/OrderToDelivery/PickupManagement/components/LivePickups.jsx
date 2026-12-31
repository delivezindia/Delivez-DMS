// Pickup management on live data (api mode): the same 8 screens, wording and flow as the reference, on the server's
// pickups (Backend src/dms/services/pickups.js). Pickup requests come from PickupRequest (customer, business and
// dispatch-manager panels); every step is checked and saved on the server. Merchant OTP at handover is not used yet.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { pickupApi } from '@/services/dmsApi.js'
import { DAYS, EVIDENCE, PKCOND, PKFR, PKNX, PKSLOTS, PKWIN, vNeed } from '@/data/pickups.js'
import { Badge, Button, Card, Empty, Field, Grid, Kpis, LinkBtn, Meter, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { ago } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { once } from '@/pages/OrderToDelivery/LastMileDispatch/components/LiveLastMile.jsx'
import { Sub } from './parts.jsx'
import { useScanQueue } from '@/hooks/useScanQueue.js'

const PK_TONE = { Pending: 'y', Assigned: 'b', Completed: 'g', Missed: 'r' }
const STATS = ['Pending', 'Assigned', 'Completed', 'Missed']
const SHORT = ['Merchant handed fewer packages', 'Packages not ready', 'Package rejected for damage']
const SUB = 'Scan each package at the merchant, record its condition and confirm handover with the merchant’s OTP.'
const selCls = 'min-h-[42px] rounded-lg border-[1.5px] border-line bg-white px-2.5'
const vOk = (f, wt) => !!f && f.st === 'Active' && (f.cap || 0) >= wt
const todayStr = () => new Date().toLocaleDateString('en-CA')
const dayMs = (s) => new Date(`${s}T00:00:00`).getTime()
const sumWt = (L) => L.reduce((a, p) => a + p.wt, 0)
const useRun = () => useRef(once()).current

/* a server list, reloadable; patch() changes one row in place after a step the server accepted */
function useLive(fetcher) {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const seq = useRef(0)
  const load = useCallback(async () => {
    const my = ++seq.current
    setErr('')
    try {
      const x = await fetcher()
      if (my === seq.current) setD(x)
    } catch (e) { if (my === seq.current) setErr(e.message || 'Could not load pickups') }
  }, [fetcher])
  useEffect(() => { load() }, [load])
  const patch = (id, fn) => setD((prev) => prev && { ...prev, rows: prev.rows.map((x) => (x.id === id ? fn({ ...x }) : x)) })
  return { d, err, load, patch }
}
const listAll = () => pickupApi.list()
const usePk = () => useLive(listAll)
const ErrCard = ({ err, load }) => <Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card>

function PickupBadge({ p }) {
  const s = p.stat
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Badge tone={PK_TONE[s]}>{s}</Badge>
      {!p.ap && p.st === 'Requested' && <Badge>Needs approval</Badge>}
      {p.held && p.st === 'Requested' && <Badge tone="r">Merchant on hold</Badge>}
      {p.bulk && <Badge>{p.bulk}</Badge>}
    </span>
  )
}
const CargoCell = ({ p }) => (
  <>
    <span className="whitespace-nowrap">{plural(p.pk, 'package')}</span> · <span className="whitespace-nowrap">{p.wt} kg</span>
    <br />
    <small className="text-muted">{p.cargo}</small>
  </>
)
// Station vehicles for a load; vehicles too small or not active are disabled.
function VehicleOptions({ hub, wt }) {
  return (hub?.vehicles || []).map((f) => {
    const ok = vOk(f, wt)
    return (
      <option key={f.id} value={f.id} disabled={!ok}>
        {f.id} · {f.t} · {f.cap} kg{ok ? '' : f.st !== 'Active' ? ' · not active' : ' · too small'}
      </option>
    )
  })
}

function ScheduleModal({ p, hub, onClose, onDone }) {
  const toast = useToast()
  const run = useRun()
  const riders = hub?.riders || []
  const [f, setF] = useState({ day: p.date > todayStr() ? 1 : 0, win: PKWIN.includes(p.win) ? p.win : PKWIN[0], r: p.r?.code || '', v: p.v && p.r ? p.v : '' })
  const [err, setErr] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const save = () => run(async () => {
    const rider = riders.find((x) => x.code === f.r)
    const veh = f.r ? (f.v ? hub.vehicles.find((x) => x.id === f.v) : rider && { st: 'Active', cap: rider.cap }) : null
    if (f.r && !vOk(veh, p.wt)) return setErr(`The crew’s vehicle cannot carry ${p.wt} kg. Choose a bigger vehicle.`)
    try {
      const x = await pickupApi.schedule(p.id, { day: +f.day, win: f.win, riderCode: f.r, vehicleNo: f.r ? f.v : '' })
      toast(`${p.id} scheduled ${x.day ? 'tomorrow' : 'today'} ${x.win}${x.rider ? ` with ${x.rider.name}` : ''}`)
      onDone()
      onClose()
    } catch (e) { setErr(e.message || 'Could not save') }
  })
  return (
    <Modal title={`Schedule ${p.id}`} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Save schedule</Button></>}>
      <p className="mb-3 text-sm text-muted">{p.mer} · {plural(p.pk, 'package')} · {p.wt} kg {p.cargo}</p>
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Date">
          <select className={inputCls} value={f.day} onChange={set('day')}><option value={0}>Today</option><option value={1}>Tomorrow</option></select>
        </Field>
        <Field label="Time window">
          <select className={inputCls} value={f.win} onChange={set('win')}>{PKWIN.map((w) => <option key={w}>{w}</option>)}</select>
        </Field>
        <Field label="Crew">
          <select className={inputCls} value={f.r} onChange={set('r')}>
            <option value="">Assign later</option>
            {riders.map((r) => <option key={r.code} value={r.code}>{r.name} ({plural(r.load, 'pickup')})</option>)}
          </select>
        </Field>
        <Field label="Vehicle">
          <select className={inputCls} value={f.v} onChange={set('v')}>
            <option value="">Crew’s own vehicle</option>
            <VehicleOptions hub={hub} wt={p.wt} />
          </select>
        </Field>
      </div>
      <p className="text-[13.5px] text-muted">Vehicles too small for {p.wt} kg cannot be chosen.</p>
      {err && <p className="mt-2 font-semibold text-accent">{err}</p>}
    </Modal>
  )
}

function FailModal({ p, onClose, onDone }) {
  const toast = useToast()
  const run = useRun()
  const [f, setF] = useState({ why: PKFR[0], nx: PKNX[0], evd: EVIDENCE })
  const [err, setErr] = useState('')
  const save = () => run(async () => {
    if (!f.evd.length) return setErr('Record at least one piece of evidence')
    try {
      await pickupApi.fail(p.id, { why: f.why, nx: f.nx, evd: f.evd })
      toast(`${p.id} recorded as failed`)
      onDone()
      onClose()
    } catch (e) { setErr(e.message || 'Could not save') }
  })
  return (
    <Modal title={`Failed pickup ${p.id}`} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Record failure</Button></>}>
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Reason">
          <select className={inputCls} value={f.why} onChange={(e) => setF({ ...f, why: e.target.value })}>{PKFR.map((x) => <option key={x}>{x}</option>)}</select>
        </Field>
        <Field label="Next availability">
          <select className={inputCls} value={f.nx} onChange={(e) => setF({ ...f, nx: e.target.value })}>{PKNX.map((x) => <option key={x}>{x}</option>)}</select>
        </Field>
      </div>
      <p className="mb-1 text-[13.5px] text-muted">Evidence</p>
      {EVIDENCE.map((x) => (
        <label key={x} className="flex cursor-pointer items-center gap-2.5 py-1">
          <input type="checkbox" className="size-4 accent-ink" checked={f.evd.includes(x)} onChange={(e) => setF({ ...f, evd: e.target.checked ? [...f.evd, x] : f.evd.filter((y) => y !== x) })} />
          {x}
        </label>
      ))}
      {err && <p className="mt-2 font-semibold text-accent">{err}</p>}
    </Modal>
  )
}

// Shared row action state for pages that open Schedule / Fail dialogs.
function usePickupDialogs(d, load) {
  const [dlg, setDlg] = useState(null)
  const toast = useToast()
  const openSchedule = (p) => (p.held ? toast(`${p.mer} is on hold. Release the merchant first.`, true) : setDlg({ k: 'sch', p }))
  const openFail = (p) => setDlg({ k: 'fail', p })
  const close = () => setDlg(null)
  const hub = dlg && d?.hubs?.find((h) => h.id === dlg.p.hub?.id)
  const modal = dlg && (dlg.k === 'sch' ? <ScheduleModal p={dlg.p} hub={hub} onClose={close} onDone={load} /> : <FailModal p={dlg.p} onClose={close} onDone={load} />)
  return { openSchedule, openFail, modal }
}

/* ───────────── Pickup dashboard ───────────── */
export function LivePickupDashboard({ readOnly }) {
  const { d, err, load } = usePk()
  const toast = useToast()
  const run = useRun()
  const [f, setF] = useState({ stn: '', st: '', mer: '' })
  const pickups = d?.rows || []
  const hubs = d?.hubs || []
  const mers = [...new Set(pickups.map((p) => p.mer))].sort()
  // A filter that no longer fits the header scope is ignored.
  const stn = hubs.some((h) => String(h.id) === f.stn) ? f.stn : ''
  const mer = mers.includes(f.mer) ? f.mer : ''
  const rows = pickups.filter((p) => (!stn || String(p.hub?.id) === stn) && (!f.st || p.stat === f.st) && (!mer || p.mer === mer))
  const count = (s, L = pickups) => L.filter((p) => p.stat === s).length

  const allocate = () => run(async () => {
    try {
      const x = await pickupApi.allocate()
      toast(`${plural(x.n, 'pickup')} allocated${x.skipped ? ` · ${x.skipped} need a bigger vehicle` : ''}${x.ended ? ` · ${x.ended} with a window that has already ended` : ''}`, (x.skipped > 0 || x.ended > 0) && x.n === 0) // the server's wording
    } catch (e) { toast(e.message || 'Could not allocate', true) }
    load()
  })
  const exportCsv = () => {
    const head = ['Pickup', 'Merchant', 'Station', 'Window', 'Packages', 'Weight kg', 'Cargo', 'Crew', 'Vehicle', 'Status']
    const lines = rows.map((p) => [p.id, p.mer, p.hub?.name, p.win, p.pk, p.wt, p.cargo, p.r?.name, p.v, p.stat])
    const csv = [head, ...lines].map((r) => r.map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
    const a = document.createElement('a')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.href = url
    a.download = 'pickups.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    toast('Pickups exported')
  }
  const sel = (k, label, opts, value) => (
    <Field label={label}>
      <select className={inputCls} value={value} onChange={(e) => setF({ ...f, [k]: e.target.value })}>
        <option value="">All</option>
        {opts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </Field>
  )

  return (
    <>
      <PageHead
        title="Pickup dashboard"
        sub="Today’s merchant pickups across your stations: pending, assigned, completed and missed."
        actions={
          <>
            {!readOnly && d && <Button variant="yellow" onClick={allocate}>Allocate pending</Button>}
            {d && <Button onClick={exportCsv}>Export</Button>}
          </>
        }
      />
      {err && <ErrCard err={err} load={load} />}
      {!d ? !err && <Empty>Loading…</Empty> : (
        <>
          <Kpis
            items={[
              { v: count('Pending'), l: 'Pending', to: '/pickup-management/pickup-requests' },
              { v: count('Assigned'), l: 'Assigned', to: '/pickup-management/pickup-verification' },
              { v: count('Completed'), l: 'Completed' },
              { v: count('Missed'), l: 'Missed', tone: count('Missed') ? 'r' : '', to: '/pickup-management/failed-pickups' },
              { v: pickups.filter((p) => p.st !== 'Failed').reduce((a, p) => a + p.pk, 0), l: 'Packages expected' },
            ]}
          />
          <Card>
            <div className="grid grid-cols-1 gap-x-3 md:grid-cols-3">
              {sel('stn', 'Station', hubs.map((h) => [String(h.id), h.name]), stn)}
              {sel('st', 'Status', STATS.map((s) => [s, s]), f.st)}
              {sel('mer', 'Merchant', mers.map((m) => [m, m]), mer)}
            </div>
            <p className="text-[13.5px] text-muted">Allocate pending gives each approved pickup to the station crew member with the fewest pickups and a vehicle big enough for the load. Held merchants are skipped.</p>
          </Card>
          <Card title="By station">
            <Table cols={['Station', 'Pending#', 'Assigned#', 'Completed#', 'Missed#', 'Packages#']}>
              {hubs.map((h) => {
                const L = pickups.filter((p) => p.hub?.id === h.id)
                return (
                  <tr key={h.id}>
                    <Td>{h.name}</Td>
                    {STATS.map((s) => <Td key={s} num className={s === 'Missed' && count(s, L) ? 'font-semibold text-accent' : ''}>{count(s, L)}</Td>)}
                    <Td num>{L.reduce((a, p) => a + p.pk, 0)}</Td>
                  </tr>
                )
              })}
            </Table>
          </Card>
          <Card title={plural(rows.length, 'pickup')}>
            {rows.length ? (
              <Table cols={['Pickup', 'Merchant', 'Station', 'Window', 'Cargo', 'Crew and vehicle', 'Status']}>
                {rows.map((p) => (
                  <tr key={p.id}>
                    <Td className="font-mono">{p.id}</Td>
                    <Td><b>{p.mer}</b></Td>
                    <Td>{p.hub?.name}</Td>
                    <Td>{p.win}</Td>
                    <Td><CargoCell p={p} /></Td>
                    <Td>{p.r ? <>{p.r.name}<br /><small className="font-mono text-muted">{p.v || ''}</small></> : '—'}</Td>
                    <Td><PickupBadge p={p} /></Td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No pickups match these filters</Empty>
            )}
          </Card>
        </>
      )}
    </>
  )
}

/* ───────────── Pickup requests ───────────── */
export function LivePickupRequests({ readOnly }) {
  const { d, err, load } = usePk()
  const toast = useToast()
  const run = useRun()
  const navigate = useNavigate()
  const { openSchedule, openFail, modal } = usePickupDialogs(d, load)
  const [newDlg, setNewDlg] = useState(false)
  const [f, setF] = useState({})
  const [nerr, setErr] = useState('')
  const hubs = d?.hubs || []
  const merchants = d?.merchants || []

  const rows = (d?.rows || []).filter((p) => ['Requested', 'Assigned'].includes(p.st)).sort((a, b) => a.ap - b.ap || a.st.localeCompare(b.st))
  const toApprove = rows.filter((p) => !p.ap).length
  const toSchedule = rows.filter((p) => p.ap && p.st === 'Requested').length

  const openNew = () => {
    setF({ mer: merchants[0] ? String(merchants[0].id) : '', stn: String(hubs[0].id), slot: PKSLOTS[0], pk: '5', addr: '' })
    setErr('')
    setNewDlg(true)
  }
  const create = () => run(async () => {
    if (!f.addr.trim()) return setErr('Enter the pickup address')
    const pk = Number(f.pk)
    if (!Number.isInteger(pk) || pk < 1 || pk > 999) return setErr('Packages must be 1 to 999')
    try {
      await pickupApi.create({ merchantId: Number(f.mer), hubId: Number(f.stn), slot: f.slot, packages: pk, address: f.addr.trim() })
      setNewDlg(false)
      toast('Pickup requested')
      load()
    } catch (e) { setErr(e.message || 'Could not create') }
  })
  const approve = (p) => run(async () => {
    try {
      await pickupApi.approve(p.id)
      toast(`${p.id} approved`)
    } catch (e) { toast(e.message || 'Could not approve', true) }
    load()
  })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  return (
    <>
      <PageHead
        title={`${toApprove} to approve, ${toSchedule} to schedule`}
        sub="Pickup requests from the merchant portal, OMS and recurring schedules. Approve new requests, then schedule a time window, crew and vehicle."
        actions={!readOnly && hubs.length > 0 && <Button onClick={openNew}>New request</Button>}
      />
      {err && <ErrCard err={err} load={load} />}
      <Card title="Requests">
        {rows.length ? (
          <Table cols={['Pickup ID', 'Merchant', 'Address', 'Cargo', 'Time window', 'Status', 'Crew', '']}>
            {rows.map((p) => (
              <tr key={p.id}>
                <Td className="font-mono">{p.id}</Td>
                <Td><b>{p.mer}</b>{p.recurring && <><br /><small className="text-muted">Recurring</small></>}</Td>
                <Td>{p.addr}<br /><small className="text-muted">{p.hub?.name}</small></Td>
                <Td><CargoCell p={p} /></Td>
                <Td className="whitespace-nowrap">{p.date > todayStr() ? 'Tomorrow ' : ''}{p.win}</Td>
                <Td><PickupBadge p={p} /></Td>
                <Td className="whitespace-nowrap">{p.r?.name || '—'}</Td>
                <Td>
                  {!readOnly && (
                    <div className="flex flex-wrap justify-end gap-1.5 xl:flex-nowrap">
                      {!p.ap ? (
                        <Button small variant="primary" onClick={() => approve(p)}>Approve</Button>
                      ) : p.st === 'Requested' ? (
                        <Button small variant="primary" onClick={() => openSchedule(p)}>Schedule</Button>
                      ) : (
                        <>
                          <Button small variant="yellow" onClick={() => navigate(`/pickup-management/pickup-verification?id=${p.id}`)}>Verify</Button>
                          <Button small onClick={() => openSchedule(p)}>Change</Button>
                          <Button small onClick={() => openFail(p)}>Failed</Button>
                        </>
                      )}
                    </div>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>{d ? 'No open pickup requests' : 'Loading…'}</Empty>
        )}
      </Card>
      {modal}
      {newDlg && (
        <Modal title="New pickup request" onClose={() => setNewDlg(false)} footer={<Button variant="primary" onClick={create}>Create</Button>}>
          <div className="grid grid-cols-2 gap-x-3">
            <Field label="Merchant"><select className={inputCls} value={f.mer} onChange={set('mer')}>{merchants.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
            <Field label="Station"><select className={inputCls} value={f.stn} onChange={set('stn')}>{hubs.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></Field>
            <Field label="Slot"><select className={inputCls} value={f.slot} onChange={set('slot')}>{PKSLOTS.map((s) => <option key={s}>{s}</option>)}</select></Field>
            <Field label="Packages"><input type="number" min="1" max="999" step="1" className={inputCls} value={f.pk} onChange={set('pk')} /></Field>
          </div>
          <Field label="Pickup address"><input className={inputCls} placeholder="Shop / warehouse address" maxLength={300} value={f.addr} onChange={set('addr')} autoFocus /></Field>
          {nerr && <p className="font-semibold text-accent">{nerr}</p>}
        </Modal>
      )}
    </>
  )
}

/* ───────────── Scheduled pickups ───────────── */
const listSchedules = () => pickupApi.schedules()
export function LiveScheduledPickups({ readOnly }) {
  const { d: pk, load: loadPk } = usePk()
  const { d, err, load } = useLive(listSchedules)
  const toast = useToast()
  const run = useRun()
  const navigate = useNavigate()
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({})
  const [serr, setErr] = useState('')
  const scheds = d?.rows || []
  const pickups = pk?.rows || []
  const hubOf = (s) => pk?.hubs?.find((h) => h.id === s.hub?.id)
  const ti = (new Date().getDay() + 6) % 7 // Monday = 0
  const dayAt = (i) => { const x = new Date(); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() + i - ti); return x.getTime() } // calendar day i of this week
  const reload = () => { load(); loadPk() }

  const generate = () => run(async () => {
    try {
      const x = await pickupApi.generate()
      toast(x.n ? `${plural(x.n, 'request')} created` : x.ended ? 'Today’s pickup windows are already over' : 'Today’s requests already exist')
      navigate('/pickup-management/pickup-requests')
    } catch (e) { toast(e.message || 'Could not create requests', true) }
  })
  const openEdit = (s) => {
    const riders = hubOf(s)?.riders || []
    // the select shows the first vehicle when none is saved: start from it, so what is shown is what is saved
    setF({ days: [...s.days], slot: s.slot, r: s.r?.code || riders[0]?.code || '', v: s.v || hubOf(s)?.vehicles[0]?.id || '' })
    setErr('')
    setDlg(s)
  }
  const saveEdit = () => run(async () => {
    if (!f.days.some(Boolean)) return setErr('Choose at least one day')
    try {
      await pickupApi.editSchedule(dlg.id, { days: f.days, slot: f.slot, riderCode: f.r, vehicleNo: f.v || '' })
      setDlg(null)
      toast('Schedule updated')
      reload()
    } catch (e) { setErr(e.message || 'Could not save') }
  })
  const reserve = (s) => run(async () => {
    if (!s.res && (!s.r || !s.v)) return toast('Choose crew and vehicle first', true)
    try {
      const x = await pickupApi.reserve(s.id)
      toast(x.res ? `${x.r} and ${x.v} reserved for ${x.mer}` : 'Reservation released')
    } catch (e) { toast(e.message || 'Could not save', true) }
    load()
  })
  const setOn = (s, on) => run(async () => {
    try { await pickupApi.setActive(s.id, on) } catch (e) { toast(e.message || 'Could not save', true) }
    load()
  })
  const cell = (i) => (i === ti ? 'bg-brand-soft' : '')

  return (
    <>
      <PageHead
        title="Scheduled pickups"
        sub="Recurring merchant pickups on a weekly calendar, with the crew and vehicle for each. Reserve crew and vehicle so today’s requests are assigned automatically."
        actions={!readOnly && d && <Button variant="yellow" onClick={generate}>Create today’s requests</Button>}
      />
      {err && <ErrCard err={err} load={load} />}
      <Card title="This week">
        <Sub>Reserved schedules are shown in dark. One-off requests show the number for each day.</Sub>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] table-fixed border-collapse text-[13px]">
            <thead>
              <tr>
                <th className="w-[190px] border border-line p-1.5 text-left">Schedule</th>
                {DAYS.map((dd, i) => (
                  <th key={dd} className={`border border-line p-1.5 text-left ${cell(i)}`}>
                    {dd}<br /><small className="font-normal text-muted">{new Date(dayAt(i)).getDate()}</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {scheds.map((s) => (
                <tr key={s.id}>
                  <th className="border border-line p-1.5 text-left font-normal"><b>{s.mer}</b><br /><small className="text-muted">{s.hub?.name}</small></th>
                  {DAYS.map((dd, i) => (
                    <td key={dd} className={`border border-line p-1.5 align-top ${cell(i)}`}>
                      {s.on && s.days[i] ? (
                        <span className={`inline-block rounded-md px-1.5 py-0.5 ${s.res ? 'bg-ink text-white' : 'bg-panel-2'}`}>
                          {s.slot}<br /><small>{(s.r?.name || '').split(' ')[0]}</small>
                        </span>
                      ) : null}
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <th className="border border-line p-1.5 text-left">One-off requests</th>
                {DAYS.map((dd, i) => {
                  const n = pickups.filter((p) => !p.recurring && dayMs(p.date) >= dayAt(i) && dayMs(p.date) < dayAt(i + 1)).length
                  return <td key={dd} className={`border border-line p-1.5 ${cell(i)}`}>{n ? <span className="inline-block rounded-md bg-panel-2 px-1.5 py-0.5">{n}</span> : null}</td>
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="Recurring schedules">
        <Table cols={['Merchant', 'Days', 'Window', 'Expected packages#', 'Crew', 'Vehicle', 'Status', '']}>
          {scheds.map((s) => (
            <tr key={s.id}>
              <Td><b>{s.mer}</b><br /><small className="text-muted">{s.hub?.name}</small></Td>
              <Td>{DAYS.filter((_, i) => s.days[i]).join(', ')}</Td>
              <Td>{s.slot}</Td>
              <Td num>{s.pk}</Td>
              <Td>{s.r?.name || '—'}</Td>
              <Td className="font-mono"><small>{s.v || '—'}</small></Td>
              <Td>{!s.on ? <Badge>Paused</Badge> : s.res ? <Badge tone="g">Reserved</Badge> : <Badge tone="y">Not reserved</Badge>}</Td>
              <Td>
                {!readOnly && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button small onClick={() => openEdit(s)}>Reschedule</Button>
                    <Button small variant={s.res ? 'default' : 'primary'} onClick={() => reserve(s)}>{s.res ? 'Release' : 'Reserve'}</Button>
                    <label className="flex items-center gap-1.5 text-sm">
                      <input type="checkbox" className="size-4 accent-ink" checked={!!s.on} onChange={(e) => setOn(s, e.target.checked)} />
                      Active
                    </label>
                  </div>
                )}
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
      {dlg && (
        <Modal title={`Reschedule ${dlg.mer}`} onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={saveEdit}>Save</Button></>}>
          <p className="mb-1 text-[13.5px] text-muted">Days</p>
          <div className="mb-3 flex flex-wrap gap-3">
            {DAYS.map((dd, i) => (
              <label key={dd} className="flex items-center gap-1.5">
                <input type="checkbox" className="size-4 accent-ink" checked={!!f.days[i]} onChange={(e) => setF({ ...f, days: f.days.map((x, j) => (j === i ? (e.target.checked ? 1 : 0) : x)) })} />
                {dd}
              </label>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-x-3">
            <Field label="Time window"><select className={inputCls} value={f.slot} onChange={(e) => setF({ ...f, slot: e.target.value })}>{PKWIN.map((w) => <option key={w}>{w}</option>)}</select></Field>
            <Field label="Crew"><select className={inputCls} value={f.r} onChange={(e) => setF({ ...f, r: e.target.value })}>{(hubOf(dlg)?.riders || []).map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}</select></Field>
          </div>
          <Field label="Vehicle">
            <select className={inputCls} value={f.v} onChange={(e) => setF({ ...f, v: e.target.value })}>
              <VehicleOptions hub={hubOf(dlg)} wt={dlg.pk * 1.5} />
            </select>
          </Field>
          {serr && <p className="font-semibold text-accent">{serr}</p>}
        </Modal>
      )}
    </>
  )
}

/* ───────────── Bulk pickup ───────────── */
export function LiveBulkPickup({ readOnly }) {
  const { d, err, load } = usePk()
  const toast = useToast()
  const run = useRun()
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({})
  const [berr, setErr] = useState('')
  const pickups = d?.rows || []
  const hubs = d?.hubs || []
  const runPickups = (b) => b.ids.map((id) => pickups.find((p) => p.id === id)).filter(Boolean)
  const hubOf = (id) => hubs.find((h) => h.id === id)

  const cand = pickups.filter((p) => p.st === 'Requested' && p.ap && !p.bulk && !p.held)
  const groups = hubs.map((h) => [h, cand.filter((p) => p.hub?.id === h.id)]).filter(([, L]) => L.length >= 2)
  const runs = d?.bulks || []

  const consolidate = (h, L) => run(async () => {
    if (L.length < 2) return toast('Need at least two pickups', true)
    try {
      const x = await pickupApi.consolidate(h.id, L.map((p) => p.id))
      toast(`${x.n} pickups consolidated into ${x.id}`)
    } catch (e) { toast(e.message || 'Could not consolidate', true) }
    load()
  })
  const assign = () => run(async () => {
    // The list disables vehicles that are too small or inactive; this guards the save as well.
    if (!f.v || !vOk(hubOf(dlg.hubId)?.vehicles.find((x) => x.id === f.v), sumWt(runPickups(dlg)))) return setErr('Choose a vehicle that can carry the combined load')
    try {
      const x = await pickupApi.assignBulk(dlg.id, { riderCode: f.r, vehicleNo: f.v })
      setDlg(null)
      toast(`${dlg.id} assigned to ${x.rider}`)
      load()
    } catch (e) { setErr(e.message || 'Could not assign') }
  })

  return (
    <>
      <PageHead title="Bulk pickup" sub="Consolidate several pickups from the same origin into one collection run, then assign one crew member and a vehicle sized for the combined load." />
      {err && <ErrCard err={err} load={load} />}
      <Kpis
        items={[
          { v: groups.length, l: 'Origins with 2+ pickups' },
          { v: groups.reduce((a, [, L]) => a + L.length, 0), l: 'Pickups that can be combined' },
          { v: runs.filter((b) => b.st === 'Consolidated').length, l: 'Consolidated, to assign' },
          { v: runs.filter((b) => b.st === 'Assigned').length, l: 'Bulk runs assigned' },
        ]}
      />
      <Card title="Ready to consolidate">
        {groups.length ? (
          <Table cols={['Origin', 'Pickups', 'Shipments#', 'Consolidated weight#', 'Vehicle needed', '']}>
            {groups.map(([h, L]) => (
              <tr key={h.id}>
                <Td><b>{h.name}</b><br /><small className="text-muted">{h.city}</small></Td>
                <Td>{L.map((p) => <div key={p.id}><span className="font-mono">{p.id}</span> {p.mer}</div>)}</Td>
                <Td num>{L.reduce((a, p) => a + p.pk, 0)}</Td>
                <Td num>{sumWt(L).toFixed(1)} kg</Td>
                <Td>{vNeed(sumWt(L))}</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => consolidate(h, L)}>Consolidate</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>{d ? 'No origin has more than one approved, unassigned pickup' : 'Loading…'}</Empty>
        )}
      </Card>
      <Card title="Bulk runs">
        {runs.length ? (
          <Table cols={['Bulk ID', 'Origin', 'Pickups#', 'Shipments#', 'Weight#', 'Crew and vehicle', 'Status', '']}>
            {runs.map((b) => {
              const L = runPickups(b)
              return (
                <tr key={b.id}>
                  <Td className="font-mono">{b.id}</Td>
                  <Td>{hubOf(b.hubId)?.name}</Td>
                  <Td num>{L.length}</Td>
                  <Td num>{L.reduce((a, p) => a + p.pk, 0)}</Td>
                  <Td num>{sumWt(L).toFixed(1)} kg</Td>
                  <Td>{b.r ? <>{b.r}<br /><small className="font-mono text-muted">{b.v}</small></> : '—'}</Td>
                  <Td><Badge tone={b.st === 'Assigned' ? 'g' : 'y'}>{b.st}</Badge></Td>
                  <Td>{!readOnly && b.st === 'Consolidated' && <Button small variant="primary" onClick={() => { setF({ r: hubOf(b.hubId)?.riders[0]?.code || '', v: '' }); setErr(''); setDlg(b) }}>Assign</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : (
          <Empty>No bulk runs yet</Empty>
        )}
      </Card>
      {dlg && (
        <Modal title={`Assign ${dlg.id}`} onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={assign}>Assign</Button></>}>
          <p className="mb-3 text-sm text-muted">{plural(dlg.ids.length, 'pickup')} · {sumWt(runPickups(dlg)).toFixed(1)} kg · needs a {vNeed(sumWt(runPickups(dlg))).toLowerCase()} or bigger</p>
          <Field label="Crew"><select className={inputCls} value={f.r} onChange={(e) => setF({ ...f, r: e.target.value })}>{(hubOf(dlg.hubId)?.riders || []).map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}</select></Field>
          <Field label="Vehicle">
            <select className={inputCls} value={f.v} onChange={(e) => setF({ ...f, v: e.target.value })}>
              <option value="">Select</option>
              <VehicleOptions hub={hubOf(dlg.hubId)} wt={sumWt(runPickups(dlg))} />
            </select>
          </Field>
          {berr && <p className="font-semibold text-accent">{berr}</p>}
        </Modal>
      )}
    </>
  )
}

/* ───────────── Pickup verification ───────────── */
export function LivePickupVerification({ readOnly }) {
  const { d, err, load, patch } = usePk()
  const toast = useToast()
  const run = useRun()
  const [params, setParams] = useSearchParams()
  const [code, setCode] = useState('')
  const [short, setShort] = useState('')
  const inputRef = useRef(null)
  const scanQ = useScanQueue()

  const rows = (d?.rows || []).filter((p) => p.st === 'Assigned')
  const p = rows.find((x) => x.id === params.get('id')) ?? rows[0]
  if (!p) return <><PageHead title="Pickup verification" sub={SUB} />{err && <ErrCard err={err} load={load} />}<Empty>{d || err ? 'No assigned pickups to verify' : 'Loading…'}</Empty></>

  const all = Array.from({ length: p.pk }, (_, i) => `${p.id}-${i + 1}`)
  const scanned = p.sc.length
  const notGood = p.sc.filter((b) => (p.cond[b] ?? 'Good') !== 'Good').length

  // a scanner sends the next code at once: the field clears at once and every code is queued, in order
  scanQ.scan = async (raw) => {
    const b = String(raw || '').trim().toUpperCase()
    if (!b) return
    const bad = (msg) => toast(msg, true)
    // '-01' and '-1' are the same package, so the number is normalised before the duplicate check.
    const n = b.startsWith(`${p.id}-`) && /^\d+$/.test(b.slice(p.id.length + 1)) ? +b.slice(p.id.length + 1) : 0
    if (n < 1 || n > p.pk) return bad(`${b} is not part of ${p.id}`)
    const key = `${p.id}-${n}`
    if (p.sc.includes(key)) return bad(`${key} already scanned`)
    try {
      await pickupApi.scan(p.id, key)
      patch(p.id, (x) => ({ ...x, sc: [...x.sc, key], cond: { ...x.cond, [key]: 'Good' } }))
      inputRef.current?.focus()
    } catch (e) { bad(e.message || 'Could not scan'); load() }
  }
  const scan = (raw) => { setCode(''); scanQ.push(raw) }
  const scanNext = () => {
    const b = all.find((x) => !p.sc.includes(x))
    if (!b) return toast('All packages already scanned', true)
    scan(b)
  }
  const setCond = (b, c) => run(async () => {
    try {
      await pickupApi.condition(p.id, b, c)
      patch(p.id, (x) => ({ ...x, cond: { ...x.cond, [b]: c } }))
    } catch (e) { toast(e.message || 'Could not save', true); load() }
  })
  const confirm = () => run(async () => {
    if (!scanned) return toast('Scan at least one package', true)
    if (scanned < p.pk && !short) return toast(`${p.pk - scanned} packages not scanned. Choose a reason for the short pickup.`, true)
    try {
      await pickupApi.confirm(p.id, scanned < p.pk ? short : '')
      setShort('')
      toast(`Handover confirmed: ${scanned}/${p.pk} packages from ${p.mer}${notGood ? ` · ${notGood} not in good condition` : ''}`)
    } catch (e) { toast(e.message || 'Could not confirm', true) }
    load()
  })

  return (
    <>
      <PageHead title="Pickup verification" sub={SUB} />
      {err && <ErrCard err={err} load={load} />}
      <Card>
        <Field label="Pickup">
          <select className={inputCls} value={p.id} onChange={(e) => { setParams({ id: e.target.value }); setShort('') }}>
            {rows.map((x) => <option key={x.id} value={x.id}>{x.id} · {x.mer} · {x.r?.name}</option>)}
          </select>
        </Field>
      </Card>
      <Kpis
        items={[
          { v: p.pk, l: 'Expected' },
          { v: scanned, l: 'Scanned' },
          { v: p.pk - scanned, l: 'Still to scan' },
          { v: notGood, l: 'Not in good condition', tone: notGood ? 'r' : '' },
        ]}
      />
      <Grid>
        <Card title="Scan packages">
          <p className="-mt-1.5 mb-2 text-[13.5px] text-muted">Duplicate and unknown barcodes are rejected.</p>
          <Field label="Barcode">
            <input ref={inputRef} className={`${inputCls} font-mono`} placeholder="Scan or type, then Enter" autoComplete="off" value={code} disabled={readOnly} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && scan(code)} />
          </Field>
          {!readOnly && <div className="mb-3"><Button small onClick={scanNext}>Scan next package</Button></div>}
          <Table cols={['Barcode', 'Scanned', 'Condition']}>
            {all.map((b) => {
              const on = p.sc.includes(b)
              return (
                <tr key={b}>
                  <Td className="font-mono">{b}</Td>
                  <Td>{on ? <b className="text-ok">Yes</b> : '—'}</Td>
                  <Td>
                    {on && (
                      <select aria-label="Condition" className="min-h-8 rounded-md border border-line px-1.5 text-sm" value={p.cond[b] ?? 'Good'} disabled={readOnly} onChange={(e) => setCond(b, e.target.value)}>
                        {PKCOND.map((c) => <option key={c}>{c}</option>)}
                      </select>
                    )}
                  </Td>
                </tr>
              )
            })}
          </Table>
        </Card>
        <Card title="Confirm handover">
          <dl className="mb-3 grid grid-cols-[100px_1fr] gap-y-1 text-[14.5px]">
            {[['Merchant', p.mer], ['Address', p.addr], ['Crew', p.r?.name], ['Vehicle', p.v || '—'], ['Window', p.win]].map(([k, v]) => (
              <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
          {scanned < p.pk && (
            <Field label="Reason for short pickup">
              <select className={inputCls} value={short} disabled={readOnly} onChange={(e) => setShort(e.target.value)}>
                <option value="">Select</option>
                {SHORT.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          )}
          {!readOnly && <Button variant="primary" onClick={confirm}>Confirm handover</Button>}
        </Card>
      </Grid>
    </>
  )
}

/* ───────────── Failed pickups ───────────── */
export function LiveFailedPickups({ readOnly }) {
  const { d, err, load, patch } = usePk()
  const toast = useToast()
  const run = useRun()
  const { openFail, modal } = usePickupDialogs(d, load)
  const rows = (d?.rows || []).filter((p) => p.stat === 'Missed')

  const edit = (p, k, v) => run(async () => {
    try {
      await pickupApi.editFailure(p.id, { [k]: v })
      patch(p.id, (x) => ({ ...x, [k]: v }))
    } catch (e) { toast(e.message || 'Could not save', true); load() }
  })
  const retry = (p) => run(async () => {
    try {
      const x = await pickupApi.retry(p.id)
      toast(`Retry ${x.retry} booked for ${x.nx}`)
    } catch (e) { toast(e.message || 'Could not book the retry', true) }
    load()
  })
  const escalate = (p) => run(async () => {
    try {
      await pickupApi.escalate(p.id)
      toast(`Escalated to the ${p.mer} account manager`)
    } catch (e) { toast(e.message || 'Could not escalate', true) }
    load()
  })

  return (
    <>
      <PageHead
        title={plural(rows.length, 'missed pickup')}
        sub="Failed pickups and pickups whose window has passed. Record the reason and next availability, then retry or escalate to the merchant’s account manager."
      />
      {err && <ErrCard err={err} load={load} />}
      {rows.length ? (
        rows.map((p) => (
          <Card key={p.id}>
            <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-[19px] font-bold leading-tight"><span className="font-mono">{p.id}</span> · {p.mer}</h2>
                <p className="mt-0.5 text-[13.5px] text-muted">{p.hub?.name} · {p.win} · {p.r?.name || 'no crew'} · {plural(p.pk, 'package')}</p>
              </div>
              <PickupBadge p={p} />
            </div>
            {p.st === 'Assigned' ? (
              <>
                <p className="mb-2 text-[13.5px] text-muted">The pickup window has passed without a scan.</p>
                {!readOnly && <Button variant="primary" small onClick={() => openFail(p)}>Record failure</Button>}
              </>
            ) : (
              <>
                <div className="flex flex-wrap gap-3">
                  <label className="flex flex-col gap-1 text-[13.5px] text-muted">
                    Reason
                    <select className={selCls} value={p.why || PKFR[0]} disabled={readOnly} onChange={(e) => edit(p, 'why', e.target.value)}>{PKFR.map((x) => <option key={x}>{x}</option>)}</select>
                  </label>
                  <label className="flex flex-col gap-1 text-[13.5px] text-muted">
                    Next availability
                    <select className={selCls} value={p.nx || PKNX[2]} disabled={readOnly} onChange={(e) => edit(p, 'nx', e.target.value)}>{PKNX.map((x) => <option key={x}>{x}</option>)}</select>
                  </label>
                </div>
                <p className="mt-2 text-[13.5px] text-muted">Evidence: {p.evd?.length ? p.evd.join(' · ') : 'None recorded'}</p>
                {p.retry && <p className="text-sm font-semibold text-ok">Retry booked as {p.retry}</p>}
                {p.esc && <p className="text-[13.5px] text-muted">Escalated to {p.esc.to} at {fT(p.esc.t)}</p>}
                {!readOnly && (
                  <div className="mt-2 flex gap-2">
                    {!p.retry && <Button small variant="primary" onClick={() => retry(p)}>Retry</Button>}
                    {!p.esc && <Button small onClick={() => escalate(p)}>Escalate</Button>}
                  </div>
                )}
              </>
            )}
          </Card>
        ))
      ) : (
        <Empty>{d || err ? 'No missed pickups' : 'Loading…'}</Empty>
      )}
      {modal}
    </>
  )
}

/* ───────────── Merchant readiness ───────────── */
const listMerchants = () => pickupApi.merchants()
export function LiveMerchantReadiness({ readOnly }) {
  const { d, err, load } = useLive(listMerchants)
  const toast = useToast()
  const run = useRun()
  const rows = d?.rows || []
  const held = rows.filter((r) => r.hold).length
  const act = (fn, msg) => run(async () => {
    try {
      await fn()
      toast(msg)
    } catch (e) { toast(e.message || 'Could not save', true) }
    load()
  })
  const hold = (r) => act(() => pickupApi.hold(r.id), `Pickups held for ${r.m}`)
  const release = (r) => act(() => pickupApi.release(r.id), `Pickups released for ${r.m}`)
  const notify = (r) => act(() => pickupApi.notify(r.id), `Reminder sent to ${r.m}: prepare and pack orders before pickup`)

  return (
    <>
      <PageHead
        title="Merchant readiness"
        sub="Whether merchants have prepared and packed orders before the pickup crew arrives. Hold pickups for merchants who are not ready, release them when they are, and send reminders."
      />
      {err && <ErrCard err={err} load={load} />}
      <Kpis
        items={[
          { v: rows.filter((r) => r.pct >= 80).length, l: 'Merchants ready' },
          { v: rows.filter((r) => r.pct < 80).length, l: 'Not ready' },
          { v: held, l: 'On hold', tone: 'r' },
          { v: rows.reduce((a, r) => a + r.n, 0), l: 'Orders waiting on merchants' },
        ]}
      />
      <Card title="Merchants">
        <p className="-mt-1.5 mb-2 text-[13.5px] text-muted">Readiness counts merchant-shipped orders marked “ready to ship” in OMS. A held merchant’s pickups cannot be assigned.</p>
        {d ? (
          <Table cols={['Merchant', 'Orders preparing#', 'Packed and ready#', 'Package readiness', 'Open pickups#', 'Status', '']}>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td><b>{r.m}</b>{r.notified && <><br /><small className="text-muted">Reminded {ago(new Date(r.notified).getTime())} ago</small></>}</Td>
                <Td num>{r.n - r.ready}</Td>
                <Td num>{r.ready}</Td>
                <Td className="min-w-[140px]"><Meter value={r.pct} /></Td>
                <Td num>{r.open}</Td>
                <Td>{r.hold ? <Badge tone="r">On hold</Badge> : r.pct >= 80 ? <Badge tone="g">Ready</Badge> : <Badge tone="y">Preparing</Badge>}</Td>
                <Td>
                  {!readOnly && (
                    <div className="flex gap-1.5">
                      {r.hold ? <Button small variant="primary" onClick={() => release(r)}>Release</Button> : <Button small onClick={() => hold(r)}>Hold</Button>}
                      <Button small onClick={() => notify(r)}>Notify</Button>
                    </div>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        ) : !err && <Empty>Loading…</Empty>}
      </Card>
    </>
  )
}

/* ───────────── First-mile collection ───────────── */
export function LiveFirstMileCollection({ readOnly }) {
  const { d, err, load } = usePk()
  const toast = useToast()
  const run = useRun()
  const runs = {}
  ;(d?.rows || []).filter((p) => p.r).forEach((p) => (runs[`${p.hub.id}|${p.r.code}`] ??= []).push(p))

  const handOver = (L) => run(async () => {
    try {
      await pickupApi.handover(L[0].hub.id, L[0].r.code)
      toast('Handed over to FC')
    } catch (e) { toast(e.message || 'Could not hand over', true) }
    load()
  })

  return (
    <>
      <PageHead title="First-mile collection" sub="Each rider’s pickup run: packages collected and handed over to the fulfilment centre." />
      {err && <ErrCard err={err} load={load} />}
      {Object.keys(runs).length ? (
        <Card title="Pickup runs">
          <Table cols={['Rider', 'Station', 'Pickups#', 'Packages collected#', 'Handed over', '']}>
            {Object.entries(runs).map(([key, L]) => {
              const picked = L.filter((p) => p.st === 'Picked')
              const got = L.reduce((a, p) => a + (p.got || 0), 0)
              const done = picked.length > 0 && picked.every((p) => p.ho)
              return (
                <tr key={key}>
                  <Td><b>{L[0].r.name}</b></Td>
                  <Td>{L[0].hub.name}</Td>
                  <Td num>{`${L.length} (${picked.length} done)`}</Td>
                  <Td num>{got}</Td>
                  <Td>{done ? <Badge tone="g">Handed over {fT(Math.max(...picked.map((p) => new Date(p.ho).getTime())))}</Badge> : got ? <Badge tone="y">With rider</Badge> : '—'}</Td>
                  <Td>{!readOnly && !done && got > 0 && <Button small variant="primary" onClick={() => handOver(L)}>Hand over to FC</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        </Card>
      ) : (
        <Empty>{d || err ? 'No pickup runs' : 'Loading…'}</Empty>
      )}
      {!readOnly && d?.hubs?.length > 0 && <SelfDrop hubs={d.hubs} />}
    </>
  )
}

/* Self-drop: a Delivez Biz sender brings a booked shipment to the station (no pickup run). The LR or tracking no. is
   scanned and the shipment is taken in here: ready for the last mile, or waiting for line-haul to its own station. */
function SelfDrop({ hubs }) {
  const [hub, setHub] = useState(() => String(hubs[0].id))
  const [v, setV] = useState('')
  const [fb, setFb] = useState(null)
  const ref = useRef(null)
  const scanQ = useScanQueue()
  scanQ.scan = async (code, h) => {
    try {
      const r = await pickupApi.selfDrop(Number(h), code)
      setFb({ ok: true, msg: `${r.orderId} taken in at ${r.hub}${r.stage === 'linehaul' ? ` · waits for line-haul${r.dest ? ` to ${r.dest}` : ''}` : ' · ready for the last mile'}` })
    } catch (e) { setFb({ ok: false, msg: e.message }) }
    ref.current?.focus()
  }
  scanQ.onError = (e) => setFb({ ok: false, msg: e.message })
  const go = () => {
    const code = v.trim()
    if (!code) return
    setV('')
    scanQ.push(code, hub)
  }
  const cur = hubs.find((h) => String(h.id) === hub) ? hub : String(hubs[0].id)
  return (
    <Card title="Self-drop at the station">
      <Sub>A Delivez Biz sender brings a booked shipment to the station: scan its LR or tracking number to take it in.</Sub>
      <div className="grid gap-x-3 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
        <Field label="Station"><select className={inputCls} value={cur} onChange={(e) => setHub(e.target.value)}>{hubs.map((h) => <option key={h.id} value={h.id}>{h.name}{h.city ? `, ${h.city}` : ''}</option>)}</select></Field>
        <Field label="Scan LR / tracking no."><input ref={ref} className={inputCls} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} placeholder="EZLRNO… or tracking no." /></Field>
      </div>
      {fb && <p role={fb.ok ? 'status' : 'alert'} className={`text-sm font-semibold ${fb.ok ? 'text-ok' : 'text-accent'}`}>{fb.msg}</p>}
    </Card>
  )
}
