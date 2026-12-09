import { STATIONS } from '@/config/scope.js'
import { Badge, Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { SHC, addReliever, day0, fillGaps, rosGap, rosOf, setRos, wk0 } from './services/crew.js'
import { sel, useCrew } from './components/parts.jsx'
import { DAY } from './components/shared.jsx'

const dLabel = (d) => new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })

/* ---------- Roster planning ---------- */
export default function RosterPlanning({ readOnly }) {
  const { C, stations } = useCrew()
  const toast = useToast()
  const days = Array.from({ length: 7 }, (_, i) => wk0() + i * DAY)
  return (
    <>
      <PageHead title="Roster planning" sub="This week's shifts and weekly offs for every employee, with daily coverage against need and relievers for any gap." actions={!readOnly && <Button variant="yellow" onClick={() => toast(`${fillGaps(stations)} reliever shifts added`)}>Fill all gaps with relievers</Button>} />
      {stations.map((k) => (
        <Card key={k} title={STATIONS[k].name}>
          <Table cols={['Employee', ...days.map(dLabel)]}>
            {C.filter((c) => c.stn === k).map((c) => (
              <tr key={c.id}>
                <Td>{c.n}<br /><small className="text-muted">{c.r}</small></Td>
                {days.map((d) => {
                  const r = rosOf(c, d)
                  return <Td key={d} className={d === day0() ? 'bg-brand/10' : ''}>{r === 'LV' ? <Badge tone="r">Leave</Badge> : <select className={sel} disabled={readOnly} value={r} onChange={(e) => setRos(c, d, e.target.value)} aria-label={`${c.n} ${dLabel(d)}`}>{['M', 'E', 'N', 'OFF'].map((x) => <option key={x} value={x}>{x === 'OFF' ? 'Off' : x}</option>)}</select>}</Td>
                })}
              </tr>
            ))}
            <tr>
              <Td><b>Riders on</b><br /><small className="text-muted">need {rosGap(k, day0()).needR}</small></Td>
              {days.map((d) => {
                const g = rosGap(k, d)
                const short = g.rid < g.needR || !g.sup
                return <Td key={d} className={short ? 'font-semibold text-accent' : ''}>{g.rid}{g.rep ? ` (+${g.rep})` : ''}{!g.sup && <><br /><small>No supervisor</small></>}{short && !readOnly && <><br /><Button small onClick={() => toast(addReliever(k, d))}>Add reliever</Button></>}</Td>
              })}
            </tr>
          </Table>
        </Card>
      ))}
      <p className="text-[13.5px] text-muted">Every employee gets one weekly off. Approved leave shows here automatically. Shifts: {Object.entries(SHC).slice(0, 3).map(([k, v]) => `${k} = ${v}`).join(', ')}.</p>
    </>
  )
}
