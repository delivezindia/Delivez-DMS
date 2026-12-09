import { useState } from 'react'
import { NETWORK } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { log } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { HO_RCV, RBINS, binSug } from './services/hubOps.js'
import { useHub } from './components/parts.jsx'

export default function HubReturns({ readOnly }) {
  const { orders, returns } = useHub()
  const toast = useToast()
  const [bin, setBin] = useState({})
  const rto = orders.filter((o) => o.st === 'RTO')
  const rev = returns
  const item = (x) => (x.st === 'RTO' ? { ref: x.awb, text: `RTO · ${x.ndr?.r ?? 'Returned'}`, st: 'Return to origin' } : { ref: x.awb, text: `${x.type} · ${x.reason ?? 'Customer return'}`, st: x.st })
  const arriving = [...rto.filter((o) => !HO_RCV[o.id]), ...rev.filter((r) => ['Picked up', 'In transit to FC'].includes(r.st))]
  const toSeg = [...rto.filter((o) => HO_RCV[o.id] && !o.seg), ...rev.filter((r) => ['Received at FC', 'Return closed'].includes(r.st) && !r.seg)]
  const segd = [...rto.filter((o) => o.seg), ...rev.filter((r) => r.seg)]

  const receive = (x) => {
    if (x.st === 'RTO') HO_RCV[x.id] = Date.now()
    else x.st = 'Received at FC'
    bump()
    toast('Received · ready to segregate')
  }
  const segregate = (x) => {
    x.seg = bin[x.id] ?? binSug(x)
    if (x.st === 'Received at FC') x.st = 'Return closed'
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
        {arriving.length ? (
          <Table cols={['Reference', 'Item', 'Status', '']}>
            {arriving.map((x) => { const i = item(x); return <tr key={x.id}><Td className="font-mono">{i.ref}</Td><Td>{i.text}</Td><Td>{i.st}</Td><Td>{!readOnly && <Button small variant="primary" onClick={() => receive(x)}>Receive</Button>}</Td></tr> })}
          </Table>
        ) : <Empty>Nothing arriving</Empty>}
      </Card>
      <Card title="Segregate">
        {toSeg.length ? (
          <Table cols={['Reference', 'Item', 'Bin', '']}>
            {toSeg.map((x) => {
              const i = item(x)
              return (
                <tr key={x.id}>
                  <Td className="font-mono">{i.ref}</Td><Td>{i.text}</Td>
                  <Td><select className={`${inputCls} !min-h-9 w-auto`} value={bin[x.id] ?? binSug(x)} onChange={(e) => setBin({ ...bin, [x.id]: e.target.value })}>{RBINS.map((b) => <option key={b}>{b}</option>)}</select></Td>
                  <Td>{!readOnly && <Button small onClick={() => segregate(x)}>Segregate</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>Nothing to segregate</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">The suggested bin comes from the return reason. Change it if the item says otherwise.</p>
      </Card>
    </>
  )
}
