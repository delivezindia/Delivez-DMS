// Crew management on live data (api mode), Group B: roster creation and planning, shift calendar, shift replacement,
// attendance monitor, attendance & identity, working hours & limits, overtime and leave. Same screens and wording as
// the reference. Rules live on the server (Backend src/dms/services/crewTime.js): shifts by day (leave, roster, weekly
// off, usual shift), relievers from the crew's reliever pool, duty limits, overtime approval levels and leave balances.
// Identity check-in from the panel is attested by the supervisor: match and distance show "—" until the crew app sends them.
import { useCallback, useState } from 'react'
import { crewApi } from '@/services/dmsApi.js'
import { useLive, useStep, Waiting } from '@/pages/OrderToDelivery/TransportManagement/components/LiveTransport.jsx'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Chip, Empty, Grid, Kpis, LinkBtn, PageHead, Table, Td, inputCls } from '@/components/ui'
import { fD, fT } from '@/utils/format.js'
import { CR_UI, hrs } from '../services/crew.js'
import { CrewLink, sel, spaced } from './parts.jsx'
import { SFT } from './shared.jsx'

const NA = '—'
const istToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
const addDs = (s, n) => new Date(new Date(`${s}T00:00:00Z`).getTime() + n * 864e5).toISOString().slice(0, 10)
const dowOf = (s) => (new Date(`${s}T00:00:00Z`).getUTCDay() + 6) % 7
const weekStart = (s) => addDs(s, -dowOf(s))
const ms = (s) => new Date(`${s}T00:00:00`).getTime()
// times in IST, as the server's days are
const hm = (t) => new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false })
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const dl = (s) => `${DAYS[dowOf(s)]} ${new Date(`${s}T00:00:00Z`).getUTCDate()}`
const dLabel = (s) => new Date(`${s}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit' })
const hubL = (h) => (h?.city ? `${h.name}, ${h.city}` : h?.name || NA)
const WORK = ['M', 'E', 'N']
const LB = { M: 'Morning', E: 'Evening', N: 'Night', OFF: 'Off', LV: 'Leave' }
const own = (L, hubId) => L.d.crew.filter((c) => c.hub.id === hubId && c.type !== 'Reliever')
// hubs with staff of their own (a hub nobody works at has no roster to plan)
const staffed = (L) => L.d.hubs.filter((h) => own(L, h.id).length)
// relievers show on the attendance screens only on the days they cover
const listed = (L) => L.d.crew.filter((c) => c.type !== 'Reliever' || c.roster[L.d.today] !== 'OFF')
// the hub someone works at today: the hub a reliever covers, else their own
const atHub = (c) => c.today.coverHub ?? c.hub.id

function useBoard(from, days) {
  const fn = useCallback(() => crewApi.time(from, days), [from, days])
  return useLive(fn)
}
const wait = (L, title, sub) => (!L.d ? <Waiting title={title} sub={sub} err={L.err} load={L.load} /> : null)

/* ---------- Roster creation ---------- */
export function LiveRosterCreation({ readOnly }) {
  const nw = addDs(weekStart(istToday()), 7)
  const [f, setF] = useState({ hubId: '', role: 'Rider', pat: 'Rotating weekly', hc: 2, wk: 1 })
  const L = useBoard(nw, 7 * f.wk)
  const { busy, go } = useStep(L.load)
  const w = wait(L, 'Roster creation', 'Build next week’s roster from a shift pattern, the skills each shift needs and the headcount required.')
  if (w) return w
  const hubs = L.d.hubs
  if (!hubs.length) return <><PageHead title="Roster creation" /><Empty>No hubs in this scope</Empty></>
  const hubId = hubs.some((h) => h.id === Number(f.hubId)) ? Number(f.hubId) : hubs[0].id
  const set = (p) => setF({ ...f, ...p })
  const all = L.d.crew.filter((c) => c.hub.id === hubId && c.role === f.role)
  const El = all.filter((c) => c.type !== 'Reliever')
  const pat = L.d.pats[f.pat] || []
  const need = [...new Set(pat)].filter((s) => s !== 'OFF')
  const C = El.slice(0, f.hc * 2)
  const P = L.d.days.map((d, i) => {
    const n = { M: 0, E: 0, N: 0 }
    C.forEach((c, j) => {
      const s = pat[(i + j * 2) % 7]
      if (c.roster[d] !== 'LV' && n[s] !== undefined) n[s]++
    })
    return { d, n, short: need.some((s) => n[s] < f.hc) }
  })
  const fld = (l, el2) => <label className="flex flex-col gap-1 text-[13px] text-muted">{l}{el2}</label>
  return (
    <>
      <PageHead title="Roster creation" sub="Build next week’s roster from a shift pattern, the skills each shift needs and the headcount required." />
      <Grid>
        <Card title="Roster settings">
          <div className="grid gap-2.5 sm:grid-cols-2">
            {fld('Hub', <select className={inputCls} value={hubId} onChange={(e) => set({ hubId: e.target.value })}>{hubs.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select>)}
            {fld('Role', <select className={inputCls} value={f.role} onChange={(e) => set({ role: e.target.value })}>{['Rider', 'Sorter', 'Supervisor'].map((r) => <option key={r}>{r}</option>)}</select>)}
            {fld('Shift pattern', <select className={inputCls} value={f.pat} onChange={(e) => set({ pat: e.target.value })}>{Object.keys(L.d.pats).map((p) => <option key={p}>{p}</option>)}</select>)}
            {fld('Headcount per shift', <input type="number" min="1" max="10" className={inputCls} value={f.hc} onChange={(e) => set({ hc: Math.max(1, Math.min(10, +e.target.value || 1)) })} />)}
            {fld('Weeks', <input type="number" min="1" max="4" className={inputCls} value={f.wk} onChange={(e) => set({ wk: Math.max(1, Math.min(4, +e.target.value || 1)) })} />)}
          </div>
          <p className="mt-3 text-[13.5px] text-muted">{El.length} of {all.length} {f.role.toLowerCase()}s are eligible. Employees on approved leave are left off those days.</p>
          {!readOnly && <Button variant="yellow" className="mt-2" disabled={!El.length || busy} onClick={() => go(() => crewApi.publish({ hubId, role: f.role, pattern: f.pat, weeks: f.wk }), (r) => r?.msg || '')}>Publish roster</Button>}
        </Card>
        <Card title="Coverage preview">
          <Table empty cols={['Day', 'Morning#', 'Evening#', 'Night#', 'Status']}>
            {P.map((x) => <tr key={x.d}><Td>{fD(ms(x.d))}</Td><Td num>{x.n.M}</Td><Td num>{x.n.E}</Td><Td num>{x.n.N}</Td><Td><Badge tone={x.short ? 'r' : 'g'}>{x.short ? 'Short' : 'Covered'}</Badge></Td></tr>)}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">Pattern {pat.join(' · ')}, staggered across employees so weekly offs don’t clash.</p>
        </Card>
      </Grid>
    </>
  )
}

/* ---------- Roster planning ---------- */
export function LiveRosterPlanning({ readOnly }) {
  const w0 = weekStart(istToday())
  const L = useBoard(w0, 7)
  const { busy, go } = useStep(L.load)
  const w = wait(L, 'Roster planning', "This week's shifts and weekly offs for every employee, with daily coverage against need and relievers for any gap.")
  if (w) return w
  const { days, today } = L.d
  return (
    <>
      <PageHead title="Roster planning" sub="This week's shifts and weekly offs for every employee, with daily coverage against need and relievers for any gap." actions={!readOnly && <Button variant="yellow" disabled={busy} onClick={() => go(() => crewApi.fillCovers(w0), (r) => r?.msg || '')}>Fill all gaps with relievers</Button>} />
      {staffed(L).map((h) => (
        <Card key={h.id} title={hubL(h)}>
          <Table cols={['Employee', ...days.map(dLabel)]}>
            {own(L, h.id).map((c) => (
              <tr key={c.id}>
                <Td><b>{c.name}</b><br /><small className="text-muted">{c.role}</small></Td>
                {days.map((d) => {
                  const r = c.roster[d]
                  return <Td key={d} className={d === today ? 'bg-brand/10' : ''}>{r === 'LV' ? <small>Leave</small> : <select className={sel} disabled={readOnly || busy || d < today} value={r} onChange={(e) => go(() => crewApi.setShift(c.id, d, e.target.value))} aria-label={`${c.name} ${fD(ms(d))}`}>{['M', 'E', 'N', 'OFF'].map((x) => <option key={x} value={x}>{x === 'OFF' ? 'Off' : x}</option>)}</select>}</Td>
                })}
              </tr>
            ))}
            <tr>
              <Td><b>Riders on</b><br /><small className="text-muted">need {h.cov[days[0]]?.needR ?? NA}</small></Td>
              {days.map((d) => {
                const g = h.cov[d]
                const short = g.rid < g.needR || !g.sup
                return <Td key={d} className={short ? 'text-accent' : 'text-ok'}><b>{g.rid}</b>{g.rep ? <> <small>({g.rep} rel.)</small></> : ''}{!g.sup && <><br /><small>No supervisor</small></>}{short && !readOnly && d >= today && <><br /><LinkBtn onClick={() => go(() => crewApi.addCover(h.id, d), (r) => r?.msg || '')}>Add reliever</LinkBtn></>}</Td>
              })}
            </tr>
          </Table>
        </Card>
      ))}
      <p className="text-[13.5px] text-muted">Every employee gets one weekly off. Approved leave shows here automatically.</p>
    </>
  )
}

/* ---------- Shift calendar ---------- */
export function LiveShiftCalendar() {
  const t = istToday()
  const w0 = weekStart(t)
  const L = useBoard(w0, 37)
  const w = wait(L, 'Shift calendar', 'Day, week, month and hub views of who works which shift.')
  if (w) return w
  const v = CR_UI.cal
  const hubs = staffed(L)
  if (!hubs.length) return <><PageHead title="Shift calendar" sub="Day, week, month and hub views of who works which shift." /><Card><Empty>No crew in scope</Empty></Card></>
  if (!hubs.some((h) => String(h.id) === CR_UI.calh)) CR_UI.calh = hubs[0] ? String(hubs[0].id) : ''
  const k = Number(CR_UI.calh)
  const H = hubs.find((h) => h.id === k)
  const today = L.d.today
  const hubSel = v !== 'Hubs' && H && (
    <select aria-label="Hub" className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" value={CR_UI.calh} onChange={(e) => { CR_UI.calh = e.target.value; bump() }}>{hubs.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select>
  )
  const week = Array.from({ length: 7 }, (_, i) => addDs(w0, i))
  const days = v === 'Day' ? [today] : v === 'Month' ? Array.from({ length: 30 }, (_, i) => addDs(today, i)) : week
  const E = H ? own(L, k) : []
  return (
    <>
      <PageHead title="Shift calendar" sub={v === 'Hubs' ? 'Headcount on duty by hub for this week.' : 'Day, week, month and hub views of who works which shift.'} actions={hubSel} />
      <Segment value={v} onChange={(x) => { CR_UI.cal = x; bump() }} items={['Day', 'Week', 'Month', 'Hubs'].map((x) => [x, x])} />
      {v === 'Hubs' ? (
        <Card title="Riders on duty by hub">
          <Table empty cols={['Hub', ...week.map((d) => `${dl(d)}#`)]}>
            {hubs.map((h) => <tr key={h.id}><Td>{h.name}</Td>{week.map((d) => { const g = h.cov[d]; return <Td key={d} num className={g.rid < g.needR ? 'text-accent' : ''}>{g.rid}/{g.needR}</Td> })}</tr>)}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">Figures are riders on duty against the riders needed. Red means short.</p>
        </Card>
      ) : v === 'Month' ? (
        <Card title={`${H?.name} · next 30 days`}>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-1.5">
            {days.map((d) => { const g = H?.cov[d]; const on = E.filter((c) => WORK.includes(c.roster[d])).length; const lv = E.filter((c) => c.roster[d] === 'LV').length; return <div key={d} className={`rounded-lg border p-2 text-[12.5px] ${g && g.rid < g.needR ? 'border-accent bg-[#fde8ea]' : 'border-line'}`}><small className="block text-muted">{dl(d)}</small><b className="block text-[20px]">{on}</b><small className="text-muted">on duty{lv ? ` · ${lv} leave` : ''}</small></div> })}
          </div>
          <p className="mt-2 text-[13.5px] text-muted">Days shaded red are short of riders.</p>
        </Card>
      ) : (
        <Card title={`${H?.name} · ${v === 'Day' ? fD(ms(today)) : 'this week'}`}>
          <Table empty cols={['Employee', ...days.map((d) => dl(d))]}>
            {E.map((c) => <tr key={c.id}><Td><b>{c.name}</b><br /><small className="text-muted">{c.role}</small></Td>{days.map((d) => { const r = c.roster[d]; return <Td key={d} className={d === today ? 'bg-brand/10' : ''}><span className={`rounded-md px-1.5 py-0.5 text-[12px] font-semibold ${SFT[r]}`}>{LB[r] || r}</span></Td> })}</tr>)}
          </Table>
        </Card>
      )}
    </>
  )
}

