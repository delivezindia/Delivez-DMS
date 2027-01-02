import { useState } from 'react'
import { fo } from '@/data/hub.js'
import { NETWORK } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { ServiceChips } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { StatusBadge } from '@/components/ui/Badge.jsx'
import { Button, Card, Field, LinkBtn, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { EX_UI, ICL, ICP_ACT, intercept, release } from './services/exceptions.js'
import { USE_API } from '@/config/env.js'
import { LiveInterception } from './components/LiveExceptions.jsx'

export default function Interception(props) {
  return USE_API ? <LiveInterception {...props} /> : <SampleInterception {...props} />
}

function SampleInterception({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const [q, setQ] = useState(EX_UI.icq)
  const C = orders.filter((o) => ['LH', 'INB', 'DS', 'OFD', 'HOLD', 'NDR'].includes(o.st)).slice(-10).reverse()
  const H = orders.filter((o) => o.hold)
  const LG = ICL.slice(-15).reverse()
  const key = EX_UI.icq.trim().toUpperCase()
  // AWB, order ID or a piece label (AWB-n), across the network (artifact fo)
  const o = key ? fo(key) ?? NETWORK.orders.find((x) => x.awb && key.startsWith(`${x.awb}-`)) : null
  const pick = (v) => { EX_UI.icq = v; setQ(v); bump() }
  const act = (k) => {
    const [r, ok] = intercept(o, k)
    toast(`${o.awb}: ${r}`, !ok)
  }

  return (
    <>
      <PageHead title="Shipment interception" sub="Stop, redirect or return a shipment that is already moving. What is possible depends on where it is." />
      <Card title="Find a shipment">
        <Field label="AWB or order ID">
          <input className={`${inputCls} max-w-md font-mono`} placeholder="e.g. DZ5020001652" value={q} onChange={(e) => setQ(e.target.value)} onBlur={() => q !== EX_UI.icq && pick(q)} onKeyDown={(e) => e.key === 'Enter' && pick(q)} />
        </Field>
        <p className="text-[13.5px] text-muted">In transit now: {C.map((x, i) => <span key={x.id}>{i > 0 && ' · '}<LinkBtn className="font-mono text-[13px]" onClick={() => pick(x.awb)}>{x.awb}</LinkBtn></span>)}</p>
        {o ? (
          <>
            <p className="mt-3 text-[14px]">
              <span className="flex flex-wrap items-center gap-2"><AwbLink o={o} /><StatusBadge st={o.st} /><ServiceChips o={o} /></span>
              <small className="text-muted">{o.cust} · {o.addr}</small>
            </p>
            {!readOnly && (
              <div className="mt-2 flex flex-wrap gap-2">
                <Button onClick={() => act('stop')}>Stop and hold</Button>
                <Button onClick={() => act('counter')}>Redirect to counter pickup</Button>
                <Button onClick={() => act('addr')}>Redirect to new address</Button>
                <Button variant="red" onClick={() => act('rto')}>Return to origin</Button>
              </div>
            )}
          </>
        ) : key ? <p className="mt-2 font-semibold text-accent">No shipment found</p> : null}
      </Card>
      <Card title={`On hold · ${H.length}`}>
        <p className="-mt-1.5 mb-2.5 text-[13.5px] text-muted">Held shipments are skipped by auto-dispatch until released.</p>
        <Table empty cols={['Shipment', 'Status', 'Held since', '']}>
          {H.map((x) => (
            <tr key={x.id}>
              <Td><AwbLink o={x} /></Td><Td><StatusBadge st={x.st} /></Td><Td className="whitespace-nowrap">{fT(x.hold)}</Td>
              <Td>{!readOnly && <Button small variant="primary" onClick={() => { release(x); toast('Released') }}>Release</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Interception log">
        <Table empty cols={['Time', 'Shipment', 'Action', 'Result']}>
          {LG.map((x, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(x.t)}</Td><Td className="font-mono">{x.id}</Td><Td>{ICP_ACT[x.act]}</Td><Td>{x.r}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
