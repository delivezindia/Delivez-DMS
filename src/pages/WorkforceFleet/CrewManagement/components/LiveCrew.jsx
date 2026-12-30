// Crew management on live data (api mode), Group A: crew directory (with adding sort associates and supervisors),
// crew profile and employee records. Same screens and wording as the reference. Riders come from Riders (dms_rider);
// documents, employment and the rest live on the server (Backend src/dms/services/crew.js).
// Today's status, attendance and shifts come from Group B (services/crewTime.js). Assets, skills, incidents and
// payroll inputs arrive with Group C: until then those tabs show no rows or "—".
import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { crewApi } from '@/services/dmsApi.js'
import { useLive, useStep, Waiting } from '@/pages/OrderToDelivery/TransportManagement/components/LiveTransport.jsx'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Field, Kpis, Modal, PageHead, Table, Td, inputCls } from '@/components/ui'
import { fD, fT, fmtN } from '@/utils/format.js'
import { ASSETS, CR_UI, hrs } from '../services/crew.js'
import { Avatar, KV } from './parts.jsx'
import { DAY } from './shared.jsx'

const NA = '—'
const ms = (s) => (s ? new Date(`${String(s).slice(0, 10)}T00:00:00`).getTime() : 0)
const istToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const LB = { M: 'Morning', E: 'Evening', N: 'Night', OFF: 'Off', LV: 'Leave' }
const tm = (t) => fT(t).split(', ').pop()
const attTone = (a) => (a === 'Present' ? 'g' : a === 'Late' ? 'y' : ['Weekly off', 'Not yet in'].includes(a) ? 'n' : 'r')
const desig = (r) => (r === 'Rider' ? 'Delivery associate' : r === 'Sorter' ? 'Sort associate' : 'Station supervisor')
const hubL = (h) => (h?.city ? `${h.name}, ${h.city}` : h?.name || NA)
const docTone = (s) => (s === 'Verified' ? 'g' : s === 'Not required' ? 'n' : s === 'Pending' ? 'y' : 'r')
const ok = (d) => ['Verified', 'Not required'].includes(d.st)
const match = (q) => (c) => !q || c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q)
const av = (c) => ({ id: c.id, n: c.name })
const useCrewList = () => useLive(crewApi.list)
const wait = (L, title, sub) => (!L.d ? <Waiting title={title} sub={sub} err={L.err} load={L.load} /> : null)

/* ---------- Crew directory ---------- */
function AddEmployee({ d, onClose, onDone }) {
  const [f, setF] = useState({ name: '', mobile: '', type: 'Full-time', role: 'Sorter', hubId: d.hubs[0]?.id ?? '', shift: d.shifts[0] ?? '', joinedOn: istToday() })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const save = async () => {
    if (busy) return
    setBusy(true)
    setErr('')
    try {
      onDone(await crewApi.add({ ...f, hubId: Number(f.hubId) }))
    } catch (e) {
      setErr(e.message || 'Could not save')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title="Add employee" onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy} onClick={save}>Add employee</Button></>}>
      <Field label="Name"><input className={inputCls} value={f.name} onChange={set('name')} autoComplete="off" /></Field>
      <Field label="Mobile"><input className={inputCls} value={f.mobile} onChange={set('mobile')} inputMode="numeric" autoComplete="off" /></Field>
      <Field label="Employment type"><select className={inputCls} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value, role: e.target.value !== 'Reliever' && f.role === 'Rider' ? 'Sorter' : f.role })}><option value="Full-time">Full-time employee</option><option value="Reliever">Reliever</option></select></Field>
      <Field label="Designation"><select className={inputCls} value={f.role} onChange={set('role')}>{(f.type === 'Reliever' ? ['Rider', 'Sorter', 'Supervisor'] : ['Sorter', 'Supervisor']).map((r) => <option key={r} value={r}>{desig(r)}</option>)}</select></Field>
      <Field label="Hub"><select className={inputCls} value={f.hubId} onChange={set('hubId')}>{d.hubs.map((h) => <option key={h.id} value={h.id}>{hubL(h)}</option>)}</select></Field>
      <Field label="Shift"><select className={inputCls} value={f.shift} onChange={set('shift')}>{d.shifts.map((s) => <option key={s} value={s}>{s}</option>)}</select></Field>
      <Field label="Joining date"><input type="date" className={inputCls} value={f.joinedOn} max={istToday()} onChange={set('joinedOn')} /></Field>
      {err && <p role="alert" className="mt-2 font-semibold text-accent">{err}</p>}
    </Modal>
  )
}

