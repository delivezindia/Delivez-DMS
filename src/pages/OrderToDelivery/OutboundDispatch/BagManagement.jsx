import { bagOf, dest } from '@/data/hub.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { bump } from '@/data/store.js'
import { fT } from '@/utils/format.js'
import { bagAge } from '@/pages/OrderToDelivery/CourierBags/services/bags.js'
import { Segment, Sub } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { OB_UI, obBags, sealObBag, splitBag } from './services/outbound.js'
import { OD, OriginSelect, Pipeline, useOutbound } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveBagManagement } from './components/LiveOutbound.jsx'

const OPEN = ['Open', 'Ready to seal']

function SampleBagManagement({ readOnly }) {
  const { k, cityOK } = useOutbound()
  const toast = useToast()
  const all = obBags(k)
  const f = OB_UI.bf
  const B = all.filter((m) => !f || (f === 'free' ? !m.trip : f === 'trip' ? !!m.trip : f === 'warn' ? m.wt > 35 || !!bagAge(m) : true))
  return (
    <>
      <PageHead title="Bag management" sub="Every outbound bag at the origin hub: contents, weight, seal and age. Seal open bags and split overweight ones before loading." actions={<OriginSelect cityOK={cityOK} k={k} />} />
      <Pipeline k={k} cur="bag-management" />
      <Kpis items={[{ v: all.length, l: 'Bags at the hub' }, { v: all.filter((m) => OPEN.includes(m.st)).length, l: 'Not sealed' }, { v: all.filter((m) => m.wt > 35).length, l: 'Over 35 kg', tone: 'r' }, { v: all.filter((m) => bagAge(m)).length, l: 'Ageing', tone: 'r' }]} />
      <Segment value={f} onChange={(v) => { OB_UI.bf = v; bump() }} items={[['', 'All'], ['free', 'Not on a vehicle'], ['trip', 'On a planned trip'], ['warn', 'Needs attention']]} />
      <Card title={`${B.length} bags`}>
        <Sub>Bags over 35 kg must be split for manual handling.</Sub>
        {B.length ? (
          <Table cols={['Bag', 'Destination', 'Shipments#', 'Weight#', 'Seal', 'Created', 'Status', 'Trip', '']}>
            {B.map((m) => {
              const a = bagAge(m)
              return (
                <tr key={m.id} className={m.wt > 35 || a ? OD : ''}>
                  <Td className="font-mono">{bagOf(m)}<br /><small>{m.id}</small></Td><Td>{dest(m.to)}</Td><Td num>{m.ids.length}</Td>
                  <Td num className={m.wt > 35 ? 'text-accent' : ''}>{m.wt} kg</Td><Td className="font-mono">{m.seal || '—'}</Td>
                  <Td>{fT(m.ct || m.t)}{a && <><br /><small className="text-accent">{a.why}</small></>}</Td>
                  <Td><Badge tone={OPEN.includes(m.st) ? 'y' : 'g'}>{m.st === 'Closed' ? 'Sealed' : m.st}</Badge></Td>
                  <Td>{m.trip ? <span className="font-mono">{m.trip}</span> : '—'}</Td>
                  <Td>
                    {!readOnly && (
                      <div className="flex gap-1.5">
                        {OPEN.includes(m.st) && <Button small onClick={() => { sealObBag(m); toast(`${bagOf(m)} sealed with ${m.seal}`) }}>Seal</Button>}
                        {m.wt > 35 && m.ids.length > 1 && !m.trip && <Button small onClick={() => { const n = splitBag(m); toast(`Split into ${bagOf(m)} (${m.wt} kg) and ${bagOf(n)} (${n.wt} kg)`) }}>Split</Button>}
                      </div>
                    )}
                  </Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No outbound bags here</Empty>}
      </Card>
    </>
  )
}

export default function BagManagement(props) {
  return USE_API ? <LiveBagManagement {...props} /> : <SampleBagManagement {...props} />
}
