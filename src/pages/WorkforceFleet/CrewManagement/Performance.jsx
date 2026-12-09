import { STATIONS } from '@/config/scope.js'
import { Badge, Card, PageHead, Table, Td } from '@/components/ui'
import { pct } from '@/utils/format.js'
import { hrs, quality, riderStats, tsOf, tsWork } from './services/crew.js'
import { Bar, CrewLink, useCrew } from './components/parts.jsx'

/* ---------- Performance ---------- */
export default function Performance() {
  const { C, orders } = useCrew()
  const R = C.filter((c) => c.r === 'Rider')
  const S = R.map((c) => ({ c, s: riderStats(c, orders), q: quality(c) })).sort((a, b) => b.s.score - a.s.score)
  const t3 = (v, a, b) => (v == null ? 'n' : v >= a ? 'g' : v >= b ? 'y' : 'r')
  return (
    <>
      <PageHead title="Crew performance" sub="Productivity, SLA and customer ratings for the selected date range." />
      <Card title="Quality and utilisation">
        <Table cols={['Rider', 'Station', 'POD compliance', 'Damage or complaints#', 'Quality score', 'On duty', 'Delivering', 'Utilisation']}>
          {S.map(({ c, s, q }) => {
            const duty = tsWork(tsOf(c))
            const dlv = Math.min(duty, (s.ofd + s.del) * 0.35)
            return <tr key={c.id}><Td><CrewLink c={c} /></Td><Td>{STATIONS[c.stn].name}</Td><Td>{q.pc}%</Td><Td num>{q.cm}</Td><Td><Badge tone={t3(q.q, 90, 75)}>{q.q}</Badge></Td><Td>{hrs(duty)}</Td><Td>{hrs(dlv)}</Td><Td>{duty ? <Bar p={(dlv / duty) * 100} /> : '—'}</Td></tr>
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Quality counts POD done correctly and complaints or damage. Utilisation is time spent delivering against time on duty today.</p>
      </Card>
      <Card title="Leaderboard">
        <Table cols={['Rider', 'Station', 'Delivered#', 'Per hour on duty#', 'First attempt', 'On-time vs SLA', 'Customer rating', 'Score#']}>
          {S.map(({ c, s }) => <tr key={c.id}><Td><CrewLink c={c} /></Td><Td>{STATIONS[c.stn].name}</Td><Td num>{s.del}</Td><Td num>{s.perHr}</Td><Td><Badge tone={t3(s.fa, 90, 75)}>{pct(s.fa)}</Badge></Td><Td><Badge tone={t3(s.sla, 95, 85)}>{pct(s.sla)}</Badge></Td><Td>★ {s.rt} ({s.cnt})</Td><Td num><b>{s.score}</b></Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
