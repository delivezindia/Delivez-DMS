import { HUBS, NETWORK } from '@/data/network.js'
import { MFS, bagOf } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { MISR, caseOpen, misroutedShipments, route } from './services/bags.js'
import { useBags } from './components/parts.jsx'

const short = (h) => HUBS[h]?.name.replace(' Gateway', '') ?? h

export default function MisrouteManagement({ readOnly }) {
  useBags()
  const { user } = useAuth()
  const toast = useToast()
  const go = (r) => {
    const m = MFS.find((x) => x.id === r.bag)
    const p = route(r.cur, r.corr)
    const dep = NETWORK.trips.find((t) => t.from === r.cur && t.st === 'Planned')?.etd ?? Date.now() + 4 * 3600e3
    Object.assign(r, { st: 'Rerouted', rt: Date.now(), via: `${p.p.map(short).join(' → ')} · departs ${fT(dep)}` })
    ;(m.rr ??= []).push({ t: Date.now(), at: short(r.cur), to: short(r.corr), by: user?.roleLabel ?? 'Ops user' })
    caseOpen(m, 'Misroute', `Found at ${short(r.cur)}, rerouted to ${short(r.corr)}`)
    bump()
    toast(`${r.id} rerouted via ${p.p.map(short).join(' → ')}`)
  }
  return (
    <>
      <PageHead title="Misroute management" sub="Bags found at the wrong hub, with the correct hub and a reroute on the next connection." />
      <Kpis items={[{ v: MISR.filter((r) => r.st === 'Open').length, l: 'To reroute', tone: 'r' }, { v: MISR.filter((r) => r.st === 'Rerouted').length, l: 'Rerouted' }, { v: misroutedShipments(), l: 'Misrouted shipments', to: '/hub-operations/hub-discrepancies' }]} />
      <Card title="Misrouted bags">
        {MISR.length ? (
          <Table cols={['Ref', 'Bag', 'Current hub', 'Correct hub', 'Found', 'Reroute via', '']}>
            {MISR.map((r) => {
              const p = route(r.cur, r.corr)
              return (
                <tr key={r.id}>
                  <Td className="font-mono">{r.id}</Td><Td className="font-mono">{bagOf(MFS.find((x) => x.id === r.bag))}</Td><Td>{HUBS[r.cur].name}</Td><Td>{HUBS[r.corr].name}</Td><Td className="whitespace-nowrap">{fT(r.t)}</Td>
                  <Td>{p.p.map(short).join(' → ')} · {p.h} h</Td>
                  <Td>{r.st === 'Rerouted' ? <><Badge tone="g">Rerouted</Badge><br /><small className="text-muted">{r.via}</small></> : !readOnly && <Button small variant="primary" onClick={() => go(r)}>Reroute</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No misrouted bags</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Rerouting books the bag on the next scheduled departure towards the correct hub and adds a custody entry.</p>
      </Card>
    </>
  )
}
