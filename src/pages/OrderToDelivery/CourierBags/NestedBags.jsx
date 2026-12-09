import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { HUBS } from '@/data/network.js'
import { MFS, bagOf, dest } from '@/data/hub.js'
import { Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { MC, nestBags, nextHub, unnest } from './services/bags.js'
import { useBags } from './components/parts.jsx'

export default function NestedBags({ readOnly }) {
  useBags()
  const toast = useToast()
  const g = {}
  MFS.filter((m) => m.st === 'Closed' && !m.trip && !m.mc).forEach((m) => (g[`${m.fc}>${nextHub(m).nh}`] ??= []).push(m))
  const groups = Object.entries(g).filter(([, L]) => L.length >= 2)
  return (
    <>
      <PageHead title="Nested bagging" sub="Several bags for the same next hub go inside one master container (cage or ULD) with its own seal, so the hub handles one unit instead of many." />
      <Card title="Build a master container">
        {groups.length ? (
          <Table cols={['From', 'Next hub', 'Bags', 'Weight#', '']}>
            {groups.map(([k, L]) => {
              const [fc, nh] = k.split('>')
              return (
                <tr key={k}>
                  <Td>{FCS[fc].name}</Td><Td>{HUBS[nh]?.name ?? dest(nh)}</Td><Td className="font-mono text-[13px]">{L.map(bagOf).join(', ')}</Td><Td num>{L.reduce((a, m) => a + m.wt, 0).toFixed(1)} kg</Td>
                  <Td>{!readOnly && <Button small variant="primary" onClick={() => { const c = nestBags(L, nh); toast(`${c.id}: ${plural(L.length, 'bag')} nested and sealed`) }}>Nest {L.length} bags</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No two sealed bags are waiting for the same next hub</Empty>}
      </Card>
      <Card title={`Master containers · ${MC.length}`}>
        {MC.length ? (
          <Table cols={['Container', 'Seal', 'To', 'Bags inside', 'Weight#', 'Status', '']}>
            {MC.map((c) => {
              const bags = c.bags.map((id) => MFS.find((m) => m.id === id))
              const loaded = bags.every((m) => m.trip)
              return (
                <tr key={c.id}>
                  <Td className="font-mono">{c.id}</Td><Td className="font-mono">{c.seal}</Td><Td>{HUBS[c.to]?.name ?? dest(c.to)}</Td><Td className="font-mono text-[13px]">{bags.map(bagOf).join(', ')}</Td>
                  <Td num>{bags.reduce((a, m) => a + m.wt, 0).toFixed(1)} kg</Td><Td>{loaded ? 'Loaded' : 'Sealed'}</Td>
                  <Td>{!readOnly && !bags.some((m) => m.trip) && <Button small onClick={() => unnest(c)}>Unnest</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No master containers yet</Empty>}
      </Card>
    </>
  )
}
