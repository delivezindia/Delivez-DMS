import { STATIONS } from '@/config/scope.js'
import { NETWORK } from '@/data/network.js'
import { Card, Empty, Grid, PageHead, Table, Td } from '@/components/ui'
import { fUse } from './services/fleet.js'
import { useFleet } from './components/parts.jsx'

/* ---------- Allocation ---------- */
export default function Allocation() {
  const { V } = useFleet(false)
  const used = V.filter((f) => fUse(f))
  const free = V.filter((f) => f.st === 'Active' && !fUse(f))
  return (
    <>
      <PageHead title={`${used.length} vehicles in use, ${free.length} free`} sub="Which vehicle is on which trip or run right now." />
      <Grid>
        <Card title="In use">
          {used.length ? <Table cols={['Vehicle', 'Type', 'Assignment', 'Driver / rider']}>{used.map((f) => <tr key={f.id}><Td className="font-mono text-[13px]">{f.id}</Td><Td>{f.t}</Td><Td>{fUse(f)}</Td><Td>{NETWORK.trips.find((t) => t.veh === f.id && t.st !== 'Arrived')?.drv ?? f.who}</Td></tr>)}</Table> : <Empty>Nothing in use</Empty>}
        </Card>
        <Card title="Available">
          {free.length ? <Table cols={['Vehicle', 'Type', 'Base']}>{free.map((f) => <tr key={f.id}><Td className="font-mono text-[13px]">{f.id}</Td><Td>{f.t}</Td><Td>{STATIONS[f.base]?.name ?? f.base}</Td></tr>)}</Table> : <Empty>No free vehicles</Empty>}
        </Card>
      </Grid>
    </>
  )
}
