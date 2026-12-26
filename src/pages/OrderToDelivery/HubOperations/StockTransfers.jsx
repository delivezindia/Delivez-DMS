import { USE_API } from '@/config/env.js'
import { LiveStockTransfers } from './components/LiveHub.jsx'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { stnBlocked } from '@/config/permissions.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { SKUS } from '@/data/network.js'
import { Badge, Button, Card, Field, Grid, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { HUB_UI, dispatchSTO, newSTO, receiveSTO, stoErr } from './services/hubOps.js'
import { vehNo } from '@/pages/OrderToDelivery/OutboundDispatch/services/outbound.js'
import { KV, useHub } from './components/parts.jsx'

const LH_VT = ['32 ft MXL', '32 ft SXL', '24 ft', '20 ft', '17 ft']
const DRIVERS = ['Baldev Singh', 'Murugan S', 'Rajesh Yadav', 'Sukhwinder Gill', 'Anil Pawar', 'Venkatesh R', 'Shaikh Javed', 'Ramesh Bhat']

// GRN for an in-transit transfer; also opened from Inbound receiving.
export function GrnModal({ s, onClose }) {
  const toast = useToast()
  const [d, setD] = useState({ rq: s.lines.map((l) => l.q), dmg: s.lines.map(() => 0) })
  return (
    <Modal title={`GRN · ${s.id}`} onClose={onClose} footer={<Button variant="primary" onClick={() => { receiveSTO(s, d.rq, d.dmg); onClose(); toast(`${s.id}: ${s.st}`, s.st !== 'Received') }}>Post GRN to WMS</Button>}>
      <p className="mb-3 text-sm">Seal on vehicle should read <b className="font-mono">{s.seal}</b>.</p>
      <Table cols={['SKU', 'Sent#', 'Received', 'Damaged']}>
        {s.lines.map((l, i) => (
          <tr key={`${l.sku}-${i}`}>
            <Td>{l.sku}<br /><small>{l.n}</small></Td><Td num>{l.q}</Td>
            <Td><input type="number" min="0" aria-label={`Received ${l.sku}`} className={`${inputCls} !min-h-9 w-24`} value={d.rq[i]} onChange={(e) => setD({ ...d, rq: d.rq.map((x, j) => (j === i ? e.target.value : x)) })} /></Td>
            <Td><input type="number" min="0" aria-label={`Damaged ${l.sku}`} className={`${inputCls} !min-h-9 w-20`} value={d.dmg[i]} onChange={(e) => setD({ ...d, dmg: d.dmg.map((x, j) => (j === i ? e.target.value : x)) })} /></Td>
          </tr>
        ))}
      </Table>
    </Modal>
  )
}

export default function StockTransfers(props) {
  return USE_API ? <LiveStockTransfers {...props} /> : <SampleStockTransfers {...props} />
}

function SampleStockTransfers({ readOnly }) {
  const { STO } = useHub()
  const { user } = useAuth()
  const toast = useToast()
  const can = (a) => !readOnly && !stnBlocked(user?.role, a) // station-level roles do not run stock transfers
  const F = Object.keys(FCS)
  // SKU lines stay while moving between screens (artifact STOL); the selects start from the defaults.
  HUB_UI.stol ??= [{ sku: 'EL-HP-220', q: 40 }]
  const [form0, setForm0] = useState({ from: F[0], to: F[3], vt: LH_VT[0] })
  const form = { ...form0, lines: HUB_UI.stol }
  const setForm = ({ lines, ...rest }) => { HUB_UI.stol = lines; setForm0(rest) }
  const [dlg, setDlg] = useState(null)
  const [d, setD] = useState({})
  const setLine = (i, k, v) => setForm({ ...form, lines: form.lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)) })
  const create = () => {
    if (form.from === form.to) return toast('Choose two different FCs', true)
    const err = stoErr(form.lines)
    if (err) return toast(err, true)
    const s = newSTO(form.from, form.to, form.lines, form.vt)
    setForm({ ...form, lines: [{ sku: SKUS[0].sku, q: 10 }] })
    toast(`${s.id} created`)
  }

  return (
    <>
      <PageHead title="Warehouse-to-warehouse transfers" sub="Stock transfer orders (STO) between Delivez fulfilment centres: plan the load, generate the delivery challan and e-way bill, dispatch with a sealed vehicle, and post the GRN back to WMS at the receiving FC." />
      <Grid>
        {can('stoNew') && (
          <Card title="New transfer order">
            <div className="grid grid-cols-3 gap-x-3">
              <Field label="From FC"><select className={inputCls} value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })}>{F.map((k) => <option key={k} value={k}>{FCS[k].name}</option>)}</select></Field>
              <Field label="To FC"><select className={inputCls} value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })}>{F.map((k) => <option key={k} value={k}>{FCS[k].name}</option>)}</select></Field>
              <Field label="Vehicle type"><select className={inputCls} value={form.vt} onChange={(e) => setForm({ ...form, vt: e.target.value })}>{LH_VT.map((v) => <option key={v}>{v}</option>)}</select></Field>
            </div>
            {form.lines.map((l, i) => (
              <div key={i} className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] items-end gap-2">
                <Field label="SKU"><select className={inputCls} value={l.sku} onChange={(e) => setLine(i, 'sku', e.target.value)}>{SKUS.map((s) => <option key={s.sku} value={s.sku}>{s.sku} · {s.n}</option>)}</select></Field>
                <Field label="Qty"><input type="number" min="1" max="10000" step="1" className={inputCls} value={l.q} onChange={(e) => setLine(i, 'q', e.target.value)} /></Field>
                <Button small className="mb-2.5" onClick={() => setForm({ ...form, lines: form.lines.length > 1 ? form.lines.filter((_, j) => j !== i) : [{ sku: SKUS[0].sku, q: 10 }] })}>Remove</Button>
              </div>
            ))}
            <div className="flex gap-2"><Button onClick={() => setForm({ ...form, lines: [...form.lines, { sku: SKUS[0].sku, q: 10 }] })}>Add SKU line</Button><Button variant="primary" onClick={create}>Create transfer order</Button></div>
          </Card>
        )}
        <Card title="How a transfer moves">
          <KV rows={[['Draft', 'Created from WMS replenishment or by planner'], ['Dispatch', 'Vehicle, driver and seal captured; challan, AWB and e-way bill (value over ₹50,000) issued'], ['In transit', 'Tracked like line-haul, ETA from lane distance'], ['Receive', 'Seal check, then GRN with received and damaged quantity per SKU; any shortfall raises a variance']]} />
        </Card>
      </Grid>
      <Card title="Transfer orders">
        {/* Artifact builds this tbody itself: no empty-state row. */}
        <Table cols={['STO', 'Lane', 'Lines', 'Value#', 'Vehicle', 'E-way bill', 'Status', '']}>
          {STO.slice().reverse().map((s) => (
            <tr key={s.id}>
              <Td className="font-mono">{s.id}<br /><small>{s.awb ?? ''}</small></Td>
              <Td>{s.from} → {s.to}</Td>
              <Td>{s.lines.map((l, k) => <div key={`${l.sku}-${k}`}>{l.sku} × {l.q}{l.rq != null && (l.rq !== l.q || l.dmg) ? <span className="text-accent"> (got {l.rq}, {l.dmg} dmg)</span> : ''}</div>)}</Td>
              <Td num>{inr(s.val)}<br /><small>{s.wt} kg</small></Td>
              <Td>{s.veh ? <><span className="font-mono">{s.veh}</span><br /><small>{s.vt} · seal {s.seal}</small></> : s.vt}</Td>
              <Td className="font-mono">{s.ewb || '—'}</Td>
              <Td><Badge tone={s.st === 'Received' ? 'g' : s.st === 'Draft' ? 'n' : s.st === 'In transit' ? 'b' : 'r'}>{s.st}</Badge>{s.st === 'In transit' && s.eta && <><br /><small>ETA {fT(s.eta)}</small></>}</Td>
              <Td>
                {can('stoDisp') && s.st === 'Draft' && <Button small variant="primary" onClick={() => { setD({ veh: vehNo(FCS[s.from].city), drv: DRIVERS[Math.floor(Math.random() * DRIVERS.length)], seal: `TS${1000000 + Math.floor(Math.random() * 9000000)}` }); setDlg({ k: 'disp', s }) }}>Dispatch</Button>}
                {can('stoRcv') && s.st === 'In transit' && <Button small variant="yellow" onClick={() => setDlg({ k: 'grn', s })}>Receive (GRN)</Button>}
                {s.st !== 'Draft' && <> <Link to={`/delivery-management/labels-and-documents?doc=sto&id=${s.id}`} className="font-semibold text-info">Challan</Link></>}
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
      {dlg?.k === 'disp' && (
        <Modal title={`Dispatch ${dlg.s.id}`} onClose={() => setDlg(null)} footer={<Button variant="primary" onClick={() => { dispatchSTO(dlg.s, d); setDlg(null); toast(`${dlg.s.id} dispatched`) }}>Dispatch & issue challan</Button>}>
          <p className="mb-3 text-sm">{dlg.s.from} → {dlg.s.to} · {inr(dlg.s.val)} · {dlg.s.wt} kg{dlg.s.val > 50000 ? ' · e-way bill will be generated' : ''}</p>
          <Field label="Vehicle number"><input className={inputCls} value={d.veh} onChange={(e) => setD({ ...d, veh: e.target.value })} /></Field>
          <Field label="Driver"><input className={inputCls} value={d.drv} onChange={(e) => setD({ ...d, drv: e.target.value })} /></Field>
          <Field label="Seal"><input className={inputCls} value={d.seal} onChange={(e) => setD({ ...d, seal: e.target.value })} /></Field>
        </Modal>
      )}
      {dlg?.k === 'grn' && <GrnModal s={dlg.s} onClose={() => setDlg(null)} />}
    </>
  )
}
