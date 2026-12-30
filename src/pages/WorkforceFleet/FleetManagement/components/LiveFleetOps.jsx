// Fleet management on live data (api mode), Group B: daily inspection, preventive maintenance, maintenance calendar,
// service job cards and breakdowns, on the vehicles of the fleet master. Same screens and wording as the reference.
// A failed inspection item or an open job card keeps the vehicle in the workshop until the job is closed; a
// breakdown raises a Control Tower alert. Rules live on the server (Backend src/dms/services/fleetOps.js).
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { bump } from '@/data/store.js'
import { fleetApi } from '@/services/dmsApi.js'
import { lcAgo } from '@/pages/OrderToDelivery/CourierBags/components/parts.jsx'
import { useLive, useStep, Waiting } from '@/pages/OrderToDelivery/TransportManagement/components/LiveTransport.jsx'
import { Badge, Button, Card, Empty, Field, Kpis, Modal, PageHead, Table, Td, inputCls } from '@/components/ui'
import { fD, fT, fmtN, inr } from '@/utils/format.js'
import { FLEET_UI, daysTo } from '../services/fleet.js'
import { ClassTabs, KV, sel } from './parts.jsx'

const DAY = 864e5
const day0 = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime()
const ms = (s) => (s ? new Date(s).getTime() : 0)
const left = (v) => (v.nextKm == null ? null : v.nextKm - (v.odo || 0))

function useMaint(byClass = true) {
  const live = useLive(fleetApi.maintenance)
  const all = live.d?.vehicles ?? []
  const V = byClass && FLEET_UI.cls ? all.filter((v) => v.cls === FLEET_UI.cls) : all
  return { ...live, all, V }
}
const wait = (L, title, sub) => (!L.d ? <Waiting title={title} sub={sub} err={L.err} load={L.load} /> : null)

