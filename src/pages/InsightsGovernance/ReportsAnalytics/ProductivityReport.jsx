import { Card, Empty, PageHead, Table, Td } from '@/components/ui'
import { prodRows, toCsv } from './services/reports.js'
import { CsvBtn, useRange } from './components/shared.jsx'

/* ---------- Productivity ---------- */
export default function ProductivityReport() {
  const { orders, stations, days, rl } = useRange()
  const R = prodRows(orders, stations, days)
  const csv = () => toCsv(['Station', 'Crew present today', 'Team', 'Inbound shipments', 'Deliveries', 'Deliveries per rider-day', 'Inbound to dispatch (h)'], R.map((r) => [r.name, r.present, r.team, r.inb, r.del, r.perRd, r.gap ?? '']))
  return (
    <>
      <PageHead title="Productivity report" sub={`Output per person at stations and on the road · ${rl} (${days} day${days > 1 ? 's' : ''}). Crew present is today's attendance.`} actions={<CsvBtn make={csv} />} />
      <Card title="Stations">
        {R.length ? (
          <Table cols={['Station', 'Crew present today', 'Inbound shipments#', 'Deliveries#', 'Deliveries per rider-day#', 'Inbound to dispatch (h)#']}>
            {R.map((r) => <tr key={r.k}><Td><b>{r.name}</b></Td><Td>{r.present} of {r.team}</Td><Td num>{r.inb}</Td><Td num>{r.del}</Td><Td num>{r.perRd}</Td><Td num>{r.gap ?? '—'}</Td></tr>)}
          </Table>
        ) : <Empty>Nothing to show in this scope</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Inbound to dispatch is the time from arriving at the station to the latest out-for-delivery scan.</p>
      </Card>
    </>
  )
}
