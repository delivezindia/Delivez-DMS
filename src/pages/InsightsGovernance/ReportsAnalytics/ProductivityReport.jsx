import { PageHead, Td } from '@/components/ui'
import { prodRows, toCsv } from './services/reports.js'
import { CsvBtn, useRange } from './components/shared.jsx'
import RTable from './components/RTable.jsx'

const COLS = ['Station', 'Crew present#', 'Inbound scans#', 'Deliveries#', 'Deliveries / rider#', 'Inbound to dispatch (h)#']

/* ---------- Productivity ---------- */
export default function ProductivityReport() {
  const { orders, stations } = useRange()
  const R = prodRows(orders, stations)
  const csv = () => toCsv(COLS.map((c) => c.replace('#', '')), R.map((r) => [r.name, r.present, r.inb, r.del, r.perR, r.gap]))
  return (
    <>
      <PageHead title="Productivity report" sub="Output per person and per hour at stations and on the road." actions={<CsvBtn make={csv} />} />
      <RTable cols={COLS}>
        {R.map((r) => <tr key={r.k}><Td><b>{r.name}</b></Td><Td num>{r.present}</Td><Td num>{r.inb}</Td><Td num>{r.del}</Td><Td num>{r.perR}</Td><Td num>{r.gap}</Td></tr>)}
      </RTable>
    </>
  )
}
