import { useState } from 'react'
import { MFS, bagOf, dest, fo } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, Field, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { plural } from '@/utils/format.js'
import { BAG_UI, sealBag } from './services/bags.js'
import { useBags } from './components/parts.jsx'

const SUPS = ['Ravi K (hub supervisor)', 'Lakshmi N (shift supervisor)', 'Hub supervisor']
const tm = (t) => new Date(t).toLocaleTimeString('en-IN', { hour12: false })

export default function BagSealing({ readOnly }) {
  useBags()
  const toast = useToast()
  const L = MFS.filter((m) => m.st === 'Ready to seal')
  const m = L.find((x) => x.id === BAG_UI.seal) ?? L[0]
  const [f, setF] = useState({ seal: '', sup: '', ph: 0, ok: '' })
  const head = <PageHead title="Bag sealing" sub="Seal number, photograph and supervisor approval before a bag is manifested. Once sealed, nothing can be added without an approved reopen." />
  if (!m) return <>{head}<Empty>No bags waiting to be sealed. Close a bag in Bag filling first.</Empty></>
  const fmt = /^[A-Z]{2}\d{6}$/.test(f.seal)
  const checks = [
    ['Seal number', fmt, !f.seal ? 'Scan the tamper seal' : fmt ? f.seal : 'Format is two letters and six digits, e.g. BS512340'],
    ['Photograph', !!f.ph, f.ph ? `Captured ${tm(f.ph)}` : 'Take a photo of the sealed bag and tag'],
    ['Supervisor approval', !!f.ok, f.ok ? `Approved by ${f.ok}` : 'Supervisor checks contents count and seal'],
  ]
  const seal = () => {
    if (MFS.some((x) => x.seal === f.seal)) return toast(`Seal ${f.seal} has already been used`, true)
    m.sealPh = f.ph
    sealBag(m, f.seal, f.ok)
    setF({ seal: '', sup: '', ph: 0, ok: '' })
    toast(`${bagOf(m)} sealed with ${m.seal} and manifested`)
  }

  return (
    <>
      {head}
      <select aria-label="Bag" className="mb-3 min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5" value={m.id} onChange={(e) => { BAG_UI.seal = e.target.value; setF({ seal: '', sup: '', ph: 0, ok: '' }); bump() }}>
        {L.map((x) => <option key={x.id} value={x.id}>{bagOf(x)} · {x.ids.length} shipments · {dest(x.to)}</option>)}
      </select>
      <Card title={`${bagOf(m)} · ${plural(m.ids.length, 'shipment')} · ${m.wt} kg`}>
        <div className="grid grid-cols-2 gap-x-3">
          <Field label="Seal number"><input className={`${inputCls} font-mono`} placeholder="e.g. BS512340" disabled={readOnly} value={f.seal} onChange={(e) => setF({ ...f, seal: e.target.value.toUpperCase().trim() })} /></Field>
          <Field label="Supervisor"><select className={inputCls} disabled={readOnly} value={f.sup} onChange={(e) => setF({ ...f, sup: e.target.value, ok: '' })}><option value="">Select</option>{SUPS.map((s) => <option key={s}>{s}</option>)}</select></Field>
        </div>
        {!readOnly && (
          <div className="mb-3 flex gap-2">
            <Button onClick={() => setF({ ...f, ph: Date.now() })}>{f.ph ? 'Retake photo' : 'Take photo'}</Button>
            <Button disabled={!f.sup || !f.ph || !!f.ok} onClick={() => { setF({ ...f, ok: f.sup }); toast(`Approved by ${f.sup}`) }}>Supervisor approves</Button>
          </div>
        )}
        {f.ph > 0 && <p className="mb-2 rounded-lg bg-panel-2 p-3 text-center text-sm">📷 {bagOf(m)} · seal {f.seal || '—'} · {tm(f.ph)}</p>}
        <ul className="mb-3 text-sm">{checks.map(([l, ok, d]) => <li key={l} className="py-0.5"><b className={ok ? 'text-ok' : 'text-accent'}>{ok ? '✓' : '✕'}</b> <b>{l}</b> <small className="text-muted">· {d}</small></li>)}</ul>
        {!readOnly && <Button variant="primary" disabled={!checks.every((c) => c[1])} onClick={seal}>Seal and manifest</Button>}
      </Card>
      <Card title="Contents">
        <Table cols={['Shipment', 'Destination', 'Weight#']}>{m.ids.map(fo).map((o) => <tr key={o.id}><Td><ShipLink o={o} /></Td><Td>{dest(o.stn)}</Td><Td num>{o.wt} kg</Td></tr>)}</Table>
      </Card>
    </>
  )
}
