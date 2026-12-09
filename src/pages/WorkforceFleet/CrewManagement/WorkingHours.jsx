import { STATIONS } from '@/config/scope.js'
import { Badge, Button, Card, Chip, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { LIM, attOf, attTone, breaches, dutyStop, hm, hrs, isStopped, liveSt, onBreak, shiftOf, ts, tsOT, tsOf, tsWork, wkHrs } from './services/crew.js'
import { CrewLink, useCrew } from './components/parts.jsx'

/* ---------- Working hours & limits ---------- */
export default function WorkingHours({ readOnly }) {
  const { C, stations } = useCrew()
  const toast = useToast()
  const B = C.map((c) => ({ c, b: breaches(c) })).filter((x) => x.b.length)
  const T = C.map((c) => tsOf(c))
  return (
    <>
      <PageHead title="Check-in, breaks and overtime" sub="Today's timesheet for every employee. Hours beyond 8 worked count as overtime and go to HR payroll as hours, not money." />
      <Card title={`Duty limits · ${B.length} breaches`}>
        {B.length ? (
          <Table cols={['Employee', 'Today', 'This week', 'Breach', '']}>
            {B.map(({ c, b }) => (
              <tr key={c.id} className="[&>td]:bg-[#fdeff0]">
                <Td><CrewLink c={c} /></Td><Td>{hrs(tsWork(tsOf(c)))}</Td><Td>{wkHrs(c)} h</Td><Td>{b.map((x) => <Chip key={x}>{x}</Chip>)}</Td>
                <Td>{isStopped(c) ? <><Badge>No new tasks today</Badge>{!readOnly && <Button small className="ml-1.5" onClick={() => toast(dutyStop(c, false))}>Resume</Button>}</> : !readOnly && <Button small variant="red" onClick={() => toast(dutyStop(c, true))}>Stop new assignments</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No duty limit breaches</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Limits: {LIM.day} h a day, {LIM.week} h a week, {LIM.ot} h overtime a day, a break after {LIM.brk} h. A stopped rider is not offered work in dispatch for the rest of the day.</p>
      </Card>
      <Kpis items={[
        { v: T.filter((t) => t && !t.out && !onBreak(t)).length, l: 'On duty now' }, { v: T.filter((t) => onBreak(t) && !t.out).length, l: 'On break' },
        { v: T.filter((t) => t?.out).length, l: 'Checked out' }, { v: C.filter((c) => liveSt(c) === 'Not yet in').length, l: 'Not checked in' },
        { v: hrs(T.reduce((a, t) => a + tsOT(t), 0)), l: 'Overtime today' },
      ]} />
      {stations.map((k) => (
        <Card key={k} title={STATIONS[k].name}>
          <Table cols={['Employee', 'Shift', 'Check-in', 'Breaks', 'Check-out', 'Worked', 'Overtime', '']}>
            {C.filter((c) => c.stn === k).map((c) => {
              const t = tsOf(c)
              const a = attOf(c)
              return (
                <tr key={c.id}>
                  <Td>{c.n}<br /><small className="text-muted">{c.r}</small></Td><Td className="text-[13px]">{shiftOf(c)}</Td>
                  <Td>{t ? hm(t.in) : ['Absent', 'On leave'].includes(a) ? <Badge tone={attTone(a)}>{a}</Badge> : '—'}</Td>
                  <Td className="text-[13px]">{t?.br.map((b) => `${hm(b[0])}–${b[1] ? hm(b[1]) : 'now'}`).join(', ') || '—'}</Td>
                  <Td>{t ? (t.out ? hm(t.out) : <Badge tone="g">On duty</Badge>) : '—'}</Td>
                  <Td>{t ? hrs(tsWork(t)) : '—'}</Td><Td className={tsOT(t) ? 'font-semibold text-[#b06000]' : ''}>{t && tsOT(t) ? hrs(tsOT(t)) : '—'}</Td>
                  <Td className="whitespace-nowrap">{!readOnly && (!t ? !['Absent', 'On leave'].includes(a) && <Button small onClick={() => ts.in(c)}>Check in</Button> : !t.out && <>{onBreak(t) ? <Button small onClick={() => ts.brkEnd(c)}>End break</Button> : <Button small onClick={() => ts.brk(c)}>Break</Button>} <Button small variant="primary" onClick={() => toast(ts.out(c))}>Check out</Button></>)}</Td>
                </tr>
              )
            })}
          </Table>
        </Card>
      ))}
    </>
  )
}
