import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, fmtN, inr } from '@/utils/format.js'
import { KMPL, fuelLog, fuelNew, fv } from './services/fleet.js'
import { useFleet } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveFuelManagement } from './components/LiveFleetRecords.jsx'

const bench = (id) => KMPL[fv(id)?.t] || 10

/* ---------- Fuel management (artifact fl-fuel) ---------- */
function SampleFuelManagement({ readOnly }) {
  const { V } = useFleet()
  const toast = useToast()
  const ids = new Set(V.map((f) => f.id))
  const T = fuelLog().filter((x) => ids.has(x.veh)).slice().sort((a, b) => b.t - a.t)
  const by = {}
  T.forEach((x) => (by[x.veh] ??= []).push(x))
  const bad = (x) => x.km / x.l < bench(x.veh) * 0.8
  const add = () => { const r = fuelNew(V); if (r) toast(r) }
  return (
    <>
      <PageHead title="Fuel management" sub="Fuel and CNG transactions from fuel cards, consumption per vehicle against benchmark, and anomalies." actions={!readOnly && <Button onClick={add}>Add fuel entry</Button>} />
      <Kpis items={[{ v: inr(T.reduce((a, x) => a + x.amt, 0)), l: 'Fuel spend' }, { v: `${fmtN(T.reduce((a, x) => a + x.l, 0))} L`, l: 'Litres' }, { v: T.filter(bad).length, l: 'Anomalies', tone: 'r' }]} />
      <Card title="Consumption">
        <Table empty cols={['Vehicle', 'Fills#', 'Km#', 'Litres#', 'Km per litre', 'Benchmark', 'Status']}>
          {Object.entries(by).map(([v, L]) => {
            const f = fv(v)
            const km = L.reduce((a, x) => a + x.km, 0)
            const l = L.reduce((a, x) => a + x.l, 0)
            const e = km / l
            const b = bench(v)
            return <tr key={v} className={e < b * 0.8 ? '[&>td]:bg-[#fde8ea]' : ''}><Td className="font-mono text-[13.5px]">{v}<br /><small className="font-sans text-muted">{f?.t}</small></Td><Td num>{L.length}</Td><Td num>{fmtN(km)}</Td><Td num>{l.toFixed(0)}</Td><Td>{e.toFixed(1)}</Td><Td>{b}</Td><Td><Badge tone={e < b * 0.8 ? 'r' : 'g'}>{e < b * 0.8 ? 'Below benchmark · check' : 'Normal'}</Badge></Td></tr>
          })}
        </Table>
      </Card>
      <Card title="Transactions">
        <Table empty cols={['Ref', 'Date', 'Vehicle', 'Pump', 'Card', 'Odometer km since last#', 'Litres#', 'Amount#', 'Km/l']}>
          {T.slice(0, 30).map((x) => <tr key={x.id} className={bad(x) ? '[&>td]:bg-[#fde8ea]' : ''}><Td className="font-mono">{x.id}</Td><Td>{fT(x.t)}</Td><Td className="font-mono text-[13px]">{x.veh}</Td><Td>{x.pump}</Td><Td className="font-mono">{x.card}</Td><Td num>{x.km}</Td><Td num>{x.l}</Td><Td num>{inr(x.amt)}</Td><Td>{(x.km / x.l).toFixed(1)}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}

// api mode: the live screen (components/LiveFleetRecords.jsx); otherwise the reference sample
export default function FuelManagement(props) {
  return USE_API ? <LiveFuelManagement {...props} /> : <SampleFuelManagement {...props} />
}
