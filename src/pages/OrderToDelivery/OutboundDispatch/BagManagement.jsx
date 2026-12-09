import { bagOf, dest } from '@/data/hub.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { bump } from '@/data/store.js'
import { fT } from '@/utils/format.js'
import { bagAge, sealBag } from '@/pages/OrderToDelivery/CourierBags/services/bags.js'
import { OB_UI, obBags, splitBag } from './services/outbound.js'
import { OriginSelect, Pipeline, useOutbound } from './components/parts.jsx'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'

export default function BagManagement({ readOnly }) {
  const { k, cityOK, orders } = useOutbound()
  const toast = useToast()
  const B = obBags(k)
  const attn = (m) => m.wt > 35 || !!bagAge(m)
  const rows = B.filter((m) => (OB_UI.bf === 'free' ? !m.trip : OB_UI.bf === 'trip' ? !!m.trip : OB_UI.bf === 'attn' ? attn(m) : true))
  return (
    <>
      <PageHead title="Bag management" sub="Every outbound bag at the origin hub: contents, weight, seal and age. Seal open bags and split overweight ones before loading." actions={<OriginSelect cityOK={cityOK} k={k} />} />
      <Pipeline k={k} orders={orders} cur="bag-management" />
      <Kpis items={[{ v: B.length, l: 'Bags at the hub' }, { v: B.filter((m) => ['Open', 'Ready to seal'].includes(m.st)).length, l: 'Not sealed' }, { v: B.filter((m) => m.wt > 35).length, l: 'Over 35 kg', tone: B.some((m) => m.wt > 35) ? 'r' : '' }, { v: B.filter((m) => bagAge(m)).length, l: 'Ageing', tone: B.some(bagAge) ? 'r' : '' }]} />
      <Segment value={OB_UI.bf} onChange={(v) => { OB_UI.bf = v; bump() }} items={[['all', 'All'], ['free', 'Not on a vehicle'], ['trip', 'On a planned trip'], ['attn', 'Needs attention']]} />
      <Card title={`${rows.length} bags`}>
        {rows.length ? (
          <Table cols={['Bag', 'Destination', 'Shipments#', 'Weight#', 'Seal', 'Created', 'Status', 'Trip', '']}>
            {rows.map((m) => {
              const age = bagAge(m)
              return (
                <tr key={m.id} className={attn(m) ? '[&>td]:bg-[#fde8ea]' : ''}>
                  <Td className="font-mono">{bagOf(m)}<br /><small className="text-muted">{m.id}</small></Td><Td>{dest(m.to)}</Td><Td num>{m.ids.length}</Td>
                  <Td num className={m.wt > 35 ? 'font-semibold text-accent' : ''}>{m.wt} kg</Td><Td className="font-mono">{m.seal || '—'}</Td>
                  <Td className="whitespace-nowrap">{fT(m.ct || m.t)}{age && <><br /><small className="text-accent">{age.why}</small></>}</Td>
                  <Td>{['Open', 'Ready to seal'].includes(m.st) ? <Badge tone="y">{m.st}</Badge> : m.st === 'Closed' ? <Badge tone="g">Sealed</Badge> : m.st}</Td>
                  <Td className="font-mono">{m.trip || '—'}</Td>
                  <Td>
                    {!readOnly && (
                      <div className="flex gap-1.5">
                        {['Open', 'Ready to seal'].includes(m.st) && m.ids.length > 0 && <Button small variant="primary" onClick={() => { sealBag(m); toast(`${bagOf(m)} sealed with ${m.seal}`) }}>Seal</Button>}
                        {m.wt > 35 && m.ids.length > 1 && !m.trip && <Button small onClick={() => { const n = splitBag(m); toast(`Split into ${bagOf(m)} (${m.wt} kg) and ${bagOf(n)} (${n.wt} kg)`) }}>Split</Button>}
                      </div>
                    )}
                  </Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No outbound bags here</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Bags over 35 kg must be split for manual handling.</p>
      </Card>
    </>
  )
}