export function LiveCrewDirectory({ readOnly }) {
  const L = useCrewList()
  const { toast } = useStep(L.load)
  const nav = useNavigate()
  const [dlg, setDlg] = useState(false)
  const w = wait(L, 'Crew directory', 'Delivez Crew directory: every rider, sort associate and supervisor on the payroll, with today’s status.')
  if (w) return w
  const C = L.d.crew.filter((c) => c.status === 'active')
  const Lc = C.filter(match(CR_UI.q.toLowerCase()))
  const open = (c) => {
    CR_UI.p = c.id
    CR_UI.tab = 'Overview'
    nav('/crew-management/crew-profile')
  }
  return (
    <>
      <PageHead title={`${C.length} employees`} sub="Delivez Crew directory: every rider, sort associate and supervisor on the payroll, with today’s status." actions={!readOnly && L.d.hubs.length > 0 && <Button onClick={() => setDlg(true)}>Add employee</Button>} />
      <Card>
        <label className="flex max-w-md flex-col gap-1 text-[13.5px] text-muted">Search<input className={inputCls} placeholder="Name or employee ID" value={CR_UI.q} onChange={(e) => { CR_UI.q = e.target.value; bump() }} /></label>
      </Card>
      <Card title="Employees">
        <Table empty cols={['Employee', 'Designation', 'Hub', 'Today', 'Shift', '']}>
          {Lc.map((c) => (
            <tr key={c.id}>
              <Td><b>{c.name}</b><br /><small className="font-mono text-muted">{c.id}</small></Td>
              <Td>{c.role}</Td><Td>{c.hub.name || NA}</Td>
              <Td>{c.today ? <Badge tone={attTone(c.today)}>{c.today}</Badge> : NA}</Td><Td><small>{c.shift || NA}</small></Td>
              <Td><Button small onClick={() => open(c)}>Profile</Button></Td>
            </tr>
          ))}
        </Table>
      </Card>
      {dlg && <AddEmployee d={L.d} onClose={() => setDlg(false)} onDone={(r) => { setDlg(false); toast(r?.msg || ''); L.load() }} />}
    </>
  )
}

/* ---------- Crew profile ---------- */
const CRT = ['Overview', 'Employment', 'Attendance', 'Shift schedule', 'Assigned tasks', 'Vehicle', 'Assets', 'Skills', 'Performance', 'Incidents', 'Payroll interface', 'Documents']
const slaL = (t) => {
  if (!t) return NA
  const h = (new Date(t).getTime() - Date.now()) / 36e5
  return h < 0 ? <span className="text-accent">{Math.round(-h)} h late</span> : `${Math.round(h)} h left`
}
// the pay period running today for a cycle (weekly Mon–Sun, fortnightly 1st–15th / 16th–month end, monthly)
function period(cycle) {
  const [y, m, d] = istToday().split('-').map(Number)
  const t = new Date(y, m - 1, d).getTime()
  if (cycle === 'Weekly') {
    const a = t - ((new Date(t).getDay() + 6) % 7) * DAY
    return [a, a + 6 * DAY]
  }
  const end = new Date(y, m, 0).getTime()
  if (cycle === 'Fortnightly') return d <= 15 ? [new Date(y, m - 1, 1).getTime(), new Date(y, m - 1, 15).getTime()] : [new Date(y, m - 1, 16).getTime(), end]
  return [new Date(y, m - 1, 1).getTime(), end]
}

