import { HUBS } from '@/data/network.js'
import { MFS, bagOf } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { Badge, Button, Card, Empty, Kpis, PageHead, Td, useToast } from '@/components/ui'
import { HT, Sub } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { SCHED, nextDep } from '@/pages/OrderToDelivery/TransportManagement/services/transport.js'
import { fT } from '@/utils/format.js'
import { MISR, bdest, caseOpen, misSeed, misroutedShipments, route } from './services/bags.js'
import { useBags } from './components/parts.jsx'

const hubN = (k) => HUBS[k]?.name ?? bdest(k)

export default function MisrouteManagement({ readOnly }) {
  useBags()
  misSeed()
  const { user } = useAuth()
  const toast = useToast()
  const go = (x) => {
    const sc = SCHED.find((s) => s.from === x.cur && s.on)
    const r = route(x.cur, x.corr)
    const nd = sc ? nextDep(sc) : Date.now() + 4 * 36e5
    Object.assign(x, { st: 'Rerouted', rt: Date.now(), via: `${r.p.join(' → ')} · departs ${fT(nd)}` })
    const m = MFS.find((b) => b.id === x.bag)
    if (m) {
      ;(m.rr ??= []).push({ t: Date.now(), at: x.cur, to: x.corr, by: user?.roleLabel ?? 'Ops user' })
      caseOpen(m, 'Misroute', `Found at ${HUBS[x.cur].name}, rerouted to ${hubN(x.corr)}`)
    }
    bump()
    toast(`${x.id} rerouted via ${r.p.join(' → ')}`)
  }
  return (
    <>
      <PageHead title="Misroute management" sub="Bags found at the wrong hub, with the correct hub and a reroute on the next connection." />
      <Kpis items={[
        { v: MISR.filter((x) => x.st === 'Open').length, l: 'To reroute', tone: 'r' },
        { v: MISR.filter((x) => x.st === 'Rerouted').length, l: 'Rerouted' },
        { v: misroutedShipments(), l: 'Misrouted shipments', to: '/hub-operations/hub-discrepancies' },
      ]} />
      <Card title="Misrouted bags">
        <Sub>Rerouting books the bag on the next scheduled departure towards the correct hub and adds a custody entry.</Sub>
        {MISR.length ? (
          <HT cols={['Ref', 'Bag', 'Current hub', 'Correct hub', 'Found', 'Reroute via', '']}>
            {MISR.map((x) => {
              const m = MFS.find((b) => b.id === x.bag)
              const r = route(x.cur, x.corr)
              return (
                <tr key={x.id}>
                  <Td className="font-mono">{x.id}</Td><Td className="font-mono">{m ? bagOf(m) : x.bag}</Td><Td>{HUBS[x.cur].name}</Td><Td><b>{hubN(x.corr)}</b></Td><Td>{fT(x.t)}</Td>
                  <Td><small>{r.p.join(' → ')} · {r.h} h</small></Td>
                  <Td>{x.st === 'Open' ? !readOnly && <Button small variant="primary" onClick={() => go(x)}>Reroute</Button> : <><Badge tone="g">{x.st}</Badge><br /><small>{x.via || ''}</small></>}</Td>
                </tr>
              )
            })}
          </HT>
        ) : <Empty>No misrouted bags</Empty>}
      </Card>
    </>
  )
}
