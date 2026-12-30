import { STATIONS } from '@/config/scope.js'
import { Badge, Button, Card, Chip, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { LIM, attOf, breaches, dutyStop, empId, hm, hrs, isStopped, onBreak, shiftOf, stnName, ts, tsOT, tsOf, tsWork, wkHrs } from './services/crew.js'
import { spaced, useCrew } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveWorkingHours } from './components/LiveCrewTime.jsx'

/* ---------- Working hours & limits ---------- */
function SampleWorkingHours({ readOnly }) {
  const { C, stations } = useCrew()
  const toast = useToast()
  const B = C.map((c) => ({ c, b: breaches(c) })).filter((x) => x.b.length)
  const T = C.map((c) => tsOf(c))
  return (
    <>
      <PageHead title="Check-in, breaks and overtime" sub="Today's timesheet for every employee. Hours beyond 8 worked count as overtime and go to HR payroll as hours, not money." />
      <Card title={`Duty limits · ${B.length} breaches`}>
        <Table empty cols={['Employee', 'Today', 'This week', 'Breach', '']}>
          {B.map(({ c, b }) => (
            <tr key={c.id} className="[&>td]:bg-[#fde8ea]">
              <Td><b>{c.n}</b><br /><small className="text-muted">{STATIONS[c.stn].name}</small></Td><Td>{hrs(tsWork(tsOf(c)))}</Td><Td>{wkHrs(c)} h</Td><Td>{spaced(b.map((x) => <Chip key={x} tone="er">{x}</Chip>))}</Td>
              <Td>{isStopped(c) ? <Badge>No new tasks</Badge> : !readOnly && <Button small onClick={() => toast(dutyStop(c, true))}>Stop new assignments</Button>}</Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Limits: {LIM.day} h a day, {LIM.week} h a week, {LIM.ot} h overtime a day, a break after {LIM.brk} h.</p>
      </Card>
      <Kpis items={[
        { v: T.filter((t) => t && !t.out).length, l: 'On duty now', tone: 'g' }, { v: T.filter((t) => onBreak(t) && !t.out).length, l: 'On break' },
        { v: T.filter((t) => t?.out).length, l: 'Checked out' }, { v: T.filter((t) => !t).length, l: 'Not checked in' },
        { v: hrs(T.reduce((a, t) => a + tsOT(t), 0)), l: 'Overtime today' },
      ]} />
      {stations.map((k) => (
        <Card key={k} title={stnName(k)}>
          <Table empty cols={['Employee', 'Shift', 'Check-in', 'Breaks', 'Check-out', 'Worked', 'Overtime', '']}>
            {C.filter((c) => c.stn === k).map((c) => {
              const t = tsOf(c)
              const a = attOf(c)
              return (
                <tr key={c.id}>
                  <Td><b>{c.n}</b><br /><small className="font-mono text-muted">{empId(c)} · {c.r}</small></Td><Td><small>{shiftOf(c)}</small></Td>
                  <Td>{t ? hm(t.in) : ['Absent', 'On leave'].includes(a) ? <Badge tone="r">{a}</Badge> : <Badge tone="n">—</Badge>}</Td>
                  <Td>{t && t.br.length ? t.br.map((b, i) => <span key={i}>{i > 0 && <br />}{hm(b[0])}–{b[1] ? hm(b[1]) : 'now'}</span>) : '—'}</Td>
                  <Td>{t ? (t.out ? hm(t.out) : <Badge tone="g">On duty</Badge>) : '—'}</Td>
                  <Td>{t ? hrs(tsWork(t)) : '—'}</Td><Td className={tsOT(t) > 0 ? 'text-[#b35c00]' : ''}>{t && tsOT(t) ? hrs(tsOT(t)) : '—'}</Td>
                  <Td className="whitespace-nowrap">{!readOnly && (!t ? !['Absent', 'On leave'].includes(a) && <Button small variant="primary" onClick={() => ts.in(c)}>Check in</Button> : !t.out && <>{onBreak(t) ? <Button small onClick={() => ts.brkEnd(c)}>End break</Button> : <Button small onClick={() => ts.brk(c)}>Break</Button>} <Button small onClick={() => toast(ts.out(c))}>Check out</Button></>)}</Td>
                </tr>
              )
            })}
          </Table>
        </Card>
      ))}
    </>
  )
}

// api mode: the live screen (components/LiveCrewTime.jsx); otherwise the reference sample
export default function WorkingHours(props) {
  return USE_API ? <LiveWorkingHours {...props} /> : <SampleWorkingHours {...props} />
}