/* ---------- Daily inspection ---------- */
export function LiveDailyInspection({ readOnly }) {
  const L = useMaint()
  const { go, busy } = useStep(L.load)
  const [form, setForm] = useState(null) // { v, k, ok: [] }
  const w = wait(L, 'Daily inspection', 'Pre-trip and post-trip condition checks. A failed item grounds the vehicle until it is fixed.')
  if (w) return w
  const V = L.V
  const pre = V.filter((v) => v.pre)
  const def = V.filter((v) => v.pre?.defects || v.post?.defects)
  const cell = (x) => (x ? <>{x.defects ? <span className="font-semibold text-accent">Defect</span> : <span className="text-ok">Passed</span>} · {fT(x.at).split(', ')[1]}</> : '—')
  const submit = async () => {
    const f = form
    const r = await go(() => fleetApi.inspect({ regNo: f.v.regNo, kind: f.k, items: f.v.items.map((it, n) => ({ item: it, ok: f.ok[n] === 1 })) }), (x) => x?.msg || '')
    if (r) setForm(null)
  }
  return (
    <>
      <PageHead title="Daily inspection" sub="Pre-trip and post-trip condition checks. A failed item grounds the vehicle until it is fixed." />
      <ClassTabs />
      <Kpis items={[{ v: pre.length, l: 'Pre-trip done' }, { v: V.filter((v) => !v.pre && v.status !== 'inactive').length, l: 'Pre-trip pending' }, { v: V.filter((v) => v.post).length, l: 'Post-trip done' }, { v: def.length, l: 'Defects found', tone: 'r' }]} />
      {form && (
        <Card title={`${form.k === 'pre' ? 'Pre' : 'Post'}-trip · ${form.v.regNo}`}>
          <div className="grid gap-2 sm:grid-cols-2">
            {form.v.items.map((it, n) => (
              <label key={it} className="flex items-center justify-between gap-2 rounded-lg border border-line p-2 text-[14px]">{it}
                <select className={sel} value={form.ok[n]} onChange={(e) => setForm({ ...form, ok: form.ok.map((x, j) => (j === n ? +e.target.value : x)) })}><option value={1}>OK</option><option value={0}>Defect</option></select>
              </label>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <Button variant="yellow" disabled={busy} onClick={submit}>Submit inspection</Button>
            <Button onClick={() => setForm(null)}>Cancel</Button>
          </div>
        </Card>
      )}
      <Card title="Today">
        <Table cols={['Vehicle', 'Driver', 'Pre-trip', 'Post-trip', 'Status', '']} empty>
          {V.map((v) => {
            const bad = v.pre?.defects || v.post?.defects
            const down = v.status === 'maintenance'
            return (
              <tr key={v.regNo} className={bad ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td className="font-mono text-[13.5px]">{v.regNo}<br /><small className="font-sans text-muted">{v.type}</small></Td><Td>{v.driver || '—'}</Td><Td className="text-[13.5px]">{cell(v.pre)}</Td><Td className="text-[13.5px]">{cell(v.post)}</Td>
                <Td><Badge tone={down ? 'r' : 'g'}>{down ? 'Grounded' : 'Fit'}</Badge></Td>
                <Td className="whitespace-nowrap">{!readOnly && v.status !== 'inactive' && (!v.pre ? <Button small variant="primary" onClick={() => setForm({ v, k: 'pre', ok: v.items.map(() => 1) })}>Pre-trip</Button> : !v.post && <Button small onClick={() => setForm({ v, k: 'post', ok: v.items.map(() => 1) })}>Post-trip</Button>)}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}

/* ---------- Preventive maintenance ---------- */
const docsDue = (v) => (v.insTill && daysTo(v.insTill) < 30) || (v.fitTill && daysTo(v.fitTill) < 30)
const mntDue = (v) => (left(v) != null && left(v) < 500) || docsDue(v)
export function LivePreventiveMaintenance({ readOnly }) {
  const L = useMaint()
  const navigate = useNavigate()
  const { go, busy } = useStep(L.load)
  const w = wait(L, 'Preventive maintenance', 'Service due within 500 km, and insurance or fitness expiring within 30 days.')
  if (w) return w
  const due = L.all.filter((v) => v.status !== 'maintenance' && mntDue(v))
  const inm = L.all.filter((v) => v.status === 'maintenance')
  const R = L.V.map((v) => ({ v, km: left(v), dd: Math.round((ms(v.nextDate) - day0()) / DAY) })).sort((a, b) => Math.min((a.km ?? 1e9) / 50, a.dd) - Math.min((b.km ?? 1e9) / 50, b.dd))
  const toJob = (id) => { FLEET_UI.job = id; bump(); navigate('/fleet-management/service-job-cards') }
  return (
    <>
      <PageHead title={`${due.length} vehicles due, ${inm.length} in the workshop`} sub="Service due within 500 km, and insurance or fitness expiring within 30 days." />
      <ClassTabs />
      <Card title="Service schedule">
        <Table cols={['Vehicle', 'Plan', 'Next by km', 'Next by date', 'Alert', '']} empty>
          {R.map(({ v, km, dd }) => {
            const isDue = (km != null && km < 500) || dd < 7
            const b = v.booked
            return (
              <tr key={v.regNo} className={(km != null && km < 0) || dd < 0 ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td className="font-mono text-[13.5px]">{v.regNo}<br /><small className="font-sans text-muted">{v.type}</small></Td><Td><small>Every {fmtN(v.interval)} km or {L.d.serviceDays} days</small></Td>
                <Td className={km != null && km < 500 ? 'font-semibold text-accent' : ''}>{km == null ? '—' : km < 0 ? `${fmtN(-km)} km overdue` : `in ${fmtN(km)} km`}</Td>
                <Td className={dd < 7 ? 'font-semibold text-accent' : ''}>{fD(v.nextDate)}{dd < 0 ? ' · overdue' : ''}</Td>
                <Td>{b ? <Badge tone="g">Booked {fD(b.for)}</Badge> : v.workshop ? <Badge tone="r">In workshop</Badge> : isDue ? <Badge tone="r">Due</Badge> : <Badge>OK</Badge>}</Td>
                <Td>{isDue && !b && !v.workshop && !readOnly && <Button small disabled={busy} onClick={() => go(() => fleetApi.bookService(v.regNo), (x) => x?.msg || 'Service booked')}>Book service</Button>}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Alerts 500 km or 7 days before the service is due. Bookings go to the nearest authorised workshop.</p>
      </Card>
      <Card title="Due">
        <Table empty cols={['Vehicle', 'Type', 'Reason', 'Base', '']}>
          {due.map((v) => (
            <tr key={v.regNo}>
              <Td className="font-mono text-[13.5px]">{v.regNo}</Td><Td>{v.type}</Td>
              <Td className="text-[13.5px]">{[left(v) != null && left(v) < 500 && `Service in ${Math.max(0, left(v))} km`, v.insTill && daysTo(v.insTill) < 30 && `Insurance ${daysTo(v.insTill) < 0 ? 'expired' : `in ${daysTo(v.insTill)} d`}`, v.fitTill && daysTo(v.fitTill) < 30 && `Fitness ${daysTo(v.fitTill) < 0 ? 'expired' : `in ${daysTo(v.fitTill)} d`}`].filter(Boolean).join(' · ')}</Td>
              <Td>{v.base.name || '—'}</Td>
              <Td>{!readOnly && <Button small variant="primary" disabled={busy} onClick={() => go(() => fleetApi.openJob({ regNo: v.regNo, fault: 'Periodic service', kind: 'service', ...(v.booked?.workshop ? { workshop: v.booked.workshop } : {}) }), `${v.regNo} sent to workshop`)}>Send to workshop</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="In workshop">
        <Table empty cols={['Vehicle', 'Type', 'Since', '']}>
          {inm.map((v) => (
            <tr key={v.regNo}><Td className="font-mono text-[13.5px]">{v.regNo}</Td><Td>{v.type}</Td><Td>{v.workshop ? fT(v.workshop.since) : '—'}</Td>
              <Td>{!readOnly && v.workshop && (v.workshop.kind === 'service'
                ? <Button small variant="yellow" disabled={busy} onClick={() => go(() => fleetApi.closeJob(v.workshop.id, {}), `${v.regNo} back in service`)}>Service done</Button>
                : <Button small onClick={() => toJob(v.workshop.id)}>Open</Button>)}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}

/* ---------- new job card (calendar and job cards) ---------- */
function JobModal({ dlg, setDlg, d, onDone }) {
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const go = async () => {
    if (busy) return
    setBusy(true)
    setErr('')
    try {
      const r = await fleetApi.openJob({ regNo: dlg.v, fault: dlg.fault, workshop: dlg.wk, kind: dlg.kind })
      setDlg(null)
      onDone(r)
    } catch (e) {
      setErr(e.message || 'Could not save')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title="New service job card" onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" disabled={busy} onClick={go}>Open job card</Button></>}>
      <Field label="Vehicle"><select className={inputCls} value={dlg.v} onChange={(e) => { const nv = d.vehicles.find((v) => v.regNo === e.target.value); setDlg({ ...dlg, v: e.target.value, wk: nv?.booked?.workshop ?? d.workshops[0] }) }}>{d.vehicles.map((v) => <option key={v.regNo} value={v.regNo}>{v.regNo}</option>)}</select></Field>
      <Field label="Fault or work"><input className={inputCls} placeholder="e.g. Brake noise at low speed" value={dlg.fault} onChange={(e) => setDlg({ ...dlg, fault: e.target.value })} /></Field>
      <Field label="Workshop"><select className={inputCls} value={dlg.wk} onChange={(e) => setDlg({ ...dlg, wk: e.target.value })}>{d.workshops.map((w) => <option key={w}>{w}</option>)}</select></Field>
      <p className="text-[13.5px] text-muted">The vehicle is taken out of service until the job is closed.</p>
      {err && <p role="alert" className="mt-2 font-semibold text-accent">{err}</p>}
    </Modal>
  )
}

/* ---------- Maintenance calendar ---------- */
const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const dLabel = (d) => `${WD[(new Date(d).getDay() + 6) % 7]} ${new Date(d).getDate()}`
export function LiveMaintenanceCalendar({ readOnly }) {
  const L = useMaint(false)
  const navigate = useNavigate()
  const { toast } = useStep(L.load)
  const [dlg, setDlg] = useState(null)
  const w = wait(L, 'Maintenance calendar', 'Scheduled services over the next four weeks, with workshop and expected downtime.')
  if (w) return w
  const t0 = day0()
  const ev = L.all.filter((v) => v.status !== 'maintenance' && v.status !== 'inactive').map((v) => {
    const due = new Date(`${v.booked?.for ?? v.nextDate}T00:00:00`).getTime() // local midnight of the day
    return { v, d: Math.max(t0, due), over: !v.booked && due < t0, wk: v.booked?.workshop ?? L.d.workshops[0], dn: v.cls === '2W' ? 4 : v.cls === 'T32' ? 16 : 8 }
  }).filter((x) => x.d < t0 + 28 * DAY).sort((a, b) => a.d - b.d)
  const days = Array.from({ length: 28 }, (_, i) => t0 + i * DAY)
  const open = L.d.jobs.filter((j) => j.status === 'open' || j.status === 'qc_passed').length
  return (
    <>
      <PageHead title="Maintenance calendar" sub="Scheduled services over the next four weeks, with workshop and expected downtime." />
      <Kpis items={[{ v: ev.filter((x) => x.over).length, l: 'Overdue', tone: ev.some((x) => x.over) ? 'r' : undefined }, { v: ev.filter((x) => x.d < t0 + 7 * DAY).length, l: 'Due this week' }, { v: open, l: 'In workshop now', to: '/fleet-management/service-job-cards' }, { v: `${ev.reduce((a, x) => a + x.dn, 0)} h`, l: 'Planned downtime' }]} />
      <Card title="Next four weeks">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-1.5">
          {days.map((d) => {
            const E = ev.filter((x) => x.d >= d && x.d < d + DAY)
            return (
              <div key={d} className={`min-h-[70px] rounded-lg border p-2 text-[12px] ${E.some((x) => x.over) ? 'border-accent bg-[#fde8ea]' : 'border-line'}`}>
                <b>{dLabel(d)}</b>
                {E.slice(0, 3).map((x) => <div key={x.v.regNo} className="font-mono">{x.v.regNo.slice(-4)}</div>)}
                {E.length > 3 && <small className="text-muted">+{E.length - 3}</small>}
              </div>
            )
          })}
        </div>
      </Card>
      <Card title="Scheduled service">
        <Table empty cols={['Vehicle', 'Due', 'Workshop', 'Downtime#', '']}>
          {ev.map((x) => (
            <tr key={x.v.regNo} className={x.over ? '[&>td]:bg-[#fde8ea]' : ''}>
              <Td className="font-mono text-[13.5px]">{x.v.regNo}<br /><small className="font-sans text-muted">{x.v.type}</small></Td>
              <Td className={x.over ? 'font-semibold text-accent' : ''}>{x.over ? 'Overdue' : fD(x.d)}</Td><Td>{x.wk}</Td><Td num>{x.dn} h</Td>
              <Td>{!readOnly && <Button small onClick={() => setDlg({ v: x.v.regNo, fault: 'Periodic service', wk: x.wk, kind: 'service' })}>Open job card</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      {dlg && <JobModal dlg={dlg} setDlg={setDlg} d={L.d} onDone={(r) => { toast(r?.msg || ''); FLEET_UI.job = r?.id; navigate('/fleet-management/service-job-cards') }} />}
    </>
  )
}

/* ---------- Service job cards ---------- */
export function LiveJobCards({ readOnly }) {
  const L = useMaint(false)
  const { go, busy, toast } = useStep(L.load)
  const [dlg, setDlg] = useState(null)
  const [part, setPart] = useState({ n: 'Brake pads', q: 1 })
  const [qcOn, setQcOn] = useState({}) // job → ticked checks
  const w = wait(L, 'Service job cards', 'Fault description, parts, labour and post-service inspection for every workshop job.')
  if (w) return w
  const J = L.d.jobs.filter((x) => x.status !== 'booked' && x.status !== 'cancelled')
  const j = J.find((x) => x.id === FLEET_UI.job) ?? J[0]
  const tone = (s) => (s === 'Closed' ? 'g' : s === 'QC passed' ? 'b' : 'y')
  const qc = L.d.qcItems
  const ticked = j ? (j.status === 'open' ? qcOn[j.id] ?? [] : j.qc) : []
  const tick = (it, on) => setQcOn({ ...qcOn, [j.id]: on ? [...ticked, it] : ticked.filter((x) => x !== it) })
  const total = j ? j.parts.reduce((a, p) => a + p.qty * p.cost, 0) + j.labour * L.d.labourRate : 0
  return (
    <>
      <PageHead title="Service job cards" sub="Fault description, parts, labour and post-service inspection for every workshop job." actions={!readOnly && L.d.vehicles.length > 0 && <Button onClick={() => setDlg({ v: L.d.vehicles[0].regNo, fault: '', wk: L.d.workshops[0] })}>New job card</Button>} />
      {J.length ? (
        <Card title="Job cards">
          <Table cols={['Job', 'Vehicle', 'Fault', 'Status', '']}>
            {J.map((x) => <tr key={x.id} className={x === j ? '[&>td]:bg-brand/10' : ''}><Td className="font-mono">{x.id}</Td><Td className="font-mono"><small>{x.regNo}</small></Td><Td><small>{x.fault}</small></Td><Td><Badge tone={tone(x.st)}>{x.st}</Badge></Td><Td><Button small onClick={() => { FLEET_UI.job = x.id; bump() }}>Open</Button></Td></tr>)}
          </Table>
        </Card>
      ) : <Empty>No job cards. Open one from the maintenance calendar or New job card.</Empty>}
      {j && (
        <Card title={`${j.id} · ${j.regNo}`}>
          <KV rows={[['Fault', j.fault], ['Workshop', j.workshop], ['Opened', `${fT(j.openedAt)} · ${j.odo == null ? '—' : fmtN(j.odo)} km`], ['Status', j.st]]} />
          <h3 className="mb-1 mt-3 font-semibold">Parts</h3>
          <Table empty cols={['Part', 'Qty#', 'Cost#']}>{j.parts.map((p, n) => <tr key={n}><Td>{p.name}</Td><Td num>{p.qty}</Td><Td num>{inr(p.qty * p.cost)}</Td></tr>)}</Table>
          {j.status === 'open' && !readOnly && (
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-[13px] text-muted">Add part<select className={sel} value={part.n} onChange={(e) => setPart({ ...part, n: e.target.value })}>{Object.keys(L.d.parts).map((p) => <option key={p}>{p}</option>)}</select></label>
              <label className="flex flex-col gap-1 text-[13px] text-muted">Qty<input type="number" min="1" className={`${sel} w-20`} value={part.q} onChange={(e) => setPart({ ...part, q: e.target.value })} /></label>
              <Button small disabled={busy} onClick={() => go(() => fleetApi.addPart(j.id, { name: part.n, qty: Math.max(1, Math.round(+part.q) || 1) }))}>Add part</Button>
            </div>
          )}
          <p className="mt-3 text-[14.5px]">Labour: <b>{j.labour} h</b> {j.status === 'open' && !readOnly && <Button small className="ml-1" disabled={busy} onClick={() => go(() => fleetApi.addLabour(j.id))}>+1 h</Button>} · total <b>{inr(j.status === 'closed' ? j.cost : total)}</b></p>
          <h3 className="mb-1 mt-3 font-semibold">Post-service inspection</h3>
          {qc.map((it) => <label key={it} className="flex items-center gap-2 py-0.5 text-[14px]"><input type="checkbox" className="size-4" disabled={readOnly || j.status !== 'open'} checked={ticked.includes(it)} onChange={(e) => tick(it, e.target.checked)} />{it}</label>)}
          {!readOnly && (
            <div className="mt-3 flex gap-2">
              {j.status === 'open' && j.kind !== 'service' && <Button variant="primary" disabled={busy || ticked.length < qc.length} onClick={() => go(() => fleetApi.passQc(j.id, ticked), 'Post-service inspection passed')}>Inspection passed</Button>}
              {(j.status === 'qc_passed' || (j.status === 'open' && j.kind === 'service')) && <Button variant="yellow" disabled={busy} onClick={() => go(() => fleetApi.closeJob(j.id, {}), (r) => `${r?.msg ?? ''} · ${inr(r?.cost ?? total)}`)}>Close and return to service</Button>}
            </div>
          )}
        </Card>
      )}
      {dlg && <JobModal dlg={dlg} setDlg={setDlg} d={L.d} onDone={(r) => { toast(r?.msg || ''); FLEET_UI.job = r?.id; L.load() }} />}
    </>
  )
}

/* ---------- Breakdown dashboard ---------- */
export function LiveBreakdownDashboard({ readOnly }) {
  const L = useMaint()
  const { go, busy } = useStep(L.load)
  const [f, setF] = useState({ v: '', iss: '', loc: '' })
  const w = wait(L, 'Breakdown management', "Roadside assistance and replacement vehicles so a breakdown doesn't strand shipments.")
  if (w) return w
  const B = L.d.breakdowns
  const vSel = L.V.some((x) => x.regNo === f.v) ? f.v : L.V[0]?.regNo ?? ''
  const iSel = f.iss || L.d.issues[0]
  const byReg = new Map(L.all.map((v) => [v.regNo, v]))
  const report = async () => {
    const r = await go(() => fleetApi.report({ regNo: vSel, issue: iSel, location: f.loc }), (x) => x?.msg || '')
    if (r) setF({ ...f, loc: '' })
  }
  return (
    <>
      <PageHead title="Breakdown management" sub="Roadside assistance and replacement vehicles so a breakdown doesn't strand shipments." />
      <Kpis items={[{ v: B.filter((b) => b.status !== 'resolved').length, l: 'Open breakdowns', tone: 'r' }, { v: B.filter((b) => b.replacement).length, l: 'Replacements sent' }, { v: B.filter((b) => b.status === 'resolved').length, l: 'Resolved' }]} />
      <Card title="Breakdowns">
        <Table empty cols={['Ref', 'Vehicle', 'Where', 'Issue', 'Reported', 'Assistance', 'Replacement', 'Status', '']}>
          {B.map((b) => (
            <tr key={b.id} className={b.status !== 'resolved' ? '[&>td]:bg-[#fde8ea]' : ''}>
              <Td className="font-mono">{b.id}</Td><Td className="font-mono text-[13px]">{b.regNo}<br /><small className="font-sans text-muted">{byReg.get(b.regNo)?.type ?? ''}{b.trip ? ` · ${b.trip}` : ''}</small></Td>
              <Td>{b.location}</Td><Td>{b.issue}</Td><Td>{lcAgo(ms(b.at))} ago</Td><Td>{b.help || '—'}</Td><Td className="font-mono text-[13px]">{b.replacement || '—'}</Td>
              <Td><Badge tone={b.status === 'resolved' ? 'g' : b.status === 'reported' ? 'r' : 'y'}>{b.st}</Badge></Td>
              <Td className="whitespace-nowrap">{!readOnly && b.status !== 'resolved' && <div className="flex gap-1">
                {b.status === 'reported' && <Button small variant="red" disabled={busy} onClick={() => go(() => fleetApi.help(b.id), (x) => x?.msg || '')}>Send roadside help</Button>}
                {!b.replacement && <Button small disabled={busy} onClick={() => go(() => fleetApi.replace(b.id), (x) => x?.msg || '')}>Send replacement</Button>}
                {b.status === 'help_sent' && <Button small disabled={busy} onClick={() => go(() => fleetApi.resolve(b.id), (x) => x?.msg || '')}>Resolve</Button>}
              </div>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      {!readOnly && (
        <Card title="Report a breakdown">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[13px] text-muted">Vehicle<select className={inputCls} value={vSel} onChange={(e) => setF({ ...f, v: e.target.value })}>{L.V.slice(0, 80).map((x) => <option key={x.regNo} value={x.regNo}>{x.regNo}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Issue<select className={inputCls} value={iSel} onChange={(e) => setF({ ...f, iss: e.target.value })}>{L.d.issues.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="flex min-w-[240px] flex-1 flex-col gap-1 text-[13px] text-muted">Location<input className={inputCls} value={f.loc} onChange={(e) => setF({ ...f, loc: e.target.value })} /></label>
            <Button variant="primary" disabled={busy} onClick={report}>Report</Button>
          </div>
        </Card>
      )}
    </>
  )
}
