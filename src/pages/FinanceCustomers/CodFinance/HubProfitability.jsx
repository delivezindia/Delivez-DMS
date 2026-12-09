import { STATIONS } from '@/config/scope.js'
import { Card, PageHead, Table, Td } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { hubPL } from './services/finance.js'
import { Money, useFin } from './components/parts.jsx'

/* ---------- Hub profitability ---------- */
export default function HubProfitability() {
  const { stations, orders } = useFin()
  return (
    <>
      <PageHead title="Hub profitability" sub="Revenue allocated to each station against its expenses for the last 7 days." />
      <Card title="Stations">
        <Table cols={['Station', 'Shipments#', 'Allocated revenue#', 'Crew#', 'Rent#', 'Utilities#', 'Vehicles#', 'Expenses#', 'Margin#', 'Cost per shipment#']}>
          {stations.map((k) => { const p = hubPL(k, orders); return <tr key={k}><Td>{STATIONS[k].name}</Td><Td num>{p.n}</Td><Td num>{inr(p.rev)}</Td><Td num>{inr(p.crew)}</Td><Td num>{inr(p.rent)}</Td><Td num>{inr(p.util)}</Td><Td num>{inr(p.veh)}</Td><Td num>{inr(p.exp)}</Td><Td num><Money v={p.rev - p.exp} sign /></Td><Td num>{p.n ? inr(p.exp / p.n) : '—'}</Td></tr> })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Stations earn 45% of the revenue of shipments they deliver. Shared costs can be spread in Internal cost allocation.</p>
      </Card>
    </>
  )
}
