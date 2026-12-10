// Bulk upload: paste or choose a CSV, check every row, create only the valid ones.
// Created orders are validated and ready in WMS, as when created manually.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { STATIONS } from '@/config/scope.js'
import { SKUS, SLA_H } from '@/data/network.js'
import { Button, Card, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { createOrder } from './services/lifecycle.js'

const TEMPLATE = `name,phone,address,station_code,pin,sku,qty,service,payment
Anita Rao,+91 9845011122,12 MG Road,BLR-KRM,560034,AP-TS-M,2,Express,COD
Faizal Khan,+91 9900223344,4 Lake View,BOM-PWI,400076,EL-SW-02,1,Standard,Prepaid
Ritu Jain,+91 98,7 Park St,CCU-SLT,700091,BT-SK-05,1,Standard,Prepaid`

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

function parse(t) {
  return t
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .filter((l) => !/^\s*"?name"?\s*,/i.test(l))
    .map((l, i) => {
      const [name = '', ph = '', addr = '', stn = '', pin = '', sku = '', qty = '', svc = '', pay = ''] = splitCsv(l)
      const r = { i: i + 1, name, ph, addr, stn, pin, sku, qty: +qty || 1, svc: svc || 'Standard', pay: pay || 'Prepaid' }
      if (!name) r.err = 'Name required'
      else if (!/^\+?\d[\d\s]{9,}$/.test(ph)) r.err = 'Phone invalid'
      else if (!addr) r.err = 'Address required'
      else if (!STATIONS[stn]) r.err = 'Unknown station code'
      else if (!/^\d{6}$/.test(pin)) r.err = 'PIN must be 6 digits'
      else if (!SKUS.find((s) => s.sku === sku)) r.err = 'Unknown SKU'
      else if (!SLA_H[r.svc]) r.err = 'Unknown service'
      else if (!['Prepaid', 'COD'].includes(r.pay)) r.err = 'Payment must be Prepaid or COD'
      return r
    })
}

export default function BulkUpload({ readOnly }) {
  const { user } = useAuth()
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
    if (readOnly) return toast(`${user?.roleLabel ?? 'This role'} cannot do this here`, true)
    valid.forEach((r) => {
      const o = createOrder({ name: r.name, phone: r.ph, addr: r.addr, stn: r.stn, pin: r.pin, sku: r.sku, qty: r.qty, opt: r.svc, pay: r.pay, via: 'bulk upload', validate: false, ready: true })
      o.vld = true
    })
    toast(`${valid.length} ${valid.length === 1 ? 'delivery' : 'deliveries'} created`)
    setTxt('')
    setRows(null)
    navigate('/delivery-management/all-deliveries')
  }

  return (
    <>
      <PageHead
        title="Bulk upload deliveries"
        sub="Create many deliveries from a CSV. Rows are checked first; only valid rows are created."
        actions={<Button onClick={() => { setTxt(TEMPLATE); setRows(null) }}>Insert template</Button>}
      />
      <Card>
        <label className="flex flex-col gap-1 text-[13.5px] text-muted">
          Columns: name, phone, address, station_code, pin, sku, qty, service, payment
          <textarea rows={8} value={txt} onChange={(e) => setTxt(e.target.value)} className={`${inputCls} py-2 font-mono text-[13px]`} />
        </label>
        <label className="mt-2 flex flex-col gap-1 text-[13.5px] text-muted">
          Or choose a .csv file
          <input type="file" accept=".csv,text/csv" onChange={onFile} className="text-sm text-ink" />
        </label>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <Button onClick={() => setRows(parse(txt))}>Validate</Button>
          <Button variant="primary" disabled={!valid.length} onClick={create}>Create {valid.length} {valid.length === 1 ? 'delivery' : 'deliveries'}</Button>
        </div>
      </Card>
      {rows && (
        <Card title="Validation">
          <Table cols={['Row', 'Consignee', 'Station', 'Item', 'Result']}>
            {rows.map((r) => (
              <tr key={r.i}>
                <Td>{r.i}</Td>
                <Td>{r.name}</Td>
                <Td>{r.stn}</Td>
                <Td className="whitespace-nowrap">{r.sku} × {r.qty}</Td>
                <Td>{r.err ? <b className="text-accent">{r.err}</b> : <b className="text-ok">Ready</b>}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  )
}
