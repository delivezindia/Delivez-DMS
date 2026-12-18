import { cityName } from '@/data/network.js'
import { Badge, Card, PageHead, Table, Td } from '@/components/ui'
import { slaReport, toCsv } from './services/reports.js'
import { CsvBtn, useRange } from './components/shared.jsx'

const pct = (v) => (v == null ? '—' : `${v}%`)
const SlaB = ({ v }) => (v == null ? <Badge>—</Badge> : <Badge tone={v >= 95 ? 'g' : v >= 85 ? 'y' : 'r'}>{v}%</Badge>)

/* ---------- SLA ---------- */
export default function SlaReport() {
  const { orders } = useRange()
  const { cs, matrix, svc } = slaReport(orders)
  const cn = (h) => cityName(h) ?? h
  const csv = () => toCsv(['Business', ...cs.map(cn), 'Total'], matrix.map((r) => [r.n, ...r.cells.map((x) => (x.n ? `${pct(x.sla)} ${x.late} late` : '—')), pct(r.tot.sla)]))
  return (
    <>
      <PageHead title="SLA report" sub="On-time delivery by business and city, and by service, for the selected scope and date range." actions={<CsvBtn make={csv} />} />
      <Card title="Business × city">
        <Table cols={['Business', ...cs.map((h) => `${cn(h)}#`), 'Total#']}>
          {matrix.map((r) => <tr key={r.n}><Td><b>{r.n}</b></Td>{r.cells.map((x, i) => <Td key={cs[i]} num>{x.n ? <>{pct(x.sla)}<br /><small className="text-muted">{x.late} late</small></> : '—'}</Td>)}<Td num><b>{pct(r.tot.sla)}</b></Td></tr>)}
        </Table>
      </Card>
      <Card title="By service">
        <Table empty cols={['Service', 'Shipments#', 'Delivered#', 'On time', 'Breached#']}>
          {svc.map(([op, x]) => <tr key={op}><Td>{op}</Td><Td num>{x.n}</Td><Td num>{x.del}</Td><Td><SlaB v={x.sla} /></Td><Td num>{x.late}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
