import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { batId, batSwap, cyclesOf, isEV, soh } from './services/fleet.js'
import { Bar, useFleet } from './components/parts.jsx'

/* ---------- Battery management ---------- */
export default function BatteryManagement({ readOnly }) {
  const { V } = useFleet(false)
  const toast = useToast()
  const E = V.filter(isEV).sort((a, b) => soh(a) - soh(b))
  return (
    <>
      <PageHead title="Battery management" sub="Health, charge cycles and warranty for every EV battery, with replacement when health falls below 80%." />
      <Kpis items={[{ v: E.length, l: 'EV batteries' }, { v: E.filter((f) => soh(f) < 80).length, l: 'Replace now', tone: 'r' }, { v: E.filter((f) => soh(f) >= 80 && soh(f) < 85).length, l: 'Watch (80–85%)' }]} />
      <Card title="Batteries">
        {E.length ? (
          <Table cols={['Vehicle', 'Battery ID', 'Health', 'Cycles#', 'Warranty', 'Status', '']}>
            {E.map((f) => {
              const h = soh(f)
              return (
                <tr key={f.id}>
                  <Td className="font-mono text-[13.5px]">{f.id}</Td><Td className="font-mono">{batId(f)}</Td><Td><Bar p={h} warn={h < 80} /></Td><Td num>{cyclesOf(f)}</Td>
                  <Td>{cyclesOf(f) < 800 ? 'In warranty' : 'Out of warranty'}</Td>
                  <Td><Badge tone={h < 80 ? 'r' : h < 85 ? 'y' : 'g'}>{h < 80 ? 'Replace' : h < 85 ? 'Watch' : 'Healthy'}</Badge></Td>
                  <Td>{!readOnly && h < 85 && <Button small onClick={() => toast(batSwap(f))}>Replace battery</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No electric vehicles in this scope</Empty>}
      </Card>
    </>
  )
}
