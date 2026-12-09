import { VCAP } from '@/data/network.js'
import { tripWt } from '@/data/hub.js'
import { Card, Empty, PageHead, Table, Td } from '@/components/ui'
import { clsOf, fUse } from './services/fleet.js'
import { Bar, useFleet } from './components/parts.jsx'

/* ---------- Capacity ---------- */
export default function Capacity() {
  const { V, trips } = useFleet(false)
  const types = [...new Set(V.map((f) => f.t))]
  const LH = trips.filter((t) => t.kind === 'Line-haul' && t.st !== 'Arrived')
  return (
    <>
      <PageHead title="Fleet capacity" sub="Vehicles by type, how many are working, and how full line-haul trucks run." />
      <Card title="By vehicle type">
        <Table cols={['Type', 'Vehicles#', 'In use#', 'Total capacity#', 'Utilisation']}>
          {types.map((t) => { const L = V.filter((f) => f.t === t); const u = L.filter((f) => fUse(f)).length; const two = clsOf(L[0]) === '2W'; return <tr key={t}><Td>{t}</Td><Td num>{L.length}</Td><Td num>{u}</Td><Td num>{L.reduce((a, f) => a + f.cap, 0).toLocaleString('en-IN')} {two ? 'drops' : 'kg'}</Td><Td><Bar p={(u / L.length) * 100} /></Td></tr> })}
        </Table>
      </Card>
      <Card title="Line-haul load factor">
        {LH.length ? (
          <Table cols={['Trip', 'Vehicle', 'Load#', 'Capacity#', 'Fill']}>
            {LH.map((t) => { const w = tripWt(t) || t.wt || 0; const cap = VCAP[t.vt] || 5000; return <tr key={t.id}><Td className="font-mono">{t.id}</Td><Td>{t.veh} · {t.vt}</Td><Td num>{Math.round(w).toLocaleString('en-IN')} kg</Td><Td num>{cap.toLocaleString('en-IN')} kg</Td><Td><Bar p={(w / cap) * 100} warn={w / cap < 0.4} /></Td></tr> })}
          </Table>
        ) : <Empty>No line-haul trucks loading or on the road</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Low fill means loads could be consolidated onto fewer trucks.</p>
      </Card>
    </>
  )
}
