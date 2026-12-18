import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { batId, batSwap, cyclesOf, isEV, soh } from './services/fleet.js'
import { Bar, useFleet } from './components/parts.jsx'

/* ---------- Battery management (artifact fl-bat) ---------- */
export default function BatteryManagement({ readOnly }) {
  const { V } = useFleet()
  const toast = useToast()
  const E = V.filter(isEV)
  return (
    <>
      <PageHead title="Battery management" sub="Health, charge cycles and warranty for every EV battery, with replacement when health falls below 80%." />
      <Kpis items={[{ v: E.length, l: 'EV batteries' }, { v: E.filter((f) => soh(f) < 80).length, l: 'Replace now', tone: 'r' }, { v: E.filter((f) => soh(f) >= 80 && soh(f) < 85).length, l: 'Watch (80–85%)' }]} />
      <Card title="Batteries">
        <Table empty cols={['Vehicle', 'Battery ID', 'Health', 'Cycles#', 'Warranty', '', '']}>
          {E.map((f) => {
            const h = soh(f)
            const cy = cyclesOf(f)
            return (
              <tr key={f.id} className={h < 80 ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td className="font-mono text-[13.5px]">{f.id}<br /><small className="font-sans text-muted">{f.t}</small></Td><Td className="font-mono">{batId(f)}</Td><Td><Bar p={h} /></Td><Td num>{cy}</Td>
                <Td>{cy < 800 ? 'In warranty' : <span className="font-semibold text-[#b06000]">Out of warranty</span>}</Td>
                <Td><Badge tone={h < 80 ? 'r' : h < 85 ? 'y' : 'g'}>{h < 80 ? 'Replace' : h < 85 ? 'Watch' : 'Healthy'}</Badge></Td>
                <Td>{!readOnly && h < 85 && <Button small onClick={() => toast(batSwap(f))}>Replace battery</Button>}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Health is capacity left against new. Old batteries go to second-life storage or certified recycling.</p>
      </Card>
    </>
  )
}
