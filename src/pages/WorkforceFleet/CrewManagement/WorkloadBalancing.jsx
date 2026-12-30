import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { Badge, Card, PageHead, Table, Td } from '@/components/ui'
import { NETWORK } from '@/data/network.js'
import { RULE_CAP, attOf, hrs, rStats, riderLoad, stnName, tsOf, tsWork, rOrders } from './services/crew.js'
import { Bar, useCrew } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveWorkloadBalancing } from './components/LiveCrewWork.jsx'

/* ---------- Workload balancing ---------- */
function SampleWorkloadBalancing() {
  const { C, orders, stations, scope } = useCrew()
  const rO = rOrders(scope.rng)
  const R = C.filter((c) => c.r === 'Rider')
  const cap = RULE_CAP()
  return (
    <>
      <PageHead title="Workload" sub="Drops assigned to each rider against the daily cap, and shipments per station crew member." />
      <Card title="Workload balancing">
        <Table empty cols={['Rider', 'Hub', 'Available tasks#', 'Assigned tasks#', 'Working hours#', 'Balance']}>
          {R.map((c) => {
            const avail = NETWORK.orders.filter((o) => o.stn === c.stn && o.st === 'DS' && !o.drs).length
            const asg = riderLoad(c.n, c.stn)
            const [b, t] = asg > cap * 0.8 ? ['Overloaded', 'r'] : asg < cap * 0.2 && avail ? ['Can take more', 'y'] : ['Balanced', 'g']
            return <tr key={c.id}><Td><b>{c.n}</b></Td><Td>{STATIONS[c.stn].name}</Td><Td num>{avail}</Td><Td num>{asg}</Td><Td num>{hrs(tsWork(tsOf(c)))}</Td><Td><Badge tone={t}>{b}</Badge></Td></tr>
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Available tasks are shipments at the station not yet on a run. Move work from overloaded riders in <Link to="/lastmile-dispatch/reassignment" className="font-semibold text-info">Dispatch › Reassignment</Link>.</p>
      </Card>
      <Card title="Riders">
        <Table empty cols={['Rider', 'Station', 'Out now#', 'Delivered#', 'Failed#', 'Load']}>
          {R.map((c) => {
            const s = rStats(c.n, c.stn, rO)
            const u = Math.round(((s.ofd + s.del + s.ndr) / cap) * 100)
            return <tr key={c.id}><Td><b>{c.n}</b></Td><Td>{STATIONS[c.stn].name}</Td><Td num>{s.ofd}</Td><Td num>{s.del}</Td><Td num>{s.ndr}</Td><Td><Bar p={u} warn={u > 90} /></Td></tr>
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Cap {cap} drops per rider per day (Administration › Rules)</p>
      </Card>
      <Card title="Stations">
        <Table empty cols={['Station', 'Crew present#', 'Shipments on hand#', 'Per person#']}>
          {stations.map((k) => {
            const pres = C.filter((c) => c.stn === k && ['Present', 'Late'].includes(attOf(c))).length
            const hand = orders.filter((o) => o.stn === k && ['INB', 'DS', 'HOLD', 'OFD'].includes(o.st)).length
            return <tr key={k}><Td>{stnName(k)}</Td><Td num>{pres}</Td><Td num>{hand}</Td><Td num>{pres ? (hand / pres).toFixed(1) : '—'}</Td></tr>
          })}
        </Table>
      </Card>
    </>
  )
}

export default function WorkloadBalancing(props) {
  return USE_API ? <LiveWorkloadBalancing {...props} /> : <SampleWorkloadBalancing {...props} />
}
