import { STATIONS } from '@/config/scope.js'
import { MFS, bagOf, fo, gm, gt } from '@/data/hub.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { gwForward } from './services/hubOps.js'
import { useHub } from './components/parts.jsx'

export default function CrossDocking({ readOnly }) {
  const { cityOK } = useHub()
  const { user } = useAuth()
  const toast = useToast()
  // Bags that came in on a line-haul to a gateway in scope, plus those already forwarded from one.
  const rows = MFS.filter((m) => {
    if (m.xd || m.sorted) return cityOK((m.xd ?? m.sorted).city)
    const t = m.trip && gt(m.trip)
    return t && t.kind === 'Line-haul' && t.st === 'Arrived' && cityOK(t.to) && !m.from
  }).map((m) => {
    const stns = [...new Set(m.ids.map((id) => fo(id)?.stn).filter(Boolean))]
    const lh = gt(m.xd?.from ?? m.sorted?.from ?? m.trip)
    return { m, t: lh, stns, stn: stns.length === 1 ? stns[0] : null }
  })
  const done = rows.filter((r) => r.m.xd)
  const sorted = rows.filter((r) => r.m.sorted)
  const open = rows.filter((r) => !r.m.xd && !r.m.sorted)
  const why = (m) => (!m.bscan ? 'Scan the bag in first (Inbound receiving)' : m.bseal === false ? 'Bag seal mismatch: investigate first' : '')
  const elig = open.filter((r) => r.stn && !why(r.m))
  const go = (r) => {
    const w = why(r.m)
    if (w) return toast(w, true)
    const ts = gwForward(r.m, user?.roleLabel ?? 'Hub supervisor')
    toast(r.stn ? `${bagOf(r.m)} moved unopened to shuttle ${ts[0].id}` : `${bagOf(r.m)} opened and re-bagged into ${plural(ts.length, 'station bag')} · shuttles ${ts.map((t) => t.id).join(', ')}`)
  }
  const shuttle = (m) => {
    if (m.xd) return gt(m.trip)
    return null
  }

  return (
    <>
      <PageHead title="Cross-docking" sub="Bags arriving at a gateway that are already built for a single station move straight to the outbound shuttle without being opened; mixed bags are opened and re-bagged per station." />
      <Kpis items={[
        { v: elig.length, l: 'Ready to cross-dock' },
        { v: open.filter((r) => !r.stn).length, l: 'Need sorting' },
        { v: open.filter((r) => why(r.m)).length, l: 'Waiting for bag scan', tone: open.some((r) => r.m.bseal === false) ? 'r' : '' },
        { v: done.length, l: 'Cross-docked' },
        { v: done.length ? `${Math.round(done.reduce((a, r) => a + r.m.xd.dw, 0) / done.length)} min` : '—', l: 'Average dwell' },
      ]} />
      <Card title="Inbound to outbound" scroll>
        {rows.length ? (
          <Table cols={['Bag', 'Arrived on', 'At', 'To station', 'Outbound shuttle', 'Status', '']}>
            {rows.slice(-40).map((r) => {
              const w = why(r.m)
              const sh = shuttle(r.m)
              return (
                <tr key={r.m.id}>
                  <Td className="font-mono">{bagOf(r.m)}</Td>
                  <Td className="font-mono">{r.t?.id ?? '—'}<br /><small className="font-sans text-muted">{r.t?.arr ? fT(r.t.arr) : ''}</small></Td>
                  <Td>{r.t?.to ?? r.m.xd?.city ?? r.m.sorted?.city}</Td>
                  <Td>{r.stn ? STATIONS[r.stn].name : `${plural(r.stns.length, 'station')}`}</Td>
                  <Td className="font-mono">{sh ? `${sh.id} · ${sh.st}` : r.m.split ? r.m.split.map((id) => gm(id)?.trip).filter(Boolean).join(', ') : '—'}</Td>
                  <Td>
                    {r.m.xd ? <Badge tone="g">Cross-docked · {r.m.xd.dw} min</Badge>
                      : r.m.sorted ? <Badge tone="g">Sorted into {plural(r.m.split?.length ?? 0, 'bag')}</Badge>
                        : w ? <Badge tone={r.m.bseal === false ? 'r' : 'y'}>{w}</Badge>
                          : r.stn ? <Badge tone="y">Eligible</Badge> : <Badge>Sort at hub</Badge>}
                  </Td>
                  <Td>{!readOnly && !r.m.xd && !r.m.sorted && !w && <Button small variant={r.stn ? 'primary' : 'default'} onClick={() => go(r)}>{r.stn ? 'Transfer to shuttle' : 'Sort and re-bag'}</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No line-haul bags have arrived at gateways in this scope</Empty>}
        <p className="mt-2 text-[13px] text-muted">Forwarded bags travel on a planned shuttle; load and dispatch it from the gateway in Inbound and outbound scanning. {plural(sorted.length, 'mixed bag')} sorted at the gateway.</p>
      </Card>
    </>
  )
}
