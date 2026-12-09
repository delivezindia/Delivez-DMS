import { STATIONS } from '@/config/scope.js'
import { Badge, Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { hm, hrs, liveSt, shiftOf, tsOf, tsWork } from './services/crew.js'
import { CrewLink, useCrew } from './components/parts.jsx'

/* ---------- Attendance monitor ---------- */
const MON_ORDER = ['Absent', 'Late', 'Not yet in', 'On break', 'Checked in', 'Checked out', 'On leave']

const MON_TONE = { 'Checked in': 'g', Late: 'y', 'On break': 'b', Absent: 'r' }

export default function AttendanceMonitor() {
  const { C } = useCrew()
  const L = C.map((c) => ({ c, s: liveSt(c), t: tsOf(c) })).sort((a, b) => MON_ORDER.indexOf(a.s) - MON_ORDER.indexOf(b.s))
  const n = (s) => L.filter((x) => x.s === s).length
  return (
    <>
      <PageHead title="Attendance monitor" sub="Live view of who is checked in, late, on break, absent or on leave across your hubs." />
      <Kpis items={[{ v: n('Checked in'), l: 'Checked in' }, { v: n('Late'), l: 'Late' }, { v: n('On break'), l: 'On break' }, { v: n('Absent'), l: 'Absent', tone: 'r' }, { v: n('On leave'), l: 'On leave' }, { v: n('Not yet in'), l: 'Not yet in' }]} />
      <Card title="Employees">
        <Table cols={['Employee', 'Hub', 'Shift', 'Status', 'Check-in', 'Working#']}>
          {L.map(({ c, s, t }) => <tr key={c.id}><Td><CrewLink c={c} /><br /><small className="text-muted">{c.r}</small></Td><Td>{STATIONS[c.stn].name}</Td><Td>{shiftOf(c)}</Td><Td><Badge tone={MON_TONE[s] ?? 'n'}>{s}</Badge></Td><Td>{t ? hm(t.in) : '—'}</Td><Td num>{t ? hrs(tsWork(t)) : '—'}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
