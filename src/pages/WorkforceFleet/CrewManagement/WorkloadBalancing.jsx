import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { Badge, Card, PageHead, Table, Td } from '@/components/ui'
import { RULE_CAP, attOf, hrs, riderLoad, tsOf, tsWork } from './services/crew.js'
import { Bar, CrewLink, useCrew } from './components/parts.jsx'

/* ---------- Workload balancing ---------- */
export default function WorkloadBalancing() {
  const { C, orders, stations } = useCrew()
  const R = C.filter((c) => c.r === 'Rider')
  const cap = RULE_CAP()
  return (
    <>
      <PageHead title="Workload" sub="Drops assigned to each rider against the daily cap, and shipments per station crew member." />
      <Card title="Workload balancing">
        <Table cols={['Rider', 'Hub', 'Available tasks#', 'Assigned tasks#', 'Working hours#', 'Balance']}>
          {R.map((c) => {
            const avail = orders.filter((o) => o.stn === c.stn && o.st === 'DS' && !o.drs).length
            const asg = riderLoad(c.n, c.stn)
            const [b, t] = asg > cap * 0.8 ? ['Overloaded', 'r'] : asg < cap * 0.2 && avail ? ['Can take more', 'y'] : ['Balanced', 'g']
            return <tr key={c.id}><Td><CrewLink c={c} /></Td><Td>{STATIONS[c.stn].name}</Td><Td num>{avail}</Td><Td num>{asg}</Td><Td num>{hrs(tsWork(tsOf(c)))}</Td><Td><Badge tone={t}>{b}</Badge></Td></tr>
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Available tasks are shipments at the station not yet on a run sheet. Move work from overloaded riders in <Link to="/lastmile-dispatch/reassignment" className="font-semibold text-info">Dispatch › Reassignment</Link>.</p>
      </Card>
      <Card title="Riders">
        <Table cols={['Rider', 'Station', 'Out now#', 'Delivered#', 'Failed#', 'Load']}>
          {R.map((c) => {
            const m = orders.filter((o) => o.rider === c.n && o.stn === c.stn)
            const n = (s) => m.filter((o) => s.includes(o.st)).length
            const u = ((n(['OFD']) + n(['DEL']) + n(['NDR'])) / cap) * 100
            return <tr key={c.id}><Td>{c.n}</Td><Td>{STATIONS[c.stn].name}</Td><Td num>{n(['OFD'])}</Td><Td num>{n(['DEL'])}</Td><Td num>{n(['NDR', 'RTO'])}</Td><Td><Bar p={u} warn={u > 90} /></Td></tr>
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Cap {cap} drops per rider per day.</p>
      </Card>
      <Card title="Stations">
        <Table cols={['Station', 'Crew present#', 'Shipments on hand#', 'Per person#']}>
          {stations.map((k) => {
            const pres = C.filter((c) => c.stn === k && ['Present', 'Late'].includes(attOf(c))).length
            const hand = orders.filter((o) => o.stn === k && ['INB', 'DS', 'HOLD', 'OFD'].includes(o.st)).length
            return <tr key={k}><Td>{STATIONS[k].name}</Td><Td num>{pres}</Td><Td num>{hand}</Td><Td num>{pres ? (hand / pres).toFixed(1) : '—'}</Td></tr>
          })}
        </Table>
      </Card>
    </>
  )
}
