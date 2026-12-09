import { bump } from '@/data/store.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { Card, PageHead } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { RP_UI, bizPerf, fmtN } from './services/reports.js'
import { Bar, useRange } from './components/shared.jsx'

/* ---------- Business comparison ---------- */
const MT = [[0, 'Deliveries'], [1, 'On time or success %'], [2, 'Cost per job ₹']]

export default function BusinessComparison() {
  const { orders, rl } = useRange()
  const R = bizPerf(orders)
  const m = RP_UI.m
  const groups = [['Courier businesses (header scope applies)', R.filter((r) => r[4])], ['Job-based businesses (own job records)', R.filter((r) => !r[4])]]
  const fmt = (r) => (!r[1] ? (m === 0 ? '0 · none completed' : '—') : m === 0 ? fmtN(r[1]) : m === 1 ? `${r[2]}%` : inr(r[3]))
  return (
    <>
      <PageHead title="Business performance comparison" sub={`Deliveries, on-time percentage and cost per completed job for each Delivez business · ${rl}.`} />
      <Segment value={m} onChange={(k) => { RP_UI.m = k; bump() }} items={MT} />
      {groups.map(([t, L]) => {
        const mx = Math.max(1, ...L.map((r) => r[m + 1]))
        return (
          <Card key={t} title={t}>
            <div className="flex flex-col gap-2.5">
              {L.map((r) => <div key={r[0]} className="flex items-center gap-3"><span className="w-40 shrink-0 font-semibold">{r[0]}</span><Bar v={r[1] ? r[m + 1] : 0} max={mx} /><span className="w-36 shrink-0 text-right text-[14px]">{fmt(r)}</span></div>)}
            </div>
          </Card>
        )
      })}
      <p className="text-[13.5px] text-muted">Courier businesses show on-time delivery against the promised time; Local, Now and Go show delivery success, and Move shows moves completed without damage. Costs per job are not comparable across service types, so each group has its own scale.</p>
    </>
  )
}
