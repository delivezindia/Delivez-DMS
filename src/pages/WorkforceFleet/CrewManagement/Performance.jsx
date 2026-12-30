import { STATIONS } from '@/config/scope.js'
import { NETWORK, RIDERS } from '@/data/network.js'
import { Badge, Card, PageHead, Table, Td } from '@/components/ui'
import { crew, day0, h01, hrs, rStats, tsOf, tsWork, rOrders } from './services/crew.js'
import { useCrew } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LivePerformance } from './components/LiveCrewWork.jsx'

const Cap = ({ children }) => <p className="mt-2 text-[13.5px] text-muted">{children}</p>
// Artifact uBar: yellow, orange above 85%, red above 100%.
const UBar = ({ u }) => (
  <div className="grid min-w-[110px] grid-cols-[1fr_44px] items-center gap-1.5">
    <div className="h-2.5 overflow-hidden rounded-[5px] bg-panel-2"><i className="block h-full" style={{ width: `${Math.min(100, u)}%`, background: u > 100 ? '#D40511' : u > 85 ? '#e06a00' : '#FFCC00' }} /></div>
    <b className="text-right text-[13px]">{u}%</b>
  </div>
)
const t3 = (v, a, b) => (v >= a ? 'g' : v >= b ? 'y' : 'r')

/* ---------- Crew performance ---------- */
function SamplePerformance() {
  const { stations, scope } = useCrew()
  const rO = rOrders(scope.rng)
  const pairs = stations.flatMap((k) => RIDERS[k].map((r) => [r, k]))
  const rows = pairs
    .map(([r, k]) => {
      const s = rStats(r, k, rO)
      const sla = s.D.length ? Math.round((s.D.filter((o) => o.pod.t <= o.sla).length / s.D.length) * 100) : null
      const rt = +(3.9 + h01(`${r}rt`) * 1).toFixed(1)
      const c = crew().find((x) => x.n === r)
      const h = Math.max(1, tsWork(c && tsOf(c)) || 7.5)
      const score = s.del ? Math.round(Math.min(100, (s.fa || 0) * 0.35 + (sla || 0) * 0.3 + (rt - 3) * 15 + (s.short ? 0 : 5))) : null
      return { r, k, s, sla, rt, cnt: Math.round(s.del * 0.4), pr: +(s.del / h).toFixed(1), score }
    })
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
  return (
    <>
      <PageHead title="Crew performance" sub="Productivity, SLA and customer ratings for the selected date range." />
      <Card title="Quality and utilisation">
        <Table empty cols={['Rider', 'Station', 'POD compliance', 'Damage or complaints#', 'Quality score', 'On duty', 'Delivering', 'Utilisation']}>
          {pairs.map(([r, k]) => {
            const D = NETWORK.orders.filter((o) => o.pod && o.pod.rider === r)
            const cm = Math.floor(h01(`${r}cm`) * 3)
            const pc = D.length ? Math.round(96 + h01(`${r}pc`) * 4) : null
            const q = D.length ? Math.max(0, Math.round(100 - cm * 8 - (100 - pc) * 2)) : null
            const c = crew().find((x) => x.n === r)
            const on = Math.max(0.5, tsWork(c && tsOf(c)))
            const act = Math.min(on, (NETWORK.orders.filter((o) => o.st === 'OFD' && o.rider === r).length + D.filter((o) => o.pod.t > day0()).length) * 0.35)
            return <tr key={`${k}|${r}`}><Td><b>{r}</b></Td><Td>{STATIONS[k].name}</Td><Td>{pc == null ? '—' : `${pc}%`}</Td><Td num>{cm}</Td><Td>{q == null ? '—' : <Badge tone={t3(q, 90, 75)}>{q}</Badge>}</Td><Td>{hrs(on)}</Td><Td>{hrs(act)}</Td><Td><UBar u={Math.round((act / on) * 100)} /></Td></tr>
          })}
        </Table>
        <Cap>Quality counts POD done correctly and complaints or damage. Utilisation is time spent delivering against time on duty today.</Cap>
      </Card>
      <Card title="Leaderboard">
        <Table empty cols={['Rider', 'Station', 'Delivered#', 'Per hour on duty#', 'First attempt', 'On-time vs SLA', 'Customer rating', 'Score']}>
          {rows.map((x) => (
            <tr key={`${x.k}|${x.r}`}>
              <Td><b>{x.r}</b></Td><Td>{STATIONS[x.k].name}</Td><Td num>{x.s.del}</Td><Td num>{x.s.del ? x.pr : '—'}</Td>
              <Td>{x.s.fa == null ? '—' : <Badge tone={t3(x.s.fa, 90, 75)}>{x.s.fa}%</Badge>}</Td>
              <Td>{x.sla == null ? '—' : <Badge tone={t3(x.sla, 95, 85)}>{x.sla}%</Badge>}</Td>
              <Td>{x.cnt ? <>★ {x.rt} <small>({x.cnt})</small></> : '—'}</Td>
              <Td>{x.score == null ? '—' : <b>{x.score}</b>}</Td>
            </tr>
          ))}
        </Table>
        <Cap>Score weighs first-attempt success, on-time delivery, customer rating and cash accuracy.</Cap>
      </Card>
    </>
  )
}

export default function Performance(props) {
  return USE_API ? <LivePerformance {...props} /> : <SamplePerformance {...props} />
}
