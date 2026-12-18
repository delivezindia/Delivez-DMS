import { cityName } from '@/data/network.js'
import { Note, PageHead, Td } from '@/components/ui'
import { costRows, inr, toCsv } from './services/reports.js'
import { CsvBtn, useRange } from './components/shared.jsx'
import RTable from './components/RTable.jsx'

const COLS = ['City', 'Shipments#', 'First mile#', 'Line-haul#', 'Handling#', 'Last mile#', 'Cost / shipment#', 'Revenue / shipment#', 'Margin#']

/* ---------- Cost ---------- */
export default function CostReport() {
  const { orders } = useRange()
  const R = costRows(orders)
  const cn = (h) => cityName(h) ?? h
  const csv = () => toCsv(COLS.map((c) => c.replace('#', '')), R.map((r) => [cn(r.h), r.n, inr(r.fm), inr(r.lh), inr(r.hd), inr(r.lm), inr(r.c / r.n), inr(r.rv / r.n), `${r.m}%`]))
  return (
    <>
      <PageHead title="Cost report" sub="Estimated cost to serve by city: first mile, allocated line-haul, hub handling and last mile, against freight revenue." actions={<CsvBtn make={csv} />} />
      <RTable cols={COLS}>
        {R.map((r) => (
          <tr key={r.h}>
            <Td><b>{cn(r.h)}</b></Td><Td num>{r.n}</Td><Td num>{inr(r.fm)}</Td><Td num>{inr(r.lh)}</Td><Td num>{inr(r.hd)}</Td><Td num>{inr(r.lm)}</Td><Td num>{inr(r.c / r.n)}</Td><Td num>{inr(r.rv / r.n)}</Td>
            <Td num className={`font-semibold ${r.rv < r.c ? 'text-accent' : 'text-ok'}`}>{r.m}%</Td>
          </tr>
        ))}
      </RTable>
      <Note>Rates: first mile ₹22, line-haul by km and vehicle shared by weight, ₹9 per hub touch × 3, last mile ₹38 per attempt.</Note>
    </>
  )
}
