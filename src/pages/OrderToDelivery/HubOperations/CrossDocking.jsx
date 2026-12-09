import { STATIONS } from '@/config/scope.js'
import { NETWORK } from '@/data/network.js'
import { MFS, bagOf, fo, gt } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { h01 } from './services/hubOps.js'
import { useHub } from './components/parts.jsx'

export default function CrossDocking({ readOnly }) {
  const { cityOK } = useHub()
  const toast = useToast()
  const rows = MFS.filter((m) => {
    const t = m.trip && gt(m.trip)
    return t && t.kind === 'Line-haul' && t.st === 'Arrived' && cityOK(t.to)
  }).map((m) => {
    const stns = [...new Set(m.ids.map((id) => fo(id)?.stn))]
    return { m, t: gt(m.trip), stn: stns.length === 1 ? stns[0] : null }
  })
  const elig = rows.filter((r) => r.stn)
  const done = rows.filter((r) => r.m.xd)
  const go = (r) => {
    r.m.xd = { t: Date.now(), dw: Math.round(12 + h01(r.m.id + 'dw') * 83) }
    bump()
    toast(`${bagOf(r.m)} moved to outbound shuttle unopened`)
  }

  return (
    <>
      <PageHead title="Cross-docking" sub="Bags arriving at a gateway that are already built for a single station move straight to the outbound shuttle without being opened or re-sorted." />
      <Kpis items={[{ v: elig.length, l: 'Eligible bags' }, { v: done.length, l: 'Cross-docked' }, { v: done.length ? `${Math.round(done.reduce((a, r) => a + r.m.xd.dw, 0) / done.length)} min` : '—', l: 'Average dwell' }, { v: rows.length - elig.length, l: 'Need sorting' }]} />
      <Card title="Inbound to outbound">
        {rows.length ? (
          <Table cols={['Bag', 'Arrived on', 'At', 'To station', 'Outbound shuttle', 'Status', '']}>
            {rows.slice(-30).map((r) => (
              <tr key={r.m.id}>
                <Td className="font-mono">{bagOf(r.m)}</Td>
                <Td className="font-mono">{r.t.id}<br /><small className="font-sans text-muted">{fT(r.t.arr)}</small></Td>
                <Td>{r.t.to}</Td>
                <Td>{r.stn ? STATIONS[r.stn].name : 'Mixed stations'}</Td>
                <Td className="font-mono">{r.stn ? `SH-${r.stn.split('-')[1]}-${1 + (+r.m.id.slice(2) % 4)}` : '—'}</Td>
                <Td>{r.m.xd ? <Badge tone="g">Cross-docked · {r.m.xd.dw} min</Badge> : r.stn ? <Badge tone="y">Eligible</Badge> : <Badge>Sort at hub</Badge>}</Td>
                <Td>{!readOnly && r.stn && !r.m.xd && <Button small variant="primary" onClick={() => go(r)}>Transfer to shuttle</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No line-haul bags have arrived at gateways in this scope</Empty>}
        <p className="mt-2 text-[13px] text-muted">{NETWORK.trips.filter((t) => t.kind === 'Line-haul' && t.st === 'Arrived').length} line-haul trips arrived.</p>
      </Card>
    </>
  )
}
