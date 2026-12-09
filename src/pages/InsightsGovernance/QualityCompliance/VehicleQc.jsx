import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { mntDue } from '@/pages/WorkforceFleet/FleetManagement/services/fleet.js'
import { preTrip, vehOfScope } from './services/quality.js'

/* ---------- Vehicle QC ---------- */
export default function VehicleQc() {
  const { cityOK } = useNetwork()
  const F = vehOfScope(cityOK)
  const R = F.map((f) => [f, preTrip(f)])
  return (
    <>
      <PageHead title="Vehicle QC" sub="Safety and readiness from the daily pre-trip inspection, with service and document status from the fleet record." />
      <Kpis items={[{ v: `${R.filter((r) => r[1]).length} / ${R.length}`, l: 'Inspected today' }, { v: R.filter((r) => r[1]?.ok.includes(0)).length, l: 'Defects found', tone: 'r' }, { v: F.filter((f) => f.st === 'Maintenance').length, l: 'Grounded', tone: 'r' }, { v: F.filter(mntDue).length, l: 'Service or documents due' }]} />
      <Card title="Vehicles">
        <Table cols={['Vehicle', 'Type', 'Pre-trip today', 'Service and documents', 'Status']}>
          {R.map(([f, p]) => <tr key={f.id} className={f.st === 'Maintenance' || p?.ok.includes(0) ? '[&>td]:bg-[#fdeff0]' : ''}><Td className="font-mono">{f.id}</Td><Td>{f.t}</Td><Td>{f.st === 'Maintenance' ? <span className="text-muted">In workshop</span> : p ? p.ok.includes(0) ? <span className="font-semibold text-accent">Defect</span> : <span className="text-ok">Passed · {p.by}</span> : <span className="text-muted">Pending</span>}</Td><Td>{mntDue(f) ? <Badge tone="y">Due</Badge> : <Badge tone="g">In date</Badge>}</Td><Td>{f.st === 'Maintenance' ? <Badge tone="r">Grounded</Badge> : <Badge tone="g">Fit</Badge>}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted"><Link to="/fleet-management/daily-inspection" className="font-semibold text-info">Run inspections in Fleet › Daily inspection</Link>. A failed item grounds the vehicle and sends it to the workshop.</p>
      </Card>
    </>
  )
}
