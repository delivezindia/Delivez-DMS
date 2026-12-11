import { HUBS } from '@/data/network.js'
import { bagOf } from '@/data/hub.js'
import { Card, PageHead, Td } from '@/components/ui'
import { HT, Sub } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { bdest, nextHub, waitBags } from './services/bags.js'
import { useBags } from './components/parts.jsx'

export default function DynamicRouting() {
  const { MF } = useBags()
  const W = waitBags(MF).concat(MF.filter((m) => m.st === 'In transit'))
  return (
    <>
      <PageHead title="Dynamic bag routing" sub="The next best hub for every sealed bag, using lane transit times and avoiding lanes that are already congested." />
      <Card title={`${W.length} bags`}>
        <Sub>Paths use the line-haul lanes in Network planning, with 2 hours of handling at each hub.</Sub>
        <HT cols={['Bag', 'From', 'Destination', 'Best path', 'Next hub', 'Est. hours#', 'Note']}>
          {W.map((m) => {
            const r = nextHub(m)
            return (
              <tr key={m.id}>
                <Td className="font-mono">{bagOf(m)}</Td><Td>{m.fc}</Td><Td>{bdest(m.to)}</Td>
                <Td>{r.p.map((h) => (HUBS[h] ? HUBS[h].name.replace(' Gateway', '') : h)).join(' → ')}</Td>
                <Td><b>{HUBS[r.nh] ? HUBS[r.nh].name : bdest(r.nh)}</b></Td><Td num>{r.h}</Td>
                <Td>{r.cong && r.alt ? <span className="font-semibold text-[#b26b00]">Lane busy · alternative via {r.alt.p.slice(1, -1).map((h) => HUBS[h].name).join(', ') || 'direct'}</span> : m.st === 'In transit' ? <small>On the way</small> : <small>Best path</small>}</Td>
              </tr>
            )
          })}
        </HT>
      </Card>
    </>
  )
}
