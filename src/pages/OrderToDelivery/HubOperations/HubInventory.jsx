import { USE_API } from '@/config/env.js'
import { LiveHubInventory } from './components/LiveYard.jsx'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Kpis, PageHead, Td, useToast } from '@/components/ui'
import { ago } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { HINVT, hubInv } from './services/hubOps.js'
import { HT, HubSelect, Sub, useHub } from './components/parts.jsx'

export default function HubInventory(props) {
  return USE_API ? <LiveHubInventory {...props} /> : <SampleHubInventory {...props} />
}

function SampleHubInventory({ readOnly }) {
  const { hub: k, cityOK, MF } = useHub()
  const toast = useToast()
  const inv = hubInv(k)
  const avail = (x) => x.tot - x.use - x.dmg
  const low = (x) => avail(x) < x.min * 0.4
  const linked = MF.filter((m) => (m.fc === k || m.to === k) && ['Open', 'Ready to seal', 'Closed', 'Loaded', 'In transit'].includes(m.st)).length

  return (
    <>
      <PageHead title="Hub inventory" sub="Reusable bags, pallets, cages, seals and scanning equipment held at the hub, with minimum stock and replenishment." actions={<HubSelect cityOK={cityOK} value={k} />} />
      <Kpis items={[{ v: HINVT.filter(([c]) => low(inv[c])).length, l: 'Below minimum', tone: 'r' }, { v: HINVT.reduce((a, [c]) => a + inv[c].dmg, 0), l: 'Damaged items' }, { v: linked, l: 'Courier bags linked to this hub', to: '/courier-bags/bag-inventory' }]} />
      <Card title="Assets">
        <Sub>Available = total − in use − damaged. Replenishment requests go to the regional asset pool.</Sub>
        <HT cols={['Asset', 'Total#', 'In use#', 'Available#', 'Damaged#', 'Minimum free#', 'Status', '']}>
          {HINVT.map(([c, n, , unit]) => {
            const x = inv[c]
            return (
              <tr key={c}>
                <Td><b>{n}</b>{x.cnt > 0 && <><br /><small className="text-muted">Counted {ago(x.cnt)} ago</small></>}</Td>
                <Td num>{x.tot} {unit}</Td>
                <Td num>{x.use}</Td>
                <Td num className={low(x) ? 'font-semibold text-accent' : ''}>{avail(x)}</Td>
                <Td num>{x.dmg}</Td>
                <Td num>{Math.round(x.min * 0.4)}</Td>
                <Td>{x.req ? <Badge tone="b">{x.req} requested</Badge> : low(x) ? <Badge tone="r">Low</Badge> : <Badge tone="g">OK</Badge>}</Td>
                <Td>
                  {!readOnly && (
                    <div className="flex gap-1.5">
                      {low(x) && !x.req && <Button small variant="primary" onClick={() => { x.req = x.min; bump(); toast('Replenishment requested from the regional pool') }}>Replenish</Button>}
                      <Button small onClick={() => { x.cnt = Date.now(); if (x.req) { x.tot += x.req; x.req = 0 } bump(); toast('Count recorded') }}>Count</Button>
                    </div>
                  )}
                </Td>
              </tr>
            )
          })}
        </HT>
      </Card>
    </>
  )
}
