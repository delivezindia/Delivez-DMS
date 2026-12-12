import { STATIONS } from '@/config/scope.js'
import { Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { RDYN, dynTriggers, rtDyn, rtMove } from './services/routing.js'
import { UBar, useRE } from './components/parts.jsx'

export default function DynamicRouting({ readOnly }) {
  const { drs, user } = useRE()
  const toast = useToast()
  const { traf, capc, fail } = dynTriggers(drs)
  const reseq = (d, k) => { rtDyn(d, k, user.name); toast(`${d.id} re-sequenced`) }
  const crew = (d) => <>{d.rider}<br /><small className="text-muted">{STATIONS[d.stn].name}</small></>

  return (
    <>
      <PageHead title="Dynamic routing" sub="Live re-planning when traffic builds, crew or vehicle capacity changes, or a stop fails. Each suggestion keeps hard constraints in place." />
      <Kpis items={[
        { v: traf.length, l: 'Runs hit by traffic', tone: traf.length ? 'y' : undefined },
        { v: capc.length, l: 'Capacity changes', tone: capc.length ? 'r' : undefined },
        { v: fail.length, l: 'Runs with failed stops', tone: fail.length ? 'y' : undefined },
        { v: RDYN.length, l: 'Re-plans today' },
      ]} />
      <Card title="Traffic">
        <p className="mb-2 text-[13.5px] text-muted">Congestion is estimated from time of day and area. Re-sequencing puts urgent stops first, then the nearest.</p>
        {traf.length ? (
          <Table cols={['Run', 'Crew', 'Pending stops#', 'Congestion', 'Expected delay#', '']}>
            {traf.map(({ d, p, t, delay }) => (
              <tr key={d.id}>
                <Td className="font-mono">{d.id}</Td><Td>{crew(d)}</Td><Td num>{p.length}</Td><Td><UBar p={t * 100} /></Td><Td num>{delay} min</Td>
                <Td>{!readOnly && <Button small onClick={() => reseq(d, 'Traffic')}>Re-sequence</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No runs in heavy traffic right now</Empty>}
      </Card>
      <Card title="Capacity changes">
        <p className="mb-2 text-[13.5px] text-muted">Moves pending stops to the best-scoring rider at the same station who passes every hard constraint.</p>
        {capc.length ? (
          <Table cols={['Run', 'Crew', 'Pending stops#', 'Change', '']}>
            {capc.map(({ d, p, why }) => (
              <tr key={d.id}>
                <Td className="font-mono">{d.id}</Td><Td>{d.rider}</Td><Td num>{p.length}</Td><Td className="font-semibold text-accent">{why}</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => { const n = rtMove(d, user.name); toast(n ? `${plural(n, 'stop')} moved` : 'No rider passes the hard constraints for these stops', !n) }}>Move stops</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No crew or vehicle capacity changes on open runs</Empty>}
      </Card>
      <Card title="Failed stops">
        {fail.length ? (
          <Table cols={['Run', 'Crew', 'Failed#', 'Remaining#', '']}>
            {fail.map(({ d, f, p }) => (
              <tr key={d.id}>
                <Td className="font-mono">{d.id}</Td><Td>{d.rider}</Td><Td num>{f}</Td><Td num>{p.length}</Td>
                <Td>{!readOnly && <Button small onClick={() => reseq(d, 'Failed stop')}>Re-plan remaining</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No failed stops on open runs</Empty>}
      </Card>
      <Card title="Re-plan log">
        {RDYN.length ? (
          <Table cols={['Time', 'Run', 'Trigger', 'Change', 'By']}>
            {RDYN.slice(0, 10).map((x) => <tr key={x.t + x.d}><Td className="whitespace-nowrap">{fT(x.t)}</Td><Td className="font-mono">{x.d}</Td><Td>{x.k}</Td><Td><small>{x.c}</small></Td><Td>{x.by}</Td></tr>)}
          </Table>
        ) : <Empty>No re-plans yet</Empty>}
      </Card>
    </>
  )
}
