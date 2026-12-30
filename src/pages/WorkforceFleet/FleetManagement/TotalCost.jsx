import { Card, PageHead, Table, Td } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { clsName, clsOf, spec, tco } from './services/fleet.js'
import { ClassTabs, useFleet } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveTotalCost } from './components/LiveFleet.jsx'

/* ---------- Total cost of ownership ---------- */
function SampleTotalCost() {
  const { V } = useFleet()
  const T = V.map((f) => ({ f, c: tco(f) }))
  return (
    <>
      <PageHead title="Total cost of ownership" sub="Yearly cost of every vehicle: depreciation, energy, repairs, tyres and insurance, and the cost per kilometre." />
      <ClassTabs />
      <Card title="By vehicle class">
        <Table cols={['Class', 'Vehicles#', 'Yearly cost#', 'Per vehicle#', 'Per km']} empty>
          {[...new Set(T.map((x) => clsOf(x.f)))].map((k) => { const L = T.filter((x) => clsOf(x.f) === k); if (!L.length) return null; const tot = L.reduce((a, x) => a + x.c.tot, 0); const km = L.reduce((a, x) => a + x.c.kmy, 0); return <tr key={k}><Td><b>{clsName(k)}</b></Td><Td num>{L.length}</Td><Td num>{inr(tot)}</Td><Td num>{inr(tot / L.length)}</Td><Td>₹{(tot / km).toFixed(2)}</Td></tr> })}
        </Table>
      </Card>
      <Card title="By vehicle">
        <Table cols={['Vehicle', 'Depreciation#', 'Fuel / energy#', 'Repairs#', 'Tyres#', 'Insurance#', 'Total a year#', 'Per km', 'Book value#']} empty>
          {T.slice().sort((a, b) => b.c.perKm - a.c.perKm).slice(0, 60).map(({ f, c }) => <tr key={f.id}><Td className="font-mono text-[13px]">{f.id}<br /><small className="font-sans text-muted">{spec(f).make} · {spec(f).yr}</small></Td><Td num>{inr(c.dep)}</Td><Td num>{inr(c.eng)}</Td><Td num>{inr(c.rep)}</Td><Td num>{inr(c.tyr)}</Td><Td num>{inr(c.ins)}</Td><Td num><b>{inr(c.tot)}</b></Td><Td>₹{c.perKm.toFixed(2)}</Td><Td num>{inr(c.book)}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Straight-line depreciation over 5 years for two-wheelers and 8 for others. Repairs rise with age.</p>
      </Card>
    </>
  )
}

// api mode: the live screen (components/LiveFleet.jsx); otherwise the reference sample
export default function TotalCost(props) {
  return USE_API ? <LiveTotalCost {...props} /> : <SampleTotalCost {...props} />
}
