// Bulk upload: paste or choose a CSV, validate every row with the same checks as Delivery lifecycle,
// create only the valid ones. Created orders are validated and wait for WMS readiness.
import { useState } from 'react'
import { CFG } from '@/data/admin.js'
import { useNavigate } from 'react-router-dom'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { SKUS, SLA_H } from '@/data/network.js'
import { UI_STATE } from '@/data/store.js'
import { Button, Card, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { inr, plural } from '@/utils/format.js'
import { B2B_SVCS, COD_MAX, createOrder, phoneOk, valChecks } from './services/lifecycle.js'

const COLS = 'name,phone,address,station_code,pin,sku,qty,service,payment'
const TEMPLATE = `${COLS}
Anita Rao,+91 9845011122,"12, 80 Feet Road, Koramangala 5th Block",BLR-KRM,560034,AP-TS-M,2,Express,COD
Faizal Khan,+91 9900223344,"4, Lake View Layout, Powai",BOM-PWI,400076,EL-SW-02,1,Standard,Prepaid
Ritu Jain,+91 98,"7, Park Avenue, Salt Lake Sector V",CCU-SLT,700091,BT-SK-05,1,Standard,Prepaid`

// One CSV line → fields; double quotes protect commas, "" is a literal quote.
function splitCsv(line) {
  const out = []
  let cur = ''
  let q = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++ }
      else if (c === '"') q = false
      else cur += c
    } else if (c === '"') q = true
    else if (c === ',') { out.push(cur); cur = '' }
    else cur += c
  }
  out.push(cur)
  return out.map((x) => x.trim())
}
const fcFor = (stn) => Object.keys(FCS).find((k) => FCS[k].city === STATIONS[stn].city) ?? 'BLR-FC1'

function parse(t) {
  const seen = new Set()
  return t
    .trim()
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .filter((l) => !/^\s*"?name"?\s*,/i.test(l))
    .map((l, i) => {
      const [name = '', ph = '', addr = '', stn = '', pin = '', sku = '', qtyS = '', svc = '', pay = ''] = splitCsv(l)
      const qty = qtyS === '' ? 1 : +qtyS
      const r = { i: i + 1, name, ph, addr, stn, pin, sku, qty, svc: svc || CFG.defSvc, pay: pay || 'Prepaid' }
      const item = SKUS.find((s) => s.sku === sku)
      const err = (() => {
        if (!name) return 'Name required'
        if (!phoneOk(ph)) return 'Phone must be a 10-digit Indian mobile number'
        if (!addr) return 'Address required'
        if (!STATIONS[stn]) return 'Unknown station code'
        if (!/^\d{6}$/.test(pin)) return 'PIN must be 6 digits'
        if (!STATIONS[stn].pins.includes(pin)) return `${pin} is not served by ${STATIONS[stn].name}`
        if (UI_STATE.pinBlk[pin] || UI_STATE.zoneOff[stn]) return `${pin} is suspended in Network planning`
        if (!item) return 'Unknown SKU'
        if (!Number.isInteger(qty) || qty < 1) return 'Quantity must be a whole number of 1 or more'
        if (!SLA_H[r.svc]) return 'Unknown service'
        if (B2B_SVCS.includes(r.svc)) return `${r.svc} is for B2B accounts only`
        if (!['Prepaid', 'COD'].includes(r.pay)) return 'Payment must be Prepaid or COD'
        const val = item.p * qty
        if (r.pay === 'COD' && val > COD_MAX) return `COD ${inr(val)} is over the ${inr(COD_MAX)} limit`
        const key = [name, ph.replace(/\D/g, ''), pin, sku].join('|').toLowerCase()
        if (seen.has(key)) return 'Duplicate of an earlier row'
        seen.add(key)
        // The same checks Delivery lifecycle runs: service against serviceability and promise, address quality.
        const draft = { ch: 'E-commerce', opt: r.svc, fc: fcFor(stn), stn, pin, cust: name, phone: ph, addr, pay: r.pay, cod: r.pay === 'COD' ? val : 0, gst: '', ob: r.svc === 'Open box', qc: false, created: Date.now() }
        const bad = valChecks(draft).find((c) => !c[1])
        return bad ? `${bad[0]}: ${bad[2]}` : ''
      })()
      if (err) r.err = err
      return r
    })
}

export default function BulkUpload({ readOnly }) {
  const [txt, setTxt] = useState('')
  const [rows, setRows] = useState(null)
  const toast = useToast()
  const navigate = useNavigate()
  const valid = rows?.filter((r) => !r.err) ?? []

  const onFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const t = await file.text()
    e.target.value = '' // choosing the same file again reloads it
    setTxt(t)
    setRows(parse(t))
  }
  const create = () => {
    if (readOnly) return
    valid.forEach((r) => {
      const sku = SKUS.find((s) => s.sku === r.sku)
      createOrder({ name: r.name, phone: r.ph, addr: r.addr, stn: r.stn, fc: fcFor(r.stn), pin: r.pin, sku: r.sku, qty: r.qty, opt: r.svc, pay: r.pay, ob: r.svc === 'Open box', cod: r.pay === 'COD' ? sku.p * r.qty : 0, via: 'bulk upload' })
    })
    toast(`${valid.length} ${valid.length === 1 ? 'delivery' : 'deliveries'} created and validated · waiting for WMS pick and pack`)
    setRows(null)
    navigate('/delivery-management/all-deliveries')
  }

  return (
    <>
      <PageHead
        title="Bulk upload deliveries"
        sub="Create many deliveries from a CSV. Rows get the same checks as a single order; only valid rows are created."
        actions={<Button onClick={() => { setTxt(TEMPLATE); setRows(null) }}>Insert template</Button>}
      />
      <Card>
        <label className="flex flex-col gap-1 text-[13.5px] text-muted">
          Columns: {COLS.replace(/,/g, ', ')} · put addresses with commas in double quotes
          <textarea rows={8} value={txt} onChange={(e) => { setTxt(e.target.value); setRows(null) }} className={`${inputCls} py-2 font-mono text-[13px]`} />
        </label>
        <label className="mt-3 flex flex-col gap-1 text-[13.5px] text-muted">
          Or choose a .csv file
          <input type="file" accept=".csv,text/csv" onChange={onFile} className="text-sm text-ink" />
        </label>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button onClick={() => setRows(parse(txt))} disabled={!txt.trim()}>Validate</Button>
          {!readOnly && <Button variant="primary" disabled={!valid.length} onClick={create}>Create {valid.length} {valid.length === 1 ? 'delivery' : 'deliveries'}</Button>}
          {rows && <span className="text-sm text-muted">{plural(valid.length, 'valid row')} · {plural(rows.length - valid.length, 'row')} with errors</span>}
        </div>
      </Card>
      {rows && (
        <Card title="Validation">
          <Table cols={['Row', 'Consignee', 'Station · PIN', 'Item', 'Service · payment', 'Result']}>
            {rows.map((r) => (
              <tr key={r.i}>
                <Td>{r.i}</Td>
                <Td>{r.name || '—'}<br /><small className="text-muted">{r.ph}</small></Td>
                <Td>{STATIONS[r.stn]?.name ?? (r.stn || '—')}<br /><small className="text-muted">{r.pin || '—'}</small></Td>
                <Td className="font-mono">{r.sku || '—'} × {Number.isFinite(r.qty) ? r.qty : '?'}</Td>
                <Td>{r.svc} · {r.pay}</Td>
                <Td>{r.err ? <b className="text-accent">{r.err}</b> : <b className="text-ok">Ready</b>}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  )
}
