import { useNetwork } from '@/hooks/useNetwork.js'
import { ST } from '@/data/network.js'
import { Badge, Card, Grid, PageHead, Table, Td } from '@/components/ui'
import { PST, SMACH, ST2P } from './services/admin.js'
import { PB } from './components/shared.jsx'

/* ---------- Status system ---------- */
export default function StatusSystem() {
  const { orders } = useNetwork()
  const n = (p) => orders.filter((o) => ST2P[o.st] === p).length
  return (
    <>
      <PageHead title="Universal status system" sub="Shared presentation states used for badges and colours everywhere. Shipments, trips, bags, returns and COD keep their own state machines and map onto these." />
      <Grid cols="g21">
        <Card title="Shipment state machine">
          <Table cols={['Own state', 'Shown as', 'Shipments now#']}>
            {Object.keys(ST).map((k) => <tr key={k}><Td><Badge tone={ST[k][1]}>{ST[k][0]}</Badge> <small className="font-mono text-muted">{k}</small></Td><Td><PB p={ST2P[k]} /></Td><Td num>{orders.filter((o) => o.st === k).length}</Td></tr>)}
          </Table>
        </Card>
        <Card title="Shared states">
          <Table cols={['State', 'Shipments#']}>
            {PST.map(([p]) => <tr key={p}><Td><PB p={p} /></Td><Td num>{n(p) || '—'}</Td></tr>)}
          </Table>
        </Card>
      </Grid>
      <Grid>
        {SMACH.map(([nm, L]) => (
          <Card key={nm} title={`${nm} state machine`}>
            <Table cols={['Own state', 'Shown as']}>{L.map(([a, b]) => <tr key={a}><Td>{a}</Td><Td><PB p={b} /></Td></tr>)}</Table>
          </Card>
        ))}
      </Grid>
    </>
  )
}
