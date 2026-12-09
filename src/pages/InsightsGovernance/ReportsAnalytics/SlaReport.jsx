import { cityName } from '@/data/network.js'
import { Badge, Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { slaReport, toCsv } from './services/reports.js'
import { CsvBtn, useRange } from './components/shared.jsx'

const SlaB = ({ v }) => (v == null ? <Badge>—</Badge> : <Badge tone={v >= 95 ? 'g' : v >= 85 ? 'y' : 'r'}>{v}%</Badge>)

/* ---------- SLA ---------- */
export default function SlaReport() {
  const { orders, rl } = useRange()
  const { cs, matrix, svc, all, cityTot } = slaReport(orders)
  const csv = () => toCsv(['Business', ...cs.map((h) => cityName(h) ?? h), 'Total'], [...matrix.map((r) => [r.n, ...r.cells.map((x) => (x.n ? `${x.sla ?? '—'}% (${x.br} breached)` : '—')), `${r.tot.sla ?? '—'}%`]), [], ['Service', 'Shipments', 'Delivered', 'On time', 'Breached', 'At risk'], ...svc.map(([op, x]) => [op, x.n, x.del, `${x.sla ?? '—'}%`, x.br, x.risk])])
  return (
    <>
      <PageHead title="SLA report" sub={`On-time delivery by business and city, and by service · ${rl}. Breached counts shipments delivered late plus open shipments past their promised time.`} actions={<CsvBtn make={csv} />} />
      <Kpis items={[{ v: all.sla == null ? '—' : `${all.sla}%`, l: 'On time' }, { v: all.br, l: 'Breached', tone: 'r' }, { v: all.risk, l: 'At risk in the next 6 h' }]} />
      <Card title="Business × city">
        <Table cols={['Business', ...cs.map((h) => cityName(h) ?? h), 'Total']}>
          {matrix.map((r) => <tr key={r.n}><Td><b>{r.n}</b></Td>{r.cells.map((x, i) => <Td key={cs[i]}>{x.n ? <><SlaB v={x.sla} /><br /><small className="text-muted">{x.br} breached</small></> : '—'}</Td>)}<Td><SlaB v={r.tot.sla} /></Td></tr>)}
          <tr><Td><b>All businesses</b></Td>{cityTot.map((x, i) => <Td key={cs[i]}><SlaB v={x.sla} /></Td>)}<Td><SlaB v={all.sla} /></Td></tr>
        </Table>
      </Card>
      <Card title="By service">
        <Table cols={['Service', 'Shipments#', 'Delivered#', 'On time', 'Breached#', 'At risk#']}>
          {svc.map(([op, x]) => <tr key={op}><Td>{op}</Td><Td num>{x.n}</Td><Td num>{x.del}</Td><Td><SlaB v={x.sla} /></Td><Td num>{x.br}</Td><Td num>{x.risk}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
