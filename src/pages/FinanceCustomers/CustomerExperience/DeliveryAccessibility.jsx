import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { CLOSED } from '@/data/network.js'
import { Button, Card, Chip, LinkBtn, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { ACCN, accAdd, accClear, accOf } from './services/cx.js'
import { say, usePriv } from './components/shared.jsx'

/* ---------- Delivery accessibility ---------- */
export default function DeliveryAccessibility({ readOnly }) {
  const { orders } = useNetwork()
  const { by, pvN } = usePriv()
  const toast = useToast()
  const [f, setF] = useState({ awb: '', need: ACCN[0][0] })
  const L = orders.filter((o) => !CLOSED.includes(o.st) && accOf(o).length)
  const nm = (k) => ACCN.find((a) => a[0] === k)?.[1] ?? k
  return (
    <>
      <PageHead title="Delivery accessibility" sub="Special requirements for customers who need them, shown to the rider and used when choosing who delivers." />
      <Card title="Requirements">
        <Table cols={['Need', 'What the rider does']}>{ACCN.map(([k, n, g]) => <tr key={k}><Td><b>{n}</b></Td><Td>{g}</Td></tr>)}</Table>
      </Card>
      <Card title={`Open shipments with requirements · ${L.length}`}>
        <Table empty cols={['Shipment', 'Customer', 'Needs', 'Rider', '']}>
          {L.map((o) => <tr key={o.id}><Td><AwbLink o={o} /></Td><Td>{pvN(o)}</Td><Td>{accOf(o).map((k) => <Chip key={k}>{nm(k)}</Chip>)}</Td><Td>{o.rider || <small className="text-muted">Not assigned</small>}</Td><Td>{!readOnly && <LinkBtn onClick={() => accClear(o, by)}>Remove</LinkBtn>}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Customers add these once in their profile; every future delivery carries them.</p>
      </Card>
      {!readOnly && (
        <Card title="Add a requirement">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[13px] text-muted">AWB<input className={`${inputCls} font-mono`} placeholder="DZ…" value={f.awb} onChange={(e) => setF({ ...f, awb: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Need<select className={inputCls} value={f.need} onChange={(e) => setF({ ...f, need: e.target.value })}>{ACCN.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
            <Button variant="primary" onClick={() => { const r = accAdd(f.awb, f.need, by); say(toast, r); if (r.msg) setF({ awb: '', need: ACCN[0][0] }) }}>Add</Button>
          </div>
        </Card>
      )}
    </>
  )
}
