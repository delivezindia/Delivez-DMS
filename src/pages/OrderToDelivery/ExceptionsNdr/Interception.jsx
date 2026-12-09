import { useState } from 'react'
import { fo } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { ServiceChips } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { StatusBadge } from '@/components/ui/Badge.jsx'
import { Button, Card, Empty, Field, Grid, LinkBtn, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { EX_UI, ICL, ICP_ACT, intercept, release } from './services/exceptions.js'

export default function Interception({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const [q, setQ] = useState(EX_UI.icq)
  const [addr, setAddr] = useState(null)
  const C = orders.filter((o) => ['LH', 'INB', 'DS', 'OFD', 'HOLD', 'NDR'].includes(o.st)).slice(-10)
  const H = orders.filter((o) => o.hold)
  const ids = new Set(orders.map((o) => o.id))
  const LG = ICL.filter((x) => ids.has(x.id)).slice(-15).reverse()
  const o = EX_UI.icq ? fo(EX_UI.icq.trim().toUpperCase()) ?? fo(EX_UI.icq.trim()) : null
  const pick = (v) => { EX_UI.icq = v; setQ(v); bump() }
  const act = (k, a = '') => {
    const [r, ok] = intercept(o, k, a)
    toast(`${o.awb}: ${r}`, !ok)
    return ok
  }

  return (
    <>
      <PageHead title="Shipment interception" sub="Stop, redirect or return a shipment that is already moving. What is possible depends on where it is." />
      <Card title="Find a shipment">
        <Field label="AWB or order ID">
          <input className={`${inputCls} max-w-md font-mono`} placeholder="e.g. DZ5020001652" value={q} onChange={(e) => setQ(e.target.value)} onBlur={() => pick(q)} onKeyDown={(e) => e.key === 'Enter' && pick(q)} />
        </Field>
        <p className="text-[13.5px] text-muted">In transit now: {C.map((x, i) => <span key={x.id}>{i > 0 && ', '}<LinkBtn className="font-mono text-[13px]" onClick={() => pick(x.awb)}>{x.awb}</LinkBtn></span>)}</p>
        {EX_UI.icq && (o ? (
          <div className="mt-3 rounded-xl border border-line p-3">
            <div className="flex flex-wrap items-center gap-2"><AwbLink o={o} /><StatusBadge st={o.st} /><ServiceChips o={o} /></div>
            <p className="my-2 text-[14px]">{o.cust} · {o.addr}</p>
            {!readOnly && (
              <div className="flex flex-wrap gap-2">
                <Button small onClick={() => act('stop')}>Stop and hold</Button>
                <Button small onClick={() => act('counter')}>Redirect to counter pickup</Button>
                <Button small onClick={() => setAddr(o.addr)}>Redirect to new address</Button>
                <Button small variant="red" onClick={() => act('rto')}>Return to origin</Button>
              </div>
            )}
          </div>
        ) : <p className="mt-2 font-semibold text-accent">No shipment found</p>)}
      </Card>
      <Grid>
        <Card title={`On hold · ${H.length}`}>
          {H.length ? (
            <Table cols={['Shipment', 'Status', 'Held since', '']}>
              {H.map((x) => (
                <tr key={x.id}>
                  <Td><AwbLink o={x} /></Td><Td><StatusBadge st={x.st} /></Td><Td className="whitespace-nowrap">{typeof x.hold === 'number' && x.hold > 1 ? fT(x.hold) : '—'}</Td>
                  <Td>{!readOnly && <Button small onClick={() => { release(x); toast('Released') }}>Release</Button>}</Td>
                </tr>
              ))}
            </Table>
          ) : <Empty>Nothing on hold</Empty>}
          <p className="mt-2 text-[13.5px] text-muted">Held shipments are skipped by auto-dispatch until released.</p>
        </Card>
        <Card title="Interception log">
          {LG.length ? (
            <Table cols={['Time', 'Shipment', 'Action', 'Result']}>
              {LG.map((x, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(x.t)}</Td><Td>{fo(x.id) && <AwbLink o={fo(x.id)} />}</Td><Td>{ICP_ACT[x.act]}</Td><Td className="text-[13.5px]">{x.r}</Td></tr>)}
            </Table>
          ) : <Empty>No interceptions yet</Empty>}
        </Card>
      </Grid>
      {addr != null && (
        <Modal title={`New address · ${o.awb}`} onClose={() => setAddr(null)} footer={<><Button onClick={() => setAddr(null)}>Cancel</Button><Button variant="primary" onClick={() => act('addr', addr) && setAddr(null)}>Update address</Button></>}>
          <Field label="Address (same PIN code)"><input className={inputCls} value={addr} onChange={(e) => setAddr(e.target.value)} /></Field>
          <p className="text-[13px] text-muted">The shipment stays with station {o.stn}; for another PIN code, return it to origin and rebook.</p>
        </Modal>
      )}
    </>
  )
}