/* ---------- Shift replacement ---------- */
export function LiveShiftReplacement({ readOnly }) {
  const L = useBoard(istToday(), 1)
  const { busy, go } = useStep(L.load)
  const w = wait(L, 'Shift replacement', 'Fill today’s gaps from absence or leave with eligible employees or relievers, with supervisor approval.')
  if (w) return w
  const G = L.d.gaps
  const R = L.d.replacements.slice().reverse()
  return (
    <>
      <PageHead title="Shift replacement" sub="Fill today’s gaps from absence or leave with eligible employees or relievers, with supervisor approval." />
      <Kpis items={[{ v: G.length, l: 'Gaps to fill', tone: G.length ? 'r' : '' }, { v: R.filter((r) => r.status === 'Pending').length, l: 'Waiting for approval', tone: 'y' }, { v: R.filter((r) => r.status === 'Approved' && r.day === L.d.today).length, l: 'Filled today', tone: 'g' }]} />
      {!G.length && <Card><Empty>No gaps today</Empty></Card>}
      {G.map((g) => (
        <Card key={g.id} title={`${g.name} · ${g.role} · ${g.hub.name} · ${g.status}`}>
          <Table cols={['Available employee', 'Hours this week#', 'Eligibility', '']} empty>
            {g.cands.map((x) => (
              <tr key={x.id}>
                <Td><b>{x.name}</b>{x.rel && <> <Chip>Reliever</Chip></>}</Td><Td num>{+x.wk.toFixed(1)} h</Td>
                <Td>{x.why ? <span className="text-accent">{x.why}</span> : <span className="text-ok">Eligible</span>}</Td>
                <Td>{!x.why && !readOnly && <Button small variant="primary" disabled={busy} onClick={() => go(() => crewApi.replace(g.id, x.id), (r) => r?.msg || '')}>Request</Button>}</Td>
              </tr>
            ))}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">Shift {g.shift}</p>
        </Card>
      ))}
      <Card title="Requests">
        {R.length ? (
          <Table cols={['Gap', 'Replacement', 'Requested', 'Status', '']}>
            {R.map((r) => (
              <tr key={r.refNo}>
                <Td>{r.gap.name || r.gap.id}<br /><small className="text-muted">{fD(ms(r.day))}</small></Td><Td>{r.cover.name}</Td><Td>{r.by}<br /><small className="text-muted">{fT(r.at)}</small></Td>
                <Td><Badge tone={r.status === 'Approved' ? 'g' : r.status === 'Pending' ? 'y' : 'r'}>{r.status}</Badge></Td>
                <Td className="whitespace-nowrap">{r.status === 'Pending' && !readOnly && <><Button small variant="primary" disabled={busy} onClick={() => go(() => crewApi.decideReplace(r.refNo, true), (x) => x?.msg || '')}>Approve</Button> <Button small disabled={busy} onClick={() => go(() => crewApi.decideReplace(r.refNo, false), (x) => x?.msg || '')}>Reject</Button></>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No requests yet</Empty>}
      </Card>
    </>
  )
}

/* ---------- Attendance monitor ---------- */
const MON_ORDER = ['Absent', 'Late', 'On break', 'Not yet in', 'Checked in', 'On leave', 'Checked out', 'Weekly off']
const MON_TONE = { 'Checked in': 'g', Late: 'y', 'On break': 'b', Absent: 'r' }

export function LiveAttendanceMonitor() {
  const L = useBoard(istToday(), 1)
  const w = wait(L, 'Attendance monitor', 'Live view of who is checked in, late, on break, absent or on leave across your hubs.')
  if (w) return w
  const R = listed(L).slice().sort((a, b) => MON_ORDER.indexOf(a.today.live) - MON_ORDER.indexOf(b.today.live))
  const n = (s) => R.filter((x) => x.today.live === s).length
  return (
    <>
      <PageHead title="Attendance monitor" sub="Live view of who is checked in, late, on break, absent or on leave across your hubs." />
      <Kpis items={[{ v: n('Checked in'), l: 'Checked in' }, { v: n('Late'), l: 'Late' }, { v: n('On break'), l: 'On break' }, { v: n('Absent'), l: 'Absent', tone: 'r' }, { v: n('On leave'), l: 'On leave' }, { v: n('Not yet in'), l: 'Not yet in' }]} />
      <Card title="Employees">
        <Table cols={['Employee', 'Hub', 'Shift', 'Status', 'Check-in', 'Working#']}>
          {R.map((c) => <tr key={c.id}><Td><CrewLink c={{ id: c.id, n: c.name }} /><br /><small className="text-muted">{c.role}</small></Td><Td>{c.hub.name}</Td><Td>{c.shift}</Td><Td><Badge tone={MON_TONE[c.today.live] ?? 'n'}>{c.today.live}</Badge></Td><Td>{c.today.in ? hm(c.today.in) : NA}</Td><Td num>{c.today.in ? hrs(c.today.worked) : NA}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}

/* ---------- Attendance & identity ---------- */
export function LiveAttendanceIdentity({ readOnly }) {
  const L = useBoard(istToday(), 1)
  const { busy, go } = useStep(L.load)
  const [m, setM] = useState({})
  const w = wait(L, 'Attendance & identity', 'Crew check in at their hub with identity verification (face match, fingerprint or hub QR with selfie) inside the hub geofence. Only verified check-ins count as attendance for HRMS.')
  if (w) return w
  const C = listed(L)
  const { idMethods, attStatuses } = L.d
  const n = (s) => C.filter((c) => c.today.status === s).length
  const failed = C.filter((c) => c.today.idOk === false).length
  return (
    <>
      <PageHead title={`${n('Present') + n('Late')} checked in · ${n('Absent')} absent`} sub="Crew check in at their hub with identity verification (face match, fingerprint or hub QR with selfie) inside the hub geofence. Only verified check-ins count as attendance for HRMS." />
      <Kpis items={[{ v: n('Present') + n('Late'), l: 'Checked in', tone: 'g' }, { v: n('Late'), l: 'Late' }, { v: n('Absent'), l: 'Absent', tone: 'r' }, { v: n('On leave'), l: 'On leave' }, { v: failed, l: 'Verification failed', tone: 'r' }]} />
      <Card title={fD(ms(L.d.today))}>
        <Table empty cols={['Employee', 'Station · shift', 'Identity', 'Match', 'Location', 'Check-in', 'Status', '']}>
          {C.map((c) => {
            const t = c.today
            const a = t.status
            const verified = !!t.idMethod
            return (
              <tr key={c.id} className={t.idOk === false ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td><b>{c.name}</b><br /><small className="font-mono text-muted">{c.id} · {c.role}</small></Td>
                <Td>{c.hub.name}<br /><small className="text-muted">{c.shift.split(' ')[0]}</small></Td>
                <Td>{t.idMethod || NA}</Td>
                <Td>{t.idScore != null ? <span className={t.idOk ? 'text-ok' : 'text-accent'}>{Math.round(t.idScore * 100)}%</span> : NA}</Td>
                <Td>{t.idKm != null ? <small>{t.idKm} km from hub · {t.idKm <= 0.2 ? 'inside geofence' : <span className="text-accent">outside</span>}</small> : NA}</Td>
                <Td>{t.idOk && t.idAt ? hm(t.idAt) : NA}</Td>
                <Td><Badge tone={a === 'Present' ? 'g' : a === 'Late' ? 'y' : ['Not yet in', 'Weekly off'].includes(a) ? 'n' : 'r'}>{a}</Badge></Td>
                <Td>{!readOnly && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!verified && !t.in && a !== 'On leave' && <>
                      <select className={sel} value={m[c.id] ?? idMethods[0]} onChange={(e) => setM({ ...m, [c.id]: e.target.value })} aria-label="Method">{idMethods.map((x) => <option key={x}>{x}</option>)}</select>
                      <Button small variant="primary" disabled={busy} onClick={() => go(() => crewApi.checkIn(c.id, m[c.id] ?? idMethods[0]), (r) => r?.msg || '')}>Verify &amp; check in</Button>
                    </>}
                    <select className={sel} disabled={busy} value={a} onChange={(e) => go(() => crewApi.setStatus(c.id, e.target.value))} aria-label="Override">
                      {(attStatuses.includes(a) ? attStatuses : [a, ...attStatuses]).map((x) => <option key={x} disabled={!attStatuses.includes(x)}>{x}</option>)}
                    </select>
                  </div>
                )}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Manual overrides are logged and sent to HRMS as unverified.</p>
      </Card>
    </>
  )
}

/* ---------- Working hours & limits ---------- */
export function LiveWorkingHours({ readOnly }) {
  const L = useBoard(istToday(), 1)
  const { busy, go } = useStep(L.load)
  const w = wait(L, 'Check-in, breaks and overtime', "Today's timesheet for every employee. Hours beyond 8 worked count as overtime and go to HR payroll as hours, not money.")
  if (w) return w
  const C = listed(L)
  const LIM = L.d.limits
  const B = C.filter((c) => c.breaches.length)
  const T = C.map((c) => c.today)
  return (
    <>
      <PageHead title="Check-in, breaks and overtime" sub="Today's timesheet for every employee. Hours beyond 8 worked count as overtime and go to HR payroll as hours, not money." />
      <Card title={`Duty limits · ${B.length} breaches`}>
        <Table empty cols={['Employee', 'Today', 'This week', 'Breach', '']}>
          {B.map((c) => (
            <tr key={c.id} className="[&>td]:bg-[#fde8ea]">
              <Td><b>{c.name}</b><br /><small className="text-muted">{c.hub.name}</small></Td><Td>{hrs(c.today.worked)}</Td><Td>{c.weekHrs} h</Td><Td>{spaced(c.breaches.map((x) => <Chip key={x} tone="er">{x}</Chip>))}</Td>
              <Td>{c.today.stopped ? <Badge>No new tasks</Badge> : !readOnly && <Button small disabled={busy} onClick={() => go(() => crewApi.stop(c.id), (r) => r?.msg || '')}>Stop new assignments</Button>}</Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Limits: {LIM.day} h a day, {LIM.week} h a week, {LIM.ot} h overtime a day, a break after {LIM.brk} h.</p>
      </Card>
      <Kpis items={[
        { v: T.filter((t) => t.in && !t.out).length, l: 'On duty now', tone: 'g' }, { v: T.filter((t) => t.live === 'On break').length, l: 'On break' },
        { v: T.filter((t) => t.out).length, l: 'Checked out' }, { v: T.filter((t) => !t.in).length, l: 'Not checked in' },
        { v: hrs(T.reduce((a, t) => a + t.ot, 0)), l: 'Overtime today' },
      ]} />
      {L.d.hubs.filter((h) => C.some((c) => atHub(c) === h.id)).map((h) => (
        <Card key={h.id} title={hubL(h)}>
          <Table empty cols={['Employee', 'Shift', 'Check-in', 'Breaks', 'Check-out', 'Worked', 'Overtime', '']}>
            {C.filter((c) => atHub(c) === h.id).map((c) => {
              const t = c.today
              const a = t.status
              const off = ['Absent', 'On leave'].includes(a)
              return (
                <tr key={c.id}>
                  <Td><b>{c.name}</b><br /><small className="font-mono text-muted">{c.id} · {c.role}</small></Td><Td><small>{c.shift}</small></Td>
                  <Td>{t.in ? hm(t.in) : off ? <Badge tone="r">{a}</Badge> : <Badge tone="n">{NA}</Badge>}</Td>
                  <Td>{t.in && t.breaks.length ? t.breaks.map((b, i) => <span key={i}>{i > 0 && <br />}{hm(b[0])}–{b[1] ? hm(b[1]) : 'now'}</span>) : NA}</Td>
                  <Td>{t.in ? (t.out ? hm(t.out) : <Badge tone="g">On duty</Badge>) : NA}</Td>
                  <Td>{t.in ? hrs(t.worked) : NA}</Td><Td className={t.ot > 0 ? 'text-[#b35c00]' : ''}>{t.in && t.ot ? hrs(t.ot) : NA}</Td>
                  <Td className="whitespace-nowrap">{!readOnly && (!t.in ? !off && <Button small variant="primary" disabled={busy} onClick={() => go(() => crewApi.checkIn(c.id))}>Check in</Button> : !t.out && <>{t.live === 'On break' ? <Button small disabled={busy} onClick={() => go(() => crewApi.brk(c.id, 'end'))}>End break</Button> : <Button small disabled={busy} onClick={() => go(() => crewApi.brk(c.id, 'start'))}>Break</Button>} <Button small disabled={busy} onClick={() => go(() => crewApi.checkOut(c.id), (r) => r?.msg || '')}>Check out</Button></>)}</Td>
                </tr>
              )
            })}
          </Table>
        </Card>
      ))}
    </>
  )
}

/* ---------- Overtime ---------- */
export function LiveOvertime({ readOnly }) {
  const L = useBoard(istToday(), 1)
  const { busy, go } = useStep(L.load)
  const w = wait(L, 'Overtime', 'Extra hours beyond the shift, who authorised them, and their export to the HRMS for payroll.')
  if (w) return w
  const E = L.d.overtime
  const LIM = L.d.limits
  const tone = (s) => (/Approved/.test(s) ? 'g' : /Rejected/.test(s) ? 'r' : 'y')
  return (
    <>
      <PageHead title="Overtime" sub="Extra hours beyond the shift, who authorised them, and their export to the HRMS for payroll." actions={!readOnly && <Button disabled={busy} onClick={() => go(() => crewApi.exportOt(), (r) => r?.msg || '')}>Export approved to HRMS</Button>} />
      <Kpis items={[
        { v: hrs(E.reduce((a, e) => a + e.ot, 0)), l: 'Overtime, last 7 days' },
        { v: E.filter((e) => /Pending|Needs/.test(e.status)).length, l: 'To authorise', tone: 'y' },
        { v: E.filter((e) => /Approved/.test(e.status) && !e.export).length, l: 'Approved, not exported' },
        { v: E.filter((e) => e.export).length, l: 'Exported', tone: 'g' },
      ]} />
      <Card title="Overtime entries">
        {E.length ? (
          <Table cols={['Employee', 'Date', 'Extra hours#', 'Authorisation', 'Payroll export', '']}>
            {E.map((e) => (
              <tr key={`${e.id}|${e.day}`}>
                <Td><b>{e.name}</b><br /><small className="text-muted">{e.role} · {e.hub.name}</small></Td><Td>{fD(ms(e.day))}</Td>
                <Td num className={e.ot > LIM.ot ? 'text-accent' : ''}>{hrs(e.ot)}</Td>
                <Td><Badge tone={tone(e.status)}>{e.status}</Badge></Td>
                <Td>{e.export ? <span className="font-mono">{e.export}</span> : NA}</Td>
                <Td className="whitespace-nowrap">{/Pending|Needs/.test(e.status) && !readOnly && <><Button small variant="primary" disabled={busy} onClick={() => go(() => crewApi.decideOt(e.id, e.day, true), (r) => r?.msg || '')}>Authorise</Button> <Button small disabled={busy} onClick={() => go(() => crewApi.decideOt(e.id, e.day, false))}>Reject</Button></>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No overtime</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Up to {LIM.ot} h a day can be authorised by the supervisor; more needs city operations. The DMS exports hours only, never pay amounts.</p>
      </Card>
    </>
  )
}

/* ---------- Leave management ---------- */
export function LiveLeaveIntegration({ readOnly }) {
  const t0 = istToday()
  const L = useBoard(weekStart(t0), 42)
  const { busy, go } = useStep(L.load)
  const [f, setF] = useState({ c: '', ty: 'CL', a: addDs(t0, 1), b: addDs(t0, 2) })
  const w = wait(L, 'Leave management', "Leave requests and balances, today's unplanned absences, and replacement cover so stations stay staffed.")
  if (w) return w
  const { today, leaveTypes: LT } = L.d
  const C = L.d.crew.filter((c) => c.type !== 'Reliever')
  const byId = new Map(L.d.crew.map((c) => [c.id, c]))
  const hubOf = (id) => L.d.hubs.find((h) => h.id === id)
  const Lv = L.d.leave.slice().reverse()
  const ab = C.filter((c) => c.today.status === 'Absent')
  const repsOf = (c) => hubOf(c.hub.id)?.cov[today]?.covers ?? []
  const up = L.d.leave.filter((l) => l.status === 'Approved' && l.to >= today)
  const cid = C.some((c) => c.id === f.c) ? f.c : C[0]?.id ?? ''
  return (
    <>
      <PageHead title="Leave management" sub="Leave requests and balances, today's unplanned absences, and replacement cover so stations stay staffed." />
      <Card title="Replacement requirements">
        {up.length ? (
          <Table cols={['Employee', 'Approved leave', 'Riders on duty / needed#', 'Cover']}>
            {up.map((l) => {
              const g = hubOf(l.hub.id)?.cov[l.from > today ? l.from : today]
              return <tr key={l.id}><Td><b>{l.name}</b><br /><small className="text-muted">{l.role} · {l.hub.name}</small></Td><Td>{fD(ms(l.from))} – {fD(ms(l.to))}</Td><Td num>{g ? `${g.rid}/${g.needR}` : NA}</Td><Td>{!g ? NA : g.rid < g.needR ? <Badge tone="r">Replacement needed</Badge> : <Badge tone="g">Covered</Badge>}</Td></tr>
            })}
          </Table>
        ) : <Empty>No upcoming approved leave</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Approved leave from the HRMS reduces the roster; gaps go to Shift replacement.</p>
      </Card>
      <Kpis items={[
        { v: Lv.filter((l) => l.status === 'Pending').length, l: 'Requests to approve' },
        { v: C.filter((c) => c.today.status === 'On leave').length, l: 'On leave today' },
        { v: ab.length, l: 'Absent today', tone: 'r' },
        { v: ab.filter((c) => repsOf(c).length).length, l: 'Absences covered', tone: 'g' },
      ]} />
      <Card title="Requests">
        <Table empty cols={['Employee', 'Type', 'Dates', 'Days#', 'Balance', 'Cover', 'Status', '']}>
          {Lv.map((l) => {
            const c = byId.get(l.emp)
            // the balance of the year the leave starts in; short = some year it touches lacks the days
            const bal = l.bal ?? c?.bal?.[l.type] ?? 0
            const short = l.short ?? bal < l.days
            return (
              <tr key={l.id}>
                <Td><b>{l.name}</b><br /><small className="text-muted">{l.role} · {l.hub.name}</small></Td><Td>{LT[l.type]}</Td><Td>{fD(ms(l.from))}{l.days > 1 ? ` – ${fD(ms(l.to))}` : ''}</Td><Td num>{l.days}</Td>
                <Td>{bal} {l.type} left</Td>
                <Td>{l.cover ? l.cover : l.role === 'Rider' ? <small className="text-accent">Needs cover</small> : <small>Team covers</small>}</Td>
                <Td><Badge tone={l.status === 'Approved' ? 'g' : l.status === 'Rejected' ? 'r' : 'y'}>{l.status}</Badge></Td>
                <Td className="whitespace-nowrap">{l.status === 'Pending' && !readOnly && <><Button small variant="primary" disabled={short || busy} title={short ? 'Not enough balance' : undefined} onClick={() => go(() => crewApi.decideLeave(l.id, true), (r) => r?.msg || '')}>Approve</Button> <Button small disabled={busy} onClick={() => go(() => crewApi.decideLeave(l.id, false))}>Reject</Button></>}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
      <Card title="Unplanned absence today">
        <Table empty cols={['Employee', 'Station', 'Shift', 'Replacement', '']}>
          {ab.map((c) => {
            const rp = repsOf(c)
            return <tr key={c.id}><Td><b>{c.name}</b><br /><small className="text-muted">{c.role}</small></Td><Td>{c.hub.name}</Td><Td>{c.shift.split(' ')[0]}</Td><Td>{rp.length ? rp.map((x) => x.name).join(', ') : <span className="text-accent">None</span>}</Td><Td>{!rp.length && !readOnly && <Button small variant="primary" disabled={busy} onClick={() => go(() => crewApi.addCover(c.hub.id, today), (r) => r?.msg || '')}>Assign reliever</Button>}</Td></tr>
          })}
        </Table>
      </Card>
      {!readOnly && (
        <Card title="New request">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-[13px] text-muted">Employee<select className={inputCls} value={cid} onChange={(e) => setF({ ...f, c: e.target.value })}>{C.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Type<select className={inputCls} value={f.ty} onChange={(e) => setF({ ...f, ty: e.target.value })}>{Object.entries(LT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">From<input type="date" className={inputCls} value={f.a} onChange={(e) => setF({ ...f, a: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">To<input type="date" className={inputCls} value={f.b} onChange={(e) => setF({ ...f, b: e.target.value })} /></label>
          </div>
          <Button variant="primary" className="mt-2" disabled={busy} onClick={() => go(() => crewApi.leave({ empCode: cid, type: f.ty, from: f.a, to: f.b }), (r) => r?.msg || '')}>Submit request</Button>
        </Card>
      )}
    </>
  )
}
