import { dest } from '@/data/hub.js'
import { Card, PageHead, Table, Td } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { finO, hubPL } from './services/finance.js'
import { PL, RED, useFin } from './components/parts.jsx'

/* ---------- Hub profitability ---------- */
export default function HubProfitability() {
  const { stations, orders } = useFin()
  return (
    <>
      <PageHead title="Hub profitability" sub="Revenue allocated to each station against its expenses for the last 7 days." />
      <Card title="Stations">
        <Table empty cols={['Station', 'Shipments#', 'Allocated revenue#', 'Crew#', 'Rent#', 'Utilities#', 'Vehicles#', 'Expenses#', 'Margin#', 'Cost per shipment#']}>
          {stations.map((k) => { const p = hubPL(k, finO(orders)); return <tr key={k} className={p.rev < p.exp ? RED : ''}><Td>{dest(k)}</Td><Td num>{p.n}</Td><Td num>{inr(p.rev)}</Td><Td num>{inr(p.crew)}</Td><Td num>{inr(p.rent)}</Td><Td num>{inr(p.util)}</Td><Td num>{inr(p.veh)}</Td><Td num>{inr(p.exp)}</Td><Td num><PL v={p.rev - p.exp} /></Td><Td num>{p.n ? inr(p.exp / p.n) : '—'}</Td></tr> })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Stations earn 45% of each shipment's revenue (last mile and handling). Sample volumes are small, so most stations show a loss. Volume per station drives hub profit.</p>
      </Card>
    </>
  )
}
