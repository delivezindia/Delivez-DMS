import { STATIONS } from '@/config/scope.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { CAPA, NCR, qPass, qReport } from './services/quality.js'
import { Bar, P } from './components/shared.jsx'

/* ---------- Quality performance reports ---------- */
export default function QualityReports() {
  const { orders, stations } = useNetwork()
  const R = qReport(orders, stations)
  return (
    <>
      <PageHead title="Quality performance reports" sub="Quality indicators by station for the selected scope and date range." />
      <Kpis items={[{ v: `${qPass(orders)}%`, l: 'Quality pass rate' }, { v: NCR.filter((n) => n.st !== 'Closed').length, l: 'Open NCRs', to: `${P}nonconformance-reports` }, { v: CAPA.filter((c) => c.st !== 'Closed').length, l: 'Open CAPAs', to: `${P}corrective-and-preventive-actions` }]} />
      <Card title="By station">
        <Table cols={['Station', 'Delivered#', 'Damage or loss per 1,000#', 'POD complete', 'Complaints per 1,000#', 'Last audit', 'Open NCRs#']}>
          {R.map((r) => <tr key={r.k}><Td><b>{STATIONS[r.k].name}</b></Td><Td num>{r.n}</Td><Td num>{r.dm ?? '—'}</Td><Td>{r.pod == null ? '—' : <Bar v={r.pod} />}</Td><Td num>{r.cp ?? '—'}</Td><Td>{r.au ? `${r.au.score}% · ${fD(r.au.d)}` : '—'}</Td><Td num>{r.nc}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">POD complete: delivery time recorded, payment mode captured for COD, and a named receiver for shipments of ₹10,000 or more.</p>
      </Card>
    </>
  )
}