function ProfileTab({ c, tab, d }) {
  const rider = c.role === 'Rider'
  const pc = d.payCycle[c.role] || [NA, NA]
  if (tab === 'Overview')
    return (
      <div className="flex flex-wrap items-start gap-5">
        <Avatar c={av(c)} />
        <KV rows={[['Employee ID', <span key="e" className="font-mono">{c.id}</span>], ['Name', c.name], ['Designation', desig(c.role)], ['Assigned hub', hubL(c.hub)], ['Today', `${c.time?.today?.status || NA} · ${c.shift || NA}`], ['Reports to', c.supervisor ? c.supervisor.name : 'City operations manager']]} />
      </div>
    )
  if (tab === 'Employment') {
    const j = ms(c.joinedOn)
    const ten = Math.max(0, Date.now() - j)
    return <KV rows={[['Employment status', c.status === 'active' ? 'Active' : 'Inactive'], ['Employment type', c.type === 'Full-time' ? 'Full-time employee on Delivez payroll' : c.type], ['Department', d.dept[c.role] || NA], ['Joining date', j ? fD(j) : NA], ['Tenure', j ? `${Math.floor(ten / (365 * DAY))} years ${Math.floor((ten % (365 * DAY)) / (30 * DAY))} months` : NA], ['Payroll cycle', `${pc[0]} · ${pc[1]}`], ['HR system of record', 'HRMS (employee master, salary, statutory)']]} />
  }
  if (tab === 'Attendance')
    return (
      <Table empty cols={['Date', 'Status', 'Check-in', 'Check-out', 'Break#', 'Overtime#']}>
        {(c.time?.att ?? []).map((x) => (
          <tr key={x.day}>
            <Td>{fD(ms(x.day))}</Td><Td><Badge tone={attTone(x.status)}>{x.status}</Badge></Td>
            <Td>{x.in ? tm(x.in) : NA}</Td>
            <Td>{x.out ? tm(x.out) : x.in ? 'On duty' : NA}</Td>
            <Td num>{x.in ? `${x.br} min` : NA}</Td><Td num>{x.ot ? hrs(x.ot) : NA}</Td>
          </tr>
        ))}
      </Table>
    )
  if (tab === 'Shift schedule')
    return (
      <>
        <KV rows={[['Usual shift', c.shift || NA], ['Weekly off', c.weeklyOff != null ? DAYS[c.weeklyOff] ?? NA : NA], ['Overtime last 7 days', c.time ? hrs(c.time.ot7) : NA]]} />
        <div className="mt-3 grid grid-cols-7 gap-1">
          {(c.time?.roster ?? []).map(({ day, shift: r }) => {
            const d = new Date(`${day}T00:00:00Z`)
            return <div key={day} className={`rounded-md border border-line p-1.5 text-center ${r === 'OFF' || r === 'LV' ? 'bg-panel-2 text-muted' : 'bg-white'}`}><small className="block text-[12px] text-muted">{DAYS[(d.getUTCDay() + 6) % 7]} {d.getUTCDate()}</small><b className="text-[13px]">{LB[r] || r}</b></div>
          })}
        </div>
      </>
    )
  if (tab === 'Assigned tasks') {
    const T = c.tasks
    if (!rider || !T) return <Empty>{c.role === 'Sorter' ? 'Works sort lines; tasks are assigned by bay in Hub Operations.' : 'Supervises the station; no delivery tasks.'}</Empty>
    return (
      <>
        <Card title={`Deliveries · ${T.deliveries.length}`}>{T.deliveries.length ? <Table cols={['Shipment', 'Address', 'SLA']}>{T.deliveries.map((o) => <tr key={o.awb}><Td>{o.orderId ? <AwbLink o={{ id: o.orderId, awb: o.awb }} /> : <span className="font-mono">{o.awb}</span>}</Td><Td><small>{o.pin || NA}</small></Td><Td>{slaL(o.sla)}</Td></tr>)}</Table> : <Empty>No deliveries out now</Empty>}</Card>
        <Card title={`Pickups · ${T.pickups.length}`}>{T.pickups.length ? <Table cols={['Pickup', 'Merchant', 'Window']}>{T.pickups.map((p) => <tr key={p.id}><Td className="font-mono">{p.id}</Td><Td>{p.mer}</Td><Td>{p.win || NA}</Td></tr>)}</Table> : <Empty>No pickups assigned</Empty>}</Card>
        <Card title={`Transfers · ${T.transfers.length}`}><Empty>No transfers</Empty></Card>
      </>
    )
  }
  if (tab === 'Vehicle') {
    const f = c.vehicle
    if (!f) return <Empty>No company vehicle assigned</Empty>
    return (
      <>
        <KV rows={[['Vehicle', <><span className="font-mono">{f.regNo}</span> · {f.type || NA}</>], ['Ownership', f.ownership || NA], ['Status', f.status || NA], ['Odometer', f.odo != null ? `${fmtN(f.odo)} km` : NA]]} />
        <Table empty cols={['Date', 'Handed out', 'Returned', 'Condition']} />
      </>
    )
  }
  if (tab === 'Assets')
    return (
      <Table empty cols={['Asset', 'Asset ID', 'Issued', 'Condition']}>
        {ASSETS.map(([k, l]) => <tr key={k}><Td>{l}</Td><Td className="font-mono">{NA}</Td><Td><span className="text-[#b35c00]">Not issued</span></Td><Td>{NA}</Td></tr>)}
      </Table>
    )
  if (tab === 'Skills') return <Table empty cols={['Training or certification', 'Status', 'Valid until']} />
  if (tab === 'Performance') {
    if (!rider || !c.work) return <KV rows={[['Shifts on time (30 days)', NA], ['Sort accuracy', NA], ['Safety incidents', NA]]} />
    const { delivered: D, failed: N } = c.work
    const succ = D + N ? Math.round((D / (D + N)) * 100) : 0
    return (
      <>
        <Kpis items={[{ v: `${succ}%`, l: 'Delivery success', tone: succ >= 90 ? 'g' : 'y' }, { v: (D / Math.max(1, 7 * 8)).toFixed(1), l: 'Drops per working hour' }, { v: NA, l: 'Quality score' }, { v: NA, l: 'Safety' }]} />
        <KV rows={[['Delivered (7 days)', D], ['Failed attempts', N], ['Complaints', NA], ['Incidents', NA]]} />
      </>
    )
  }
  if (tab === 'Incidents') return <Empty>No accidents, complaints, emergencies or investigations</Empty>
  if (tab === 'Payroll interface') {
    const p = period(pc[0])
    return (
      <>
        <KV rows={[['Pay period', `${fD(p[0])} – ${fD(p[1])} (${String(pc[0]).toLowerCase()})`], ['Approved attendance', NA], ['Approved duty hours', NA], ['Overtime hours', NA], ['Eligible incentive', rider ? NA : 'Not applicable'], ['HRMS sync', NA]]} />
        <p className="mt-2 text-[13.5px] text-muted">The DMS sends verified attendance, hours and incentive eligibility. Salary, deductions and statutory contributions are calculated in the HRMS.</p>
      </>
    )
  }
  return (
    <Table empty cols={['Document', 'Status', 'Expires']}>
      {c.docs.map((x) => <tr key={x.kind}><Td>{x.label}</Td><Td><Badge tone={docTone(x.st)}>{x.st}</Badge></Td><Td>{x.till ? fD(ms(x.till)) : NA}</Td></tr>)}
    </Table>
  )
}

