import { Button, Card, LinkBtn, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { addReliever, day0, fillGaps, rosGap, rosOf, setRos, stnName, wk0 } from './services/crew.js'
import { sel, useCrew } from './components/parts.jsx'
import { DAY } from './components/shared.jsx'
import { USE_API } from '@/config/env.js'
import { LiveRosterPlanning } from './components/LiveCrewTime.jsx'

const dLabel = (d) => new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit' })

/* ---------- Roster planning ---------- */
function SampleRosterPlanning({ readOnly }) {
  const { C, stations } = useCrew()
  const toast = useToast()
  const days = Array.from({ length: 7 }, (_, i) => wk0() + i * DAY)
  return (
    <>
      <PageHead title="Roster planning" sub="This week's shifts and weekly offs for every employee, with daily coverage against need and relievers for any gap." actions={!readOnly && <Button variant="yellow" onClick={() => { const n = fillGaps(stations); toast(`${n} reliever shift${n === 1 ? '' : 's'} added`) }}>Fill all gaps with relievers</Button>} />
      {stations.map((k) => (
        <Card key={k} title={stnName(k)}>
          <Table cols={['Employee', ...days.map(dLabel)]}>
            {C.filter((c) => c.stn === k).map((c) => (
              <tr key={c.id}>
                <Td><b>{c.n}</b><br /><small className="text-muted">{c.r}</small></Td>
                {days.map((d) => {
                  const r = rosOf(c, d)
                  return <Td key={d} className={d === day0() ? 'bg-brand/10' : ''}>{r === 'LV' ? <small>Leave</small> : <select className={sel} disabled={readOnly} value={r} onChange={(e) => setRos(c, d, e.target.value)} aria-label={`${c.n} ${fD(d)}`}>{['M', 'E', 'N', 'OFF'].map((x) => <option key={x} value={x}>{x === 'OFF' ? 'Off' : x}</option>)}</select>}</Td>
                })}
              </tr>
            ))}
            <tr>
              <Td><b>Riders on</b><br /><small className="text-muted">need {rosGap(k, days[0]).needR}</small></Td>
              {days.map((d) => {
                const g = rosGap(k, d)
                const short = g.rid < g.needR || !g.sup
                return <Td key={d} className={short ? 'text-accent' : 'text-ok'}><b>{g.rid}</b>{g.rep ? <> <small>({g.rep} rel.)</small></> : ''}{!g.sup && <><br /><small>No supervisor</small></>}{short && !readOnly && <><br /><LinkBtn onClick={() => toast(addReliever(k, d))}>Add reliever</LinkBtn></>}</Td>
              })}
            </tr>
          </Table>
        </Card>
      ))}
      <p className="text-[13.5px] text-muted">Every employee gets one weekly off. Approved leave shows here automatically.</p>
    </>
  )
}

// api mode: the live screen (components/LiveCrewTime.jsx); otherwise the reference sample
export default function RosterPlanning(props) {
  return USE_API ? <LiveRosterPlanning {...props} /> : <SampleRosterPlanning {...props} />
}
