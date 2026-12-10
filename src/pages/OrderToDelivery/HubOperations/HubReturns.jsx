import { useState } from 'react'
import { NETWORK } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { Button, Card, Kpis, PageHead, Td, useToast } from '@/components/ui'
import { log } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { RV } from '@/pages/OrderToDelivery/ReturnsRto/services/returns.js'
import { HO_RCV, RBINS, binSug } from './services/hubOps.js'
import { HT, Sub, useHub } from './components/parts.jsx'

export default function HubReturns({ readOnly }) {
  const { orders, returns } = useHub()
  const toast = useToast()
  const [bin, setBin] = useState({})
  const rto = orders.filter((o) => o.st === 'RTO')
  const ids = new Set(returns.map((r) => r.id))
  const rev = RV().filter((r) => ids.has(r.id))
  const item = (x) => (x.st === 'RTO' ? { ref: x.awb || x.id, text: `RTO · ${x.ndr?.r ?? 'Returned'}`, st: 'RTO' } : { ref: x.rawb || x.id, text: `${x.type} · ${x.reason}`, st: x.st })
  const arriving = [...rto.filter((o) => !HO_RCV[o.id]), ...rev.filter((r) => ['Picked up', 'In transit to FC'].includes(r.st))]
  const toSeg = [...rto.filter((o) => HO_RCV[o.id] && !o.seg), ...rev.filter((r) => ['Received at FC', 'Return closed'].includes(r.st) && !r.seg)]
  const segd = [...rto.filter((o) => o.seg), ...rev.filter((r) => r.seg)]

  const receive = (x) => {
    if (x.st === 'RTO') HO_RCV[x.id] = Date.now()
    else { x.st = 'Received at FC'; x.ev?.push({ t: Date.now(), note: 'Received at hub returns desk' }) }
    bump()
    toast('Received · ready to segregate')
  }
  const segregate = (x) => {
    x.seg = bin[x.id] ?? binSug(x)
    if (x.st === 'Received at FC') { x.st = 'Return closed'; x.ev?.push({ t: Date.now(), note: `Segregated to ${x.seg} · return closed` }) }
    const o = x.st === 'RTO' ? x : NETWORK.orders.find((y) => y.id === x.ord)
    if (o) log(o, 'Returns desk', `Segregated to ${x.seg}${x.st === 'Return closed' ? ' · return closed' : ''}`)
    bump()
    toast(`Moved to ${x.seg}`)
  }

  return (
    <>
      <PageHead title="Returns receiving" sub="Reverse shipments are received at the hub, then sorted into bins so each item goes to the right place." />
      <Kpis items={[{ v: arriving.length, l: 'Arriving' }, { v: toSeg.length, l: 'To segregate' }, ...RBINS.map((b) => ({ v: segd.filter((x) => x.seg === b).length, l: b }))]} />
      <Card title="Receive">
          <HT cols={['Reference', 'Item', 'Status', '']}>
            {arriving.map((x) => { const i = item(x); return <tr key={x.id}><Td className="font-mono">{i.ref}</Td><Td>{i.text}</Td><Td>{i.st}</Td><Td>{!readOnly && <Button small variant="primary" onClick={() => receive(x)}>Receive</Button>}</Td></tr> })}
          </HT>
      </Card>
      <Card title="Segregate">
        <Sub>The suggested bin comes from the return reason. Change it if the item says otherwise.</Sub>
          <HT cols={['Reference', 'Item', 'Bin', '']}>
            {toSeg.map((x) => {
              const i = item(x)
              return (
                <tr key={x.id}>
                  <Td className="font-mono">{i.ref}</Td><Td>{i.text}</Td>
                  <Td><select aria-label={`Bin for ${x.id}`} className="min-h-9 rounded-md border border-line px-1.5" value={bin[x.id] ?? binSug(x)} onChange={(e) => setBin({ ...bin, [x.id]: e.target.value })}>{RBINS.map((b) => <option key={b}>{b}</option>)}</select></Td>
                  <Td>{!readOnly && <Button small variant="yellow" onClick={() => segregate(x)}>Segregate</Button>}</Td>
                </tr>
              )
            })}
          </HT>
      </Card>
    </>
  )
}
