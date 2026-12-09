import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { LBAL, LTYPES, LV, REPS, addReliever, attOf, cOf, day0, lvDays, lvDecide, lvLeft, lvNew, rosGap, shiftOf, ymd } from './services/crew.js'
import { CrewLink, say, useCrew } from './components/parts.jsx'
import { DAY } from './components/shared.jsx'

const inputDate = (t) => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 10)

/* ---------- Leave integration ---------- */
export default function LeaveIntegration({ readOnly }) {
  const { C, stations } = useCrew()
  const toast = useToast()
  const [f, setF] = useState({ c: '', ty: 'CL', a: inputDate(day0() + DAY), b: inputDate(day0() + 3 * DAY) })
  const ids = new Set(C.map((c) => c.id))
  const L = LV.filter((l) => ids.has(l.c))
  const absent = C.filter((c) => attOf(c) === 'Absent')
  const coverOf = (c) => (REPS[`${c.stn}|${ymd(day0())}`] || []).join(', ')
  const upcoming = L.filter((l) => l.st === 'Approved' && l.b >= day0())
  return (
    <>
      <PageHead title="Leave management" sub="Leave requests and balances, today's unplanned absences, and replacement cover so stations stay staffed." />
      <Kpis items={[
        { v: L.filter((l) => l.st === 'Pending').length, l: 'Requests to approve' },
        { v: C.filter((c) => attOf(c) === 'On leave').length, l: 'On leave today' },
        { v: absent.length, l: 'Absent today', tone: 'r' },
        { v: absent.filter((c) => coverOf(c)).length, l: 'Absences covered' },
      ]} />
      <Card title="Replacement requirements">
        {upcoming.length ? (
          <Table cols={['Employee', 'Approved leave', 'Riders on duty / needed#', 'Cover']}>
            {upcoming.map((l) => {
              const c = cOf(l.c)
              const g = rosGap(c.stn, Math.max(l.a, day0()))
              return <tr key={l.id}><Td>{c.n}<br /><small className="text-muted">{STATIONS[c.stn].name}</small></Td><Td>{fD(l.a)} – {fD(l.b)}</Td><Td num>{g.rid} / {g.needR}</Td><Td>{c.r === 'Rider' && g.rid < g.needR ? <Badge tone="r">Replacement needed</Badge> : <Badge tone="g">Covered</Badge>}</Td></tr>
            })}
          </Table>
        ) : <Empty>No upcoming approved leave</Empty>}
      </Card>
      <Card title="Requests">
        <Table cols={['Employee', 'Type', 'Dates', 'Days#', 'Balance', 'Cover', 'Status', '']}>
          {L.slice().reverse().map((l) => {
            const c = cOf(l.c)
            const left = lvLeft(c, l.ty)
            return (
              <tr key={l.id}>
                <Td><CrewLink c={c} /><br /><small className="text-muted">{c.r} · {STATIONS[c.stn].name}</small></Td><Td>{LTYPES[l.ty]}</Td><Td>{fD(l.a)} – {fD(l.b)}</Td><Td num>{lvDays(l)}</Td>
                <Td>{left} {l.ty} left</Td>
                <Td>{l.cov || (c.r === 'Rider' ? <span className="font-semibold text-accent">Needs cover</span> : 'Team covers')}</Td>
                <Td><Badge tone={l.st === 'Approved' ? 'g' : l.st === 'Rejected' ? 'r' : 'y'}>{l.st}</Badge></Td>
                <Td className="whitespace-nowrap">{l.st === 'Pending' && !readOnly && <><Button small variant="primary" disabled={left < lvDays(l)} title={left < lvDays(l) ? 'Not enough balance' : undefined} onClick={() => say(toast, lvDecide(l, true))}>Approve</Button> <Button small onClick={() => lvDecide(l, false)}>Reject</Button></>}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
      <Card title="Unplanned absence today">
        {absent.length ? (
          <Table cols={['Employee', 'Station', 'Shift', 'Replacement', '']}>
            {absent.map((c) => <tr key={c.id}><Td>{c.n}</Td><Td>{STATIONS[c.stn].name}</Td><Td>{shiftOf(c)}</Td><Td>{coverOf(c) || <span className="font-semibold text-accent">None</span>}</Td><Td>{!readOnly && stations.includes(c.stn) && <Button small onClick={() => say(toast, addReliever(c.stn, day0()))}>Assign reliever</Button>}</Td></tr>)}
          </Table>
        ) : <Empty>Nobody absent today</Empty>}
      </Card>
      {!readOnly && (
        <Card title="New request">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-[13px] text-muted">Employee<select className={inputCls} value={f.c} onChange={(e) => setF({ ...f, c: e.target.value })}><option value="">Select</option>{C.map((c) => <option key={c.id} value={c.id}>{c.n} · {STATIONS[c.stn].name}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Type<select className={inputCls} value={f.ty} onChange={(e) => setF({ ...f, ty: e.target.value })}>{Object.entries(LTYPES).map(([k, v]) => <option key={k} value={k}>{v} ({LBAL[k]} a year)</option>)}</select></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">From<input type="date" className={inputCls} value={f.a} onChange={(e) => setF({ ...f, a: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">To<input type="date" className={inputCls} value={f.b} onChange={(e) => setF({ ...f, b: e.target.value })} /></label>
            <Button variant="primary" onClick={() => say(toast, lvNew(f.c, f.ty, new Date(`${f.a}T00:00:00`).getTime(), new Date(`${f.b}T00:00:00`).getTime()))}>Submit request</Button>
          </div>
        </Card>
      )}
    </>
  )
}
