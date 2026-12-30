import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { LBAL, LTYPES, LV, REPS, addReliever, attOf, cOf, day0, lvDays, lvDecide, lvNew, lvUsed, rosGap, shiftOf, ymd } from './services/crew.js'
import { say, useCrew } from './components/parts.jsx'
import { DAY } from './components/shared.jsx'
import { USE_API } from '@/config/env.js'
import { LiveLeaveIntegration } from './components/LiveCrewTime.jsx'

const inputDate = (t) => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 10)

/* ---------- Leave management ---------- */
function SampleLeaveIntegration({ readOnly }) {
  const { C, stations } = useCrew()
  const toast = useToast()
  const [f, setF] = useState({ c: '', ty: 'CL', a: inputDate(day0() + DAY), b: inputDate(day0() + 2 * DAY) })
  const ids = new Set(C.map((c) => c.id))
  const L = LV.filter((l) => ids.has(l.c)).slice().reverse()
  const ab = C.filter((c) => attOf(c) === 'Absent')
  const repsOf = (c) => REPS[`${c.stn}|${ymd(day0())}`] || []
  const up = LV.filter((l) => l.st === 'Approved' && l.b >= day0()).map((l) => [l, cOf(l.c)]).filter(([, c]) => c && stations.includes(c.stn))
  const cid = ids.has(f.c) ? f.c : C[0]?.id ?? ''
  return (
    <>
      <PageHead title="Leave management" sub="Leave requests and balances, today's unplanned absences, and replacement cover so stations stay staffed." />
      <Card title="Replacement requirements">
        {up.length ? (
          <Table cols={['Employee', 'Approved leave', 'Riders on duty / needed#', 'Cover']}>
            {up.map(([l, c]) => {
              const g = rosGap(c.stn, Math.max(l.a, day0()))
              return <tr key={l.id}><Td><b>{c.n}</b><br /><small className="text-muted">{c.r} · {STATIONS[c.stn].name}</small></Td><Td>{fD(l.a)} – {fD(l.b)}</Td><Td num>{g.rid}/{g.needR}</Td><Td>{g.rid < g.needR ? <Badge tone="r">Replacement needed</Badge> : <Badge tone="g">Covered</Badge>}</Td></tr>
            })}
          </Table>
        ) : <Empty>No upcoming approved leave</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Approved leave from the HRMS reduces the roster; gaps go to Shift replacement.</p>
      </Card>
      <Kpis items={[
        { v: L.filter((l) => l.st === 'Pending').length, l: 'Requests to approve' },
        { v: C.filter((c) => attOf(c) === 'On leave').length, l: 'On leave today' },
        { v: ab.length, l: 'Absent today', tone: 'r' },
        { v: ab.filter((c) => repsOf(c).length).length, l: 'Absences covered', tone: 'g' },
      ]} />
      <Card title="Requests">
        <Table empty cols={['Employee', 'Type', 'Dates', 'Days#', 'Balance', 'Cover', 'Status', '']}>
          {L.map((l) => {
            const c = cOf(l.c)
            const n = lvDays(l)
            const bal = LBAL[l.ty] - lvUsed(c, l.ty)
            return (
              <tr key={l.id}>
                <Td><b>{c.n}</b><br /><small className="text-muted">{c.r} · {STATIONS[c.stn].name}</small></Td><Td>{LTYPES[l.ty]}</Td><Td>{fD(l.a)}{n > 1 ? ` – ${fD(l.b)}` : ''}</Td><Td num>{n}</Td>
                <Td>{bal} {l.ty} left</Td>
                <Td>{l.cov ? l.cov : c.r === 'Rider' ? <small className="text-accent">Needs cover</small> : <small>Team covers</small>}</Td>
                <Td><Badge tone={l.st === 'Approved' ? 'g' : l.st === 'Rejected' ? 'r' : 'y'}>{l.st}</Badge></Td>
                <Td className="whitespace-nowrap">{l.st === 'Pending' && !readOnly && <><Button small variant="primary" disabled={bal < n} title={bal < n ? 'Not enough balance' : undefined} onClick={() => say(toast, lvDecide(l, true))}>Approve</Button> <Button small onClick={() => lvDecide(l, false)}>Reject</Button></>}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
      <Card title="Unplanned absence today">
        <Table empty cols={['Employee', 'Station', 'Shift', 'Replacement', '']}>
          {ab.map((c) => {
            const rp = repsOf(c)
            return <tr key={c.id}><Td><b>{c.n}</b><br /><small className="text-muted">{c.r}</small></Td><Td>{STATIONS[c.stn].name}</Td><Td>{shiftOf(c).split(' ')[0]}</Td><Td>{rp.length ? rp.join(', ') : <span className="text-accent">None</span>}</Td><Td>{!rp.length && !readOnly && <Button small variant="primary" onClick={() => say(toast, addReliever(c.stn, day0()))}>Assign reliever</Button>}</Td></tr>
          })}
        </Table>
      </Card>
      {!readOnly && (
        <Card title="New request">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-[13px] text-muted">Employee<select className={inputCls} value={cid} onChange={(e) => setF({ ...f, c: e.target.value })}>{C.map((c) => <option key={c.id} value={c.id}>{c.n}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Type<select className={inputCls} value={f.ty} onChange={(e) => setF({ ...f, ty: e.target.value })}>{Object.entries(LTYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">From<input type="date" className={inputCls} value={f.a} onChange={(e) => setF({ ...f, a: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">To<input type="date" className={inputCls} value={f.b} onChange={(e) => setF({ ...f, b: e.target.value })} /></label>
          </div>
          <Button variant="primary" className="mt-2" onClick={() => say(toast, lvNew(cid, f.ty, new Date(`${f.a}T00:00:00`).getTime(), new Date(`${f.b}T00:00:00`).getTime()))}>Submit request</Button>
        </Card>
      )}
    </>
  )
}

// api mode: the live screen (components/LiveCrewTime.jsx); otherwise the reference sample
export default function LeaveIntegration(props) {
  return USE_API ? <LiveLeaveIntegration {...props} /> : <SampleLeaveIntegration {...props} />
}
