import { HUBS } from '@/data/network.js'
import { MFS, bagOf, dest } from '@/data/hub.js'
import { Card, Empty, PageHead, Table, Td } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { nextHub } from './services/bags.js'
import { useBags } from './components/parts.jsx'

const nm = (h) => HUBS[h]?.name.replace(' Gateway', '') ?? dest(h)

export default function DynamicRouting() {
  useBags()
  const L = MFS.filter((m) => (m.st === 'Closed' && !m.trip) || m.st === 'In transit')
  return (
    <>
      <PageHead title="Dynamic bag routing" sub="The next best hub for every sealed bag, using lane transit times and avoiding lanes that are already congested." />
      <Card title={plural(L.length, 'bag')}>
        {L.length ? (
          <Table cols={['Bag', 'From', 'Destination', 'Best path', 'Next hub', 'Est. hours#', 'Note']}>
            {L.map((m) => {
              const r = nextHub(m)
              return (
                <tr key={m.id}>
                  <Td className="font-mono">{bagOf(m)}</Td><Td>{m.fc}</Td><Td>{dest(m.to)}</Td><Td>{r.p.map(nm).join(' → ')}</Td><Td><b>{nm(r.nh)}</b></Td><Td num>{r.h}</Td>
                  <Td>{r.cong ? <span className="text-[#b35c00]">Lane busy · alternative via {r.alt ? r.alt.p.slice(1, -1).map(nm).join(', ') || 'direct' : 'direct'}</span> : m.st === 'In transit' ? 'On the way' : 'Best path'}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No sealed bags waiting or in transit</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Paths use the line-haul lanes in Network planning, with 2 hours of handling at each hub.</p>
      </Card>
    </>
  )
}
