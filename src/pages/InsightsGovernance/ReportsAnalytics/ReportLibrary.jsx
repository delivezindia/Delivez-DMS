import { Link } from 'react-router-dom'
import { bump } from '@/data/store.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { Cap, Card, PageHead, Table, Td } from '@/components/ui'
import { RLIB, RP_UI } from './services/reports.js'
import { useRange } from './components/shared.jsx'

/* ---------- Report library ---------- */
export default function ReportLibrary() {
  const n = useRange()
  const L = RLIB(n)
  const c = L[RP_UI.c] ? RP_UI.c : 'Delivery'
  return (
    <>
      <PageHead title="Report library" sub="Every standard report by category, calculated for your scope and date range." />
      <Segment value={c} onChange={(k) => { RP_UI.c = k; bump() }} items={Object.keys(L).map((k) => [k, k])} />
      {/* Same look as the shared KPI tiles; values here are short phrases, so a smaller size that wraps. */}
      <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5">
        {L[c].map(([l, v]) => (
          <div key={l} className="rounded-lg border border-line bg-panel px-3.5 py-3">
            <b className="block font-display text-[clamp(22px,2.4vw,30px)] font-extrabold leading-tight [overflow-wrap:anywhere]">{v}</b>
            <span className="text-sm text-muted">{l}</span>
          </div>
        ))}
      </div>
      <Card title="All categories">
        <Table cols={['Category', 'Available reports']}>
          {Object.entries(L).map(([k, r]) => <tr key={k}><Td><button className="font-semibold text-info hover:underline" onClick={() => { RP_UI.c = k; bump() }}>{k}</button></Td><Td className="text-[14px]">{r.map((x) => x[0]).join(', ')}</Td></tr>)}
        </Table>
        <Cap>Build your own cut of any of these in the <Link to="/reports-analytics/custom-report-builder" className="font-semibold text-info">Custom report builder</Link>.</Cap>
      </Card>
    </>
  )
}
