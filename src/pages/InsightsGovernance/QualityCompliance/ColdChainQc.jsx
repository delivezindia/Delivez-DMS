import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { calOf, coldAssets, coldJobs, coldRow, recalibrate } from './services/quality.js'

/* ---------- Cold-chain QC ---------- */
export default function ColdChainQc({ readOnly }) {
  const { cityOK } = useNetwork()
  const toast = useToast()
  const J = coldJobs().map((j) => ({ j, ...coldRow(j) }))
  const A = coldAssets(cityOK).map(calOf)
  return (
    <>
      <PageHead title="Cold-chain QC" sub="Temperature verification for cold-chain jobs, and calibration of reefer trucks and cold rooms." />
      <Kpis items={[{ v: J.length, l: 'Cold-chain jobs' }, { v: J.filter((x) => x.open).length, l: 'Excursions without a decision', tone: 'r' }, { v: A.filter((x) => x.late).length, l: 'Loggers overdue for calibration', tone: 'r' }]} />
      <Card title="Cold-chain jobs">
        {J.length ? (
          <Table cols={['Job', 'Customer', 'Excursions#', 'Decision', 'Result']}>
            {J.map(({ j, X, disp, open }) => <tr key={j.id} className={open ? '[&>td]:bg-[#fdeff0]' : ''}><Td><Link to="/specialized-services/cold-chain-monitor" className="font-mono font-semibold text-info">{j.id}</Link></Td><Td>{j.cust}</Td><Td num>{X.length}</Td><Td>{disp || (X.length ? <span className="text-muted">Pending</span> : '—')}</Td><Td>{open ? <Badge tone="r">Open excursion</Badge> : <Badge tone="g">Compliant</Badge>}</Td></tr>)}
          </Table>
        ) : <Empty>No cold-chain jobs</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Release or quarantine decisions are taken in Specialised services › Cold chain monitor.</p>
      </Card>
      <Card title="Reefer trucks and cold rooms">
        <Table cols={['Asset', 'Set point', 'Logger calibration due', 'Last mapping study', 'Status', '']}>
          {A.map((x) => <tr key={x.a} className={x.late ? '[&>td]:bg-[#fdeff0]' : ''}><Td className="font-mono">{x.a}</Td><Td>{x.sp}</Td><Td className={x.late ? 'font-semibold text-accent' : ''}>{fD(x.cal)}{x.late ? ' · overdue' : ''}</Td><Td>{fD(x.map)}</Td><Td>{x.late ? <Badge tone="r">Recalibrate</Badge> : <Badge tone="g">Valid</Badge>}</Td><Td>{x.late && !readOnly && <Button small onClick={() => toast(recalibrate(x.a))}>Record calibration</Button>}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
