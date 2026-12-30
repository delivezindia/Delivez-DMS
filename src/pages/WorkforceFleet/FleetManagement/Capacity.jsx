import { VCAP } from '@/data/network.js'
import { tripOrders } from '@/data/hub.js'
import { Card, PageHead, Table, Td } from '@/components/ui'
import { fmtN } from '@/utils/format.js'
import { fUse } from './services/fleet.js'
import { Bar, useFleet } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveCapacity } from './components/LiveFleet.jsx'

/* ---------- Fleet capacity (artifact fl-cap) ---------- */
function SampleCapacity() {
  const { V, TR } = useFleet(false)
  const g = {}
  V.forEach((f) => {
    const x = (g[f.t] ??= { n: 0, cap: 0, inUse: 0 })
    x.n++
    x.cap += f.cap
    if (fUse(f)) x.inUse++
  })
  const LH = TR.filter((t) => t.kind === 'Line-haul')
  return (
    <>
      <PageHead title="Fleet capacity" sub="Vehicles by type, how many are working, and how full line-haul trucks run." />
      <Card title="By vehicle type">
        <Table empty cols={['Type', 'Vehicles#', 'In use#', 'Total capacity#', 'Utilisation']}>
          {Object.entries(g).map(([t, x]) => <tr key={t}><Td><b>{t}</b></Td><Td num>{x.n}</Td><Td num>{x.inUse}</Td><Td num>{fmtN(x.cap)} {x.cap / x.n > 50 ? 'kg' : 'drops'}</Td><Td><Bar p={Math.round((x.inUse / x.n) * 100)} /></Td></tr>)}
        </Table>
      </Card>
      <Card title="Line-haul load factor">
        <Table empty cols={['Trip', 'Vehicle', 'Load#', 'Capacity#', 'Fill']}>
          {LH.map((t) => {
            const w = tripOrders(t).reduce((a, o) => a + o.wt, 0)
            const c = VCAP[t.vt] || 5000
            return <tr key={t.id}><Td className="font-mono">{t.id}</Td><Td>{t.vt}</Td><Td num>{w.toFixed(0)} kg</Td><Td num>{fmtN(c)} kg</Td><Td><Bar p={Math.round((w / c) * 100)} /></Td></tr>
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Low fill means loads could be consolidated onto fewer trucks.</p>
      </Card>
    </>
  )
}

// api mode: the live screen (components/LiveFleet.jsx); otherwise the reference sample
export default function Capacity(props) {
  return USE_API ? <LiveCapacity {...props} /> : <SampleCapacity {...props} />
}
