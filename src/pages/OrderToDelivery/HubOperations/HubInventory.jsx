import { Link } from 'react-router-dom'
import { MFS, hubKind } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { ago } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { HINVT, hubInv } from './services/hubOps.js'
import { HubSelect, useHub } from './components/parts.jsx'

export default function HubInventory({ readOnly }) {
  const { hub: k, cityOK } = useHub()
  const toast = useToast()
  const inv = hubInv(k)
  const avail = (x) => x.tot - x.use - x.dmg
  const low = (x) => avail(x) < x.min * 0.4
  const linked = MFS.filter((m) => ['Open', 'Closed', 'In transit'].includes(m.st) && (m.fc === k || m.to === k || (hubKind(k) === 'gw' && m.fc.startsWith(k)))).length

  return (
    <>
      <PageHead title="Hub inventory" sub="Reusable bags, pallets, cages, seals and scanning equipment held at the hub, with minimum stock and replenishment." actions={<HubSelect cityOK={cityOK} value={k} />} />
      <Kpis items={[{ v: HINVT.filter(([c]) => low(inv[c])).length, l: 'Below minimum', tone: 'r' }, { v: HINVT.reduce((a, [c]) => a + inv[c].dmg, 0), l: 'Damaged items' }, { v: linked, l: 'Courier bags linked to this hub', to: '/courier-bags/bag-inventory' }]} />
      <Card title="Assets">
        <Table cols={['Asset', 'Total#', 'In use#', 'Available#', 'Damaged#', 'Minimum free#', 'Status', '']}>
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
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Available = total − in use − damaged. Replenishment requests go to the regional asset pool. <Link to="/courier-bags" className="font-semibold text-info">Courier bags</Link></p>
      </Card>
    </>
  )
}
