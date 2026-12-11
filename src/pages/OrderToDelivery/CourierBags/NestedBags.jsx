import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { HUBS } from '@/data/network.js'
import { MFS, bagOf } from '@/data/hub.js'
import { Button, Card, PageHead, Td, useToast } from '@/components/ui'
import { HT } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { plural } from '@/utils/format.js'
import { MC, bdest, nestBags, nextHub, unnest, waitBags } from './services/bags.js'
import { useBags } from './components/parts.jsx'

const hubN = (k) => HUBS[k]?.name ?? bdest(k)

export default function NestedBags({ readOnly }) {
  const { MF } = useBags()
  const toast = useToast()
  const g = {}
  waitBags(MF).filter((m) => !m.mc).forEach((m) => (g[`${FCS[m.fc].city}>${nextHub(m).nh}`] ??= []).push(m))
  const gm = (id) => MFS.find((x) => x.id === id)
  return (
    <>
      <PageHead title="Nested bagging" sub="Several bags for the same next hub go inside one master container (cage or ULD) with its own seal, so the hub handles one unit instead of many." />
      <Card title="Build a master container">
        <HT cols={['From', 'Next hub', 'Bags', 'Weight#', '']}>
          {Object.entries(g).filter(([, ms]) => ms.length > 1).map(([k, ms]) => {
            const [a, b] = k.split('>')
            return (
              <tr key={k}>
                <Td>{HUBS[a].name}</Td><Td>{hubN(b)}</Td><Td className="font-mono">{ms.map(bagOf).join(', ')}</Td><Td num>{ms.reduce((x, m) => x + m.wt, 0).toFixed(0)} kg</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => { const c = nestBags(ms, b); toast(`${c.id}: ${plural(ms.length, 'bag')} nested and sealed`) }}>Nest {ms.length} bags</Button>}</Td>
              </tr>
            )
          })}
        </HT>
      </Card>
      <Card title={`Master containers · ${MC.length}`}>
        <HT cols={['Container', 'Seal', 'To', 'Bags inside', 'Weight#', 'Status', '']}>
          {MC.slice().reverse().map((c) => {
            const bags = c.bags.map(gm).filter(Boolean)
            return (
              <tr key={c.id}>
                <Td className="font-mono">{c.id}</Td><Td className="font-mono">{c.seal}</Td><Td>{hubN(c.to)}</Td><Td className="font-mono">{bags.map(bagOf).join(', ')}</Td>
                <Td num>{bags.reduce((a, m) => a + m.wt, 0).toFixed(0)} kg</Td><Td>{bags.every((m) => m.trip) ? 'Loaded' : 'Sealed'}</Td>
                <Td>{bags.every((m) => !m.trip) && !readOnly && <Button small onClick={() => unnest(c)}>Unnest</Button>}</Td>
              </tr>
            )
          })}
        </HT>
      </Card>
    </>
  )
}
