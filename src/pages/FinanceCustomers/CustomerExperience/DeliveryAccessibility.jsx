import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Chip, Empty, PageHead, StatusBadge, Table, Td, inputCls, useToast } from '@/components/ui'
import { ACCN, accAdd, accClear, accOf } from './services/cx.js'
import { say } from './components/shared.jsx'

/* ---------- Delivery accessibility ---------- */
export default function DeliveryAccessibility({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const [f, setF] = useState({ awb: '', need: ACCN[0][0] })
  const L = orders.filter((o) => !['DEL', 'RTO', 'CXL'].includes(o.st) && accOf(o).length)
  const nm = (k) => ACCN.find((a) => a[0] === k)?.[1] ?? k
  return (
    <>
      <PageHead title="Delivery accessibility" sub="Customers who need extra care at delivery. The rider sees the need and how to handle it on the run sheet." />
      <Card title="Needs and how riders handle them">
        <Table cols={['Need', 'Rider guidance']}>{ACCN.map(([k, n, g]) => <tr key={k}><Td><b>{n}</b></Td><Td className="text-[14px]">{g}</Td></tr>)}</Table>
      </Card>
      <Card title={`${L.length} open shipments with a need`}>
        {L.length ? (
          <Table cols={['Shipment', 'Customer', 'Status', 'Needs', '']}>
            {L.map((o) => <tr key={o.id}><Td><AwbLink o={o} /></Td><Td>{o.cust}</Td><Td><StatusBadge st={o.st} /></Td><Td>{accOf(o).map((k) => <Chip key={k}>{nm(k)}</Chip>)}</Td><Td>{!readOnly && <Button small onClick={() => { accClear(o); toast('Removed') }}>Remove</Button>}</Td></tr>)}
          </Table>
        ) : <Empty>No open shipments with a need</Empty>}
      </Card>
      {!readOnly && (
        <Card title="Add a need">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[13px] text-muted">AWB<input className={`${inputCls} font-mono`} value={f.awb} onChange={(e) => setF({ ...f, awb: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Need<select className={inputCls} value={f.need} onChange={(e) => setF({ ...f, need: e.target.value })}>{ACCN.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
            <Button variant="primary" onClick={() => { const r = accAdd(f.awb, f.need); say(toast, r); if (r.msg) setF({ ...f, awb: '' }) }}>Add</Button>
          </div>
        </Card>
      )}
    </>
  )
}
