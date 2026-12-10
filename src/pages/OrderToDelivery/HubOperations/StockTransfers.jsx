import { useState } from 'react'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { SKUS, VCAP } from '@/data/network.js'
import { Badge, Button, Card, Field, Grid, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { STO, dispatchSTO, newSTO, receiveSTO, stoPlate } from './services/hubOps.js'
import { KV, useHub } from './components/parts.jsx'

const LH_VT = ['32 ft MXL', '32 ft SXL', '24 ft', '20 ft', '17 ft']
const DRIVERS = ['Baldev Singh', 'Murugan S', 'Rajesh Yadav', 'Anil Pawar']

export default function StockTransfers({ readOnly }) {
  const { transfers, scope } = useHub()
  const list = transfers.slice().reverse()
  const toast = useToast()
  const F = Object.keys(FCS)
  const [form, setForm] = useState({ from: F[0], to: F[3], vt: LH_VT[0], lines: [{ sku: 'EL-HP-220', q: 40 }] })
  const [dlg, setDlg] = useState(null)
  const [d, setD] = useState({})
  const setLine = (i, k, v) => setForm({ ...form, lines: form.lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)) })
  const lineErr = (l) => (!/^\d+$/.test(String(l.q).trim()) || +l.q < 1 ? 'Quantity must be a whole number of 1 or more' : '')
  const create = () => {
    if (form.from === form.to) return toast('Choose two different FCs', true)
    const bad = form.lines.find(lineErr)
    if (bad) return toast(`${bad.sku}: ${lineErr(bad)}`, true)
    const skus = form.lines.map((l) => l.sku)
    const dup = skus.find((x, i) => skus.indexOf(x) !== i)
    if (dup) return toast(`${dup} is on two lines; combine them`, true)
    const wt = form.lines.reduce((a, l) => a + +l.q * SKUS.find((x) => x.sku === l.sku).w, 0)
    if (wt > (VCAP[form.vt] || 5000)) return toast(`${wt.toFixed(0)} kg is over the ${form.vt} capacity of ${(VCAP[form.vt] || 5000).toLocaleString('en-IN')} kg`, true)
    const s = newSTO(form.from, form.to, form.lines, form.vt)
    setForm({ ...form, lines: [{ sku: SKUS[0].sku, q: 10 }] })
    toast(`${s.id} created`)
  }

  return (
    <>
      <PageHead title="Warehouse-to-warehouse transfers" sub="Stock transfer orders (STO) between Delivez fulfilment centres: plan the load, generate the delivery challan and e-way bill, dispatch with a sealed vehicle, and post the GRN back to WMS at the receiving FC." />
      <Grid>
        {!readOnly && (
          <Card title="New transfer order">
            <div className="grid grid-cols-3 gap-x-3">
              <Field label="From FC"><select className={inputCls} value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })}>{F.map((k) => <option key={k} value={k}>{FCS[k].name}</option>)}</select></Field>
              <Field label="To FC"><select className={inputCls} value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })}>{F.map((k) => <option key={k} value={k}>{FCS[k].name}</option>)}</select></Field>
              <Field label="Vehicle type"><select className={inputCls} value={form.vt} onChange={(e) => setForm({ ...form, vt: e.target.value })}>{LH_VT.map((v) => <option key={v}>{v}</option>)}</select></Field>
            </div>
            {form.lines.map((l, i) => (
              <div key={i} className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] items-end gap-2">
                <Field label="SKU"><select className={inputCls} value={l.sku} onChange={(e) => setLine(i, 'sku', e.target.value)}>{SKUS.map((s) => <option key={s.sku} value={s.sku}>{s.sku} · {s.n}</option>)}</select></Field>
                <Field label="Qty"><input type="number" min="1" className={inputCls} value={l.q} onChange={(e) => setLine(i, 'q', e.target.value)} /></Field>
                <Button small className="mb-2.5" onClick={() => setForm({ ...form, lines: form.lines.length > 1 ? form.lines.filter((_, j) => j !== i) : [{ sku: SKUS[0].sku, q: 10 }] })}>Remove</Button>
              </div>
            ))}
            <div className="flex gap-2"><Button onClick={() => setForm({ ...form, lines: [...form.lines, { sku: (SKUS.find((x) => !form.lines.some((l) => l.sku === x.sku)) ?? SKUS[0]).sku, q: 10 }] })}>Add SKU line</Button><Button variant="primary" onClick={create}>Create transfer order</Button></div>
          </Card>
        )}
        <Card title="How a transfer moves">
          <KV rows={[['Draft', 'Created from WMS replenishment or by planner'], ['Dispatch', 'Vehicle, driver and seal captured; challan, AWB and e-way bill (value over ₹50,000) issued'], ['In transit', 'Tracked like line-haul, ETA from lane distance'], ['Receive', 'Seal check, then GRN with received and damaged quantity per SKU; any shortfall raises a variance']]} />
        </Card>
      </Grid>
      <Card title="Transfer orders">
        {!list.length && <p className="text-muted">{scope.biz && scope.biz !== 'ful' ? 'Stock transfers belong to Delivez Fulfilment; change the business filter to see them.' : 'No transfers in this scope.'}</p>}
        <Table cols={['STO', 'Lane', 'Lines', 'Value#', 'Vehicle', 'E-way bill', 'Status', '']}>
          {list.map((s) => (
            <tr key={s.id}>
              <Td className="font-mono">{s.id}<br /><small>{s.awb ?? ''}</small></Td>
              <Td>{s.from} → {s.to}</Td>
              <Td>{s.lines.map((l) => <div key={l.sku} className="text-[13px]">{l.sku} × {l.q}{l.rq != null && (l.rq !== l.q || l.dmg) ? <span className="text-accent"> (got {l.rq}, {l.dmg} damaged)</span> : ''}</div>)}</Td>
              <Td num>{inr(s.val)}<br /><small>{s.wt} kg</small></Td>
              <Td>{s.veh ? <><span className="font-mono">{s.veh}</span><br /><small>{s.vt} · seal {s.seal}</small></> : s.vt}</Td>
              <Td className="font-mono">{s.ewb || '—'}</Td>
              <Td><Badge tone={s.st === 'Received' ? 'g' : s.st === 'Draft' ? 'n' : s.st === 'In transit' ? 'b' : 'r'}>{s.st}</Badge>{s.short > 0 && <><br /><small className="text-accent">{s.short} short or damaged</small></>}{s.over > 0 && <><br /><small className="text-accent">{s.over} over-received</small></>}{s.st === 'In transit' && s.eta && <><br /><small>ETA {fT(s.eta)}</small></>}</Td>
              <Td>
                {!readOnly && s.st === 'Draft' && <Button small variant="primary" onClick={() => { setD({ veh: `${stoPlate(s.from)} 0${(STO.indexOf(s) % 9) + 1} TR ${5500 + STO.length}`, drv: DRIVERS[0], seal: `TS${3300000 + Math.floor(Math.random() * 99999)}` }); setDlg({ k: 'disp', s }) }}>Dispatch</Button>}
                {!readOnly && s.st === 'In transit' && <Button small variant="yellow" onClick={() => { setD({ rq: s.lines.map((l) => l.q), dmg: s.lines.map(() => 0), seal: s.seal ?? '' }); setDlg({ k: 'grn', s }) }}>Receive (GRN)</Button>}
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
      {dlg?.k === 'disp' && (
        <Modal title={`Dispatch ${dlg.s.id}`} onClose={() => setDlg(null)} footer={<Button variant="primary" onClick={() => {
          if (!d.veh?.trim() || !d.drv?.trim() || !d.seal?.trim()) return toast('Vehicle, driver and seal are required', true)
          if (!/^[A-Z]{2}\s?\d{1,2}\s?[A-Z]{1,3}\s?\d{3,4}$/i.test(d.veh.trim())) return toast('Vehicle number looks wrong, e.g. KA 01 TR 5503', true)
          if (dlg.s.wt > (VCAP[dlg.s.vt] || 5000)) return toast(`${dlg.s.wt} kg is over the ${dlg.s.vt} capacity`, true)
          dispatchSTO(dlg.s, d); setDlg(null); toast(`${dlg.s.id} dispatched`)
        }}>Dispatch & issue challan</Button>}>
          <p className="mb-3 text-sm">{dlg.s.from} → {dlg.s.to} · {inr(dlg.s.val)} · {dlg.s.wt} kg{dlg.s.val > 50000 ? ' · e-way bill will be generated' : ''}</p>
          <Field label="Vehicle number"><input className={inputCls} value={d.veh} onChange={(e) => setD({ ...d, veh: e.target.value })} /></Field>
          <Field label="Driver"><input className={inputCls} value={d.drv} onChange={(e) => setD({ ...d, drv: e.target.value })} /></Field>
          <Field label="Seal"><input className={inputCls} value={d.seal} onChange={(e) => setD({ ...d, seal: e.target.value })} /></Field>
        </Modal>
      )}
      {dlg?.k === 'grn' && (
        <Modal title={`GRN · ${dlg.s.id}`} onClose={() => setDlg(null)} footer={<Button variant="primary" onClick={() => {
          const bad = dlg.s.lines.findIndex((l, i) => !/^\d+$/.test(String(d.rq[i]).trim()) || !/^\d+$/.test(String(d.dmg[i]).trim()) || +d.dmg[i] > +d.rq[i])
          if (bad >= 0) return toast(`${dlg.s.lines[bad].sku}: enter whole numbers, damaged no more than received`, true)
          if (!String(d.seal ?? '').trim()) return toast('Read the seal on the vehicle', true)
          receiveSTO(dlg.s, d.rq, d.dmg, d.seal); setDlg(null); toast(`${dlg.s.id}: ${dlg.s.st}`, dlg.s.st !== 'Received')
        }}>Post GRN to WMS</Button>}>
          <Field label={`Seal on the vehicle (expected ${dlg.s.seal})`}><input className={`${inputCls} font-mono`} value={d.seal} onChange={(e) => setD({ ...d, seal: e.target.value })} /></Field>
          <Table cols={['SKU', 'Sent#', 'Received', 'Damaged']}>
            {dlg.s.lines.map((l, i) => (
              <tr key={l.sku}>
                <Td>{l.sku}<br /><small>{l.n}</small></Td><Td num>{l.q}</Td>
                <Td><input type="number" min="0" className={`${inputCls} !min-h-9 w-24`} value={d.rq[i]} onChange={(e) => setD({ ...d, rq: d.rq.map((x, j) => (j === i ? e.target.value : x)) })} /></Td>
                <Td><input type="number" min="0" className={`${inputCls} !min-h-9 w-20`} value={d.dmg[i]} onChange={(e) => setD({ ...d, dmg: d.dmg.map((x, j) => (j === i ? e.target.value : x)) })} /></Td>
              </tr>
            ))}
          </Table>
        </Modal>
      )}
    </>
  )
}
