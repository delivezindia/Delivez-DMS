import { Link } from 'react-router-dom'
import { bump } from '@/data/store.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { RLIB, RP_UI } from './services/reports.js'
import { useRange } from './components/shared.jsx'

/* ---------- Report library ---------- */
export default function ReportLibrary() {
  const n = useRange()
  const L = RLIB(n)
  const c = L[RP_UI.c] ? RP_UI.c : 'Delivery'
  return (
    <>
      <PageHead title="Report library" sub={`Every standard report by category, calculated for your scope · ${n.rl}.`} />
      <Segment value={c} onChange={(k) => { RP_UI.c = k; bump() }} items={Object.keys(L).map((k) => [k, k])} />
      <Kpis items={L[c].map(([l, v]) => ({ v, l }))} />
      <Card title="All categories">
        <Table cols={['Category', 'Available reports']}>
          {Object.entries(L).map(([k, r]) => <tr key={k}><Td><button className="font-semibold text-info hover:underline" onClick={() => { RP_UI.c = k; bump() }}>{k}</button></Td><Td className="text-[14px]">{r.map((x) => x[0]).join(', ')}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Build your own cut of any of these in the <Link to="/reports-analytics/custom-report-builder" className="font-semibold text-info">Custom report builder</Link>.</p>
      </Card>
    </>
  )
}
