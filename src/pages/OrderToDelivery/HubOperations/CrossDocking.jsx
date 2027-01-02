import { USE_API } from '@/config/env.js'
import { LiveCrossDocking } from './components/LiveYard.jsx'
import { STATIONS } from '@/config/scope.js'
import { HUBS } from '@/data/network.js'
import { bagOf, dest, fo, gm } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Kpis, PageHead, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { h01 } from './services/hubOps.js'
import { HT, useHub } from './components/parts.jsx'

export default function CrossDocking(props) {
  return USE_API ? <LiveCrossDocking {...props} /> : <SampleCrossDocking {...props} />
}

function SampleCrossDocking({ readOnly }) {
  const { TR } = useHub()
  const toast = useToast()
  // Bags on line-haul trips that have arrived; a bag is eligible when all its shipments go to one station.
  const rows = TR.filter((t) => t.kind === 'Line-haul' && t.st === 'Arrived').flatMap((t) => (t.mfs || []).map((id) => [t, gm(id)])).filter(([, m]) => m).map(([t, m]) => {
    const stns = new Set(m.ids.map(fo).filter(Boolean).map((o) => o.stn))
    return { m, t, stn: stns.size === 1 ? fo(m.ids[0]).stn : null }
  })
  const elig = rows.filter((r) => r.stn)
  const done = rows.filter((r) => r.m.xd)
  const go = (r) => {
    r.m.xd = { t: Date.now(), dw: Math.max(12, Math.min(95, Math.round(20 + h01(r.m.id) * 50))) }
    bump()
    toast(`${bagOf(r.m)} moved to outbound shuttle unopened`)
  }

  return (
    <>
      <PageHead title="Cross-docking" sub="Bags arriving at a gateway that are already built for a single station move straight to the outbound shuttle without being opened or re-sorted." />
      <Kpis items={[{ v: elig.length, l: 'Eligible bags' }, { v: done.length, l: 'Cross-docked' }, { v: done.length ? `${Math.round(done.reduce((a, r) => a + r.m.xd.dw, 0) / done.length)} min` : '—', l: 'Average dwell' }, { v: rows.length - elig.length, l: 'Need sorting' }]} />
      <Card title="Inbound to outbound">
          <HT cols={['Bag', 'Arrived on', 'At', 'To station', 'Outbound shuttle', 'Status', '']}>
            {rows.slice(-30).reverse().map((r) => (
              <tr key={r.m.id}>
                <Td className="font-mono">{bagOf(r.m)}</Td>
                <Td className="font-mono">{r.t.id}<br /><small className="font-sans text-muted">{fT(r.t.arr)}</small></Td>
                <Td>{HUBS[r.t.to] ? HUBS[r.t.to].name : dest(r.t.to)}</Td>
                <Td>{r.stn ? STATIONS[r.stn].name : <small className="text-muted">Mixed stations</small>}</Td>
                <Td className="font-mono">{r.stn ? `SH-${r.stn.split('-')[1]}-${1 + Math.floor(h01(r.m.id) * 4)}` : '—'}</Td>
                <Td>{r.m.xd ? <Badge tone="g">Cross-docked · {r.m.xd.dw} min</Badge> : r.stn ? <Badge tone="y">Eligible</Badge> : <Badge>Sort at hub</Badge>}</Td>
                <Td>{!readOnly && r.stn && !r.m.xd && <Button small variant="primary" onClick={() => go(r)}>Transfer to shuttle</Button>}</Td>
              </tr>
            ))}
          </HT>
      </Card>
    </>
  )
}
