import { Link } from 'react-router-dom'
import { Badge, Card, PageHead, Table, Td } from '@/components/ui'
import { useNetwork } from '@/hooks/useNetwork.js'
import { fD } from '@/utils/format.js'
import { coldAssets, coldJobs } from './services/quality.js'

const OD = '[&>td]:bg-[#fde8ea]'

/* ---------- Cold-chain QC ---------- */
export default function ColdChainQc() {
  useNetwork()
  const J = coldJobs()
  return (
    <>
      <PageHead title="Cold-chain QC" sub="Temperature and storage verification for cold-chain jobs, reefer trucks and cold rooms." />
      <Card title="Cold-chain jobs">
        <Table cols={['Job', 'Customer', 'Readings#', 'Excursions#', 'Acknowledged', 'Result']} empty>
          {J.map(({ j, n, X, a }) => <tr key={j.id} className={X.length > a ? OD : ''}><Td><Link to="/specialized-services/cold-chain" className="font-mono font-semibold text-info">{j.id}</Link></Td><Td>{j.cust}</Td><Td num>{n}</Td><Td num>{X.length}</Td><Td>{a} of {X.length}</Td><Td>{X.length > a ? <Badge tone="r">Open excursion</Badge> : <Badge tone="g">Compliant</Badge>}</Td></tr>)}
        </Table>
      </Card>
      <Card title="Reefer trucks and cold rooms">
        <Table cols={['Asset', 'Set point', 'Logger calibration', 'Last mapping study', 'Status']} empty>
          {coldAssets().map((x) => <tr key={x.a} className={x.late ? OD : ''}><Td>{x.a}</Td><Td>{x.sp}</Td><Td className={x.late ? 'text-accent' : ''}>{fD(x.cal)}{x.late ? ' · overdue' : ''}</Td><Td>{fD(x.map)}</Td><Td>{x.late ? <Badge tone="r">Recalibrate</Badge> : <Badge tone="g">Valid</Badge>}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
