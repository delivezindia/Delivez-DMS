import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { preTrip, safetyAudit, vehOfScope } from './services/quality.js'
import { Bar, Sub } from './components/shared.jsx'

/* ---------- Vehicle QC ---------- */
export default function VehicleQc() {
  const { cityOK, stations } = useNetwork()
  const F = vehOfScope(cityOK, stations)
  const R = F.map((f) => [f, preTrip(f)])
  return (
    <>
      <PageHead title="Vehicle QC" sub="Safety and readiness inspections from the daily pre-trip check, plus the monthly safety audit." />
      <Kpis items={[{ v: `${R.filter((r) => r[1]).length} / ${R.length}`, l: 'Inspected today' }, { v: R.filter((r) => r[1]?.ok.includes(0)).length, l: 'Defects', tone: 'r' }, { v: F.filter((f) => f.st === 'Maintenance').length, l: 'Grounded', tone: 'r' }]} />
      <Card title="Vehicles">
        <Sub><Link to="/fleet-management/daily-inspection" className="font-semibold text-info">Run inspections in Fleet › Daily inspection</Link></Sub>
        <Table cols={['Vehicle', 'Type', 'Pre-trip today', 'Monthly safety audit', 'Status']} empty>
          {R.map(([f, p]) => <tr key={f.id} className={f.st === 'Maintenance' ? '[&>td]:bg-[#fde8ea]' : ''}><Td className="font-mono">{f.id}</Td><Td>{f.t}</Td><Td>{p ? p.ok.includes(0) ? <span className="text-accent">Defect</span> : <span className="text-ok">Passed</span> : <span className="text-[13.5px] text-muted">Pending</span>}</Td><Td><Bar v={safetyAudit(f)} /></Td><Td>{f.st === 'Maintenance' ? <Badge tone="r">Grounded</Badge> : <Badge tone="g">Fit</Badge>}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