export function LiveCrewProfile() {
  const L = useCrewList()
  const all = L.d?.crew ?? []
  const C = all.filter((x) => x.status === 'active' || x.id === CR_UI.p)
  const code = C.some((x) => x.id === CR_UI.p) ? CR_UI.p : C[0]?.id ?? ''
  const fn = useCallback(() => (code ? crewApi.profile(code) : Promise.resolve(null)), [code])
  const P = useLive(fn)
  const w = wait(L, 'Crew profile', 'Delivez Crew are employees on payroll, not gig partners.')
  if (w) return w
  if (!code) return <><PageHead title="Crew profile" sub="Delivez Crew are employees on payroll, not gig partners." /><Card><Empty>No crew in scope</Empty></Card></>
  if (CR_UI.p !== code) CR_UI.p = code
  const c = P.d && P.d.id === code ? P.d : null
  const head = C.find((x) => x.id === code)
  const t = CR_UI.tab || 'Overview'
  const q = CR_UI.q.toLowerCase()
  return (
    <>
      <PageHead
        title={head.name}
        sub={`${head.id} · ${desig(head.role)} · ${hubL(head.hub)}. Delivez Crew are employees on payroll, not gig partners.`}
        actions={<select aria-label="Employee" className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" value={code} onChange={(e) => { CR_UI.p = e.target.value; bump() }}>{C.filter((x) => match(q)(x) || x.id === code).map((x) => <option key={x.id} value={x.id}>{x.name} · {x.role} · {x.hub.name}</option>)}</select>}
      />
      <Segment value={t} onChange={(k) => { CR_UI.tab = k; bump() }} items={CRT.map((x) => [x, x])} />
      <Card title={t}>{c ? <ProfileTab c={c} tab={t} d={L.d} /> : <p className="text-[14.5px] text-muted">{P.err || 'Loading…'}</p>}</Card>
    </>
  )
}

/* ---------- Employee records ---------- */
export function LiveEmployeeRecords({ readOnly }) {
  const L = useCrewList()
  const { busy, go } = useStep(L.load)
  const w = wait(L, 'Employee records', 'Document, licence and background verification status for every employee. The employee master and documents live in HRMS; DMS shows only verification status, never ID numbers.')
  if (w) return w
  const D = L.d.crew.filter((c) => c.status === 'active')
  const E = L.d.docs
  const bad = (x) => ['Expired', 'Rejected'].includes(x.st)
  return (
    <>
      <PageHead title="Employee records" sub="Document, licence and background verification status for every employee. The employee master and documents live in HRMS; DMS shows only verification status, never ID numbers." />
      <Kpis items={[
        { v: D.filter((x) => x.docs.every(ok)).length, l: 'Fully verified', tone: 'g' },
        { v: D.filter((x) => x.docs.some((y) => y.st === 'Pending')).length, l: 'Pending' },
        { v: D.filter((x) => x.docs.some(bad)).length, l: 'Expired or rejected', tone: 'r' },
      ]} />
      <Card title="Verification">
        <Table empty cols={['Employee', ...E.map((e) => e[1]), '']}>
          {D.map((c) => {
            const n = c.docs.filter((x) => !ok(x)).length
            return (
              <tr key={c.id} className={c.docs.some(bad) ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td><b>{c.name}</b><br /><small className="font-mono text-muted">{c.id} · {c.role} · joined {c.joinedOn ? fD(ms(c.joinedOn)) : NA}</small></Td>
                {c.docs.map((x) => <Td key={x.kind}><Badge tone={docTone(x.st)}>{x.st}</Badge>{x.till ? <><br /><small>till {fD(ms(x.till))}</small></> : null}</Td>)}
                <Td>{n > 0 && !readOnly && <Button small disabled={busy} onClick={() => go(() => crewApi.verify(c.id), (r) => r?.msg || '')}>Re-verify ({n})</Button>}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Expired licence or failed police verification stops the employee from being assigned work.</p>
      </Card>
      <Card title="HRMS integration">
        <Table cols={['Direction', 'Data', 'Frequency', 'Last sync']}>
          {[['HRMS → DMS', 'Employee master, roles, stations, leave balances, payroll calendar', 'Hourly'], ['DMS → HRMS', 'Verified attendance and identity check-ins', 'Every 15 min'], ['DMS → HRMS', 'Hours, overtime, duty-limit breaches', 'Daily 23:30'], ['DMS → HRMS', 'Locked payroll inputs per cycle', 'Per cycle'], ['DMS → HRMS', 'Training, incidents, asset issue and loss', 'Daily']].map((r) => <tr key={r[1]}><Td><b>{r[0]}</b></Td><Td>{r[1]}</Td><Td>{r[2]}</Td><Td>{NA}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Payroll, statutory contributions and personal documents are managed only in HRMS.</p>
      </Card>
    </>
  )
}
