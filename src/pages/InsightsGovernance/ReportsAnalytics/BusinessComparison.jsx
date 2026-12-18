import { bump } from '@/data/store.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { Cap, Card, PageHead } from '@/components/ui'
import { RP_UI, bizPerf, fmtN, inr } from './services/reports.js'
import { Bar, useRange } from './components/shared.jsx'

/* ---------- Business comparison ---------- */
const MT = [[0, 'Deliveries'], [1, 'SLA %'], [2, 'Cost ₹']]

export default function BusinessComparison() {
  const { orders } = useRange()
  const R = bizPerf(orders)
  const m = RP_UI.m
  const mx = Math.max(1, ...R.map((r) => r[m + 1]))
  const fmt = (r) => (!r[1] ? (m === 0 ? '0 · none completed in range' : '—') : m === 0 ? fmtN(r[1]) : m === 1 ? `${r[2]}%` : inr(r[3]))
  return (
    <>
      <PageHead title="Business performance comparison" sub="Deliveries, on-time percentage and cost per completed job for each Delivez business, for the selected date range." />
      <Card title="Business performance comparison">
        <Segment value={m} onChange={(k) => { RP_UI.m = k; bump() }} items={MT} />
        <div className="flex flex-col gap-3">
          {R.map((r) => (
            <div key={r[0]}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-[14px]"><span>{r[0]}</span><b>{fmt(r)}</b></div>
              <Bar v={r[1] ? r[m + 1] : 0} max={mx} />
            </div>
          ))}
        </div>
        <Cap>Cost is an average per completed job; different service types are not directly comparable. Move, Go, Now and Local use their own job records.</Cap>
      </Card>
    </>
  )
}
