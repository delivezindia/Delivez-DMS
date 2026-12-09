import { useState } from 'react'
import { MFS, bagOf, dest, fo, gt } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { fT } from '@/utils/format.js'
import { BAG_UI, bagAge, caseSync, debag } from './services/bags.js'
import { useBags } from './components/parts.jsx'

export default function Debagging({ readOnly }) {
  useBags()
  caseSync()
  const toast = useToast()
  const [code, setCode] = useState('')
  const waiting = MFS.filter((m) => m.st === 'Received' && !m.deb && !m.xd)
  const m = BAG_UI.dbg && MFS.find((x) => x.id === BAG_UI.dbg)

  if (!m)
    return (
      <>
        <PageHead title={`${waiting.length} bags to de-bag`} sub="Bags received at a hub or station: verify the seal, open, and reconcile expected against actual shipments." />
        <Card title="Waiting">
          {waiting.length ? (
            <Table cols={['Bag', 'Arrived on', 'At', 'Seal', 'Shipments#', 'Age', '']}>
              {waiting.map((x) => {
                const t = gt(x.trip)
                const age = bagAge(x)
                return (
                  <tr key={x.id}>
                    <Td className="font-mono">{bagOf(x)}</Td><Td className="font-mono">{x.trip}<br /><small className="font-sans text-muted">{t?.arr ? fT(t.arr) : ''}</small></Td><Td>{dest(x.to)}</Td>
                    <Td>{t?.sealOk === false ? <Badge tone="r">Trip seal exception</Badge> : <span className="font-mono">{x.seal}</span>}</Td><Td num>{x.ids.length}</Td>
                    <Td className={age ? 'font-semibold text-accent' : ''}>{t?.arr ? `${((Date.now() - t.arr) / 3600e3).toFixed(1)} h` : '—'}</Td>
                    <Td>{!readOnly && <Button small variant="primary" onClick={() => { BAG_UI.dbg = x.id; bump() }}>De-bag</Button>}</Td>
                  </tr>
                )
              })}
            </Table>
          ) : <Empty>No bags waiting to be de-bagged</Empty>}
        </Card>
      </>
    )

  const found = m.ids.filter((i) => BAG_UI.dbs.has(i)).length
  const scan = (raw) => {
    const v = raw.trim().toUpperCase()
    if (!v) return
    const o = fo(v.split('-')[0]) || fo(v)
    if (o && m.ids.includes(o.id)) BAG_UI.dbs.add(o.id)
    else if (!BAG_UI.dbx.includes(v)) BAG_UI.dbx.push(v)
    setCode('')
    bump()
  }
  const done = () => {
    const n = m.ids.length
    const ok = debag(m)
    toast(ok ? `${bagOf(m)} de-bagged · all ${n} shipments found` : `${bagOf(m)}: discrepancy · case opened`, !ok)
  }

  return (
    <>
      <PageHead title={`De-bag ${bagOf(m)}`} sub="Check the seal, scan every shipment inside, then complete. Anything missing, extra or tampered opens an investigation." actions={<Button onClick={() => { Object.assign(BAG_UI, { dbg: '', dbs: new Set(), dbx: [], dbseal: '' }); bump() }}>Back</Button>} />
      <Card title="1. Seal check">
        <input className={`${inputCls} font-mono`} aria-label={`Read seal on ${bagOf(m)}`} placeholder={`Read seal on ${bagOf(m)}`} value={BAG_UI.dbseal} onChange={(e) => { BAG_UI.dbseal = e.target.value.trim().toUpperCase(); bump() }} />
        {BAG_UI.dbseal ? (BAG_UI.dbseal === m.seal ? <p className="mt-1 font-semibold text-ok">Seal matches manifest</p> : <p className="mt-1 font-semibold text-accent">Tamper alert: expected {m.seal}</p>) : <p className="mt-1 text-[13.5px] text-muted">Manifest seal: {m.seal} · <button className="font-semibold text-info" onClick={() => { BAG_UI.dbseal = m.seal; bump() }}>Use manifest seal (demo)</button></p>}
      </Card>
      <Card title={`2. Scan shipments · ${found} of ${m.ids.length}`}>
        <input className={`${inputCls} mb-2 font-mono`} aria-label="Scan AWB" placeholder="Scan, then Enter" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && scan(code)} />
        <p className="mb-2 text-sm"><button className="mr-3 font-semibold text-info" onClick={() => { m.ids.slice(0, -1).forEach((i) => BAG_UI.dbs.add(i)); bump() }}>Scan all but one (demo)</button><button className="font-semibold text-info" onClick={() => { m.ids.forEach((i) => BAG_UI.dbs.add(i)); bump() }}>Scan all (demo)</button></p>
        <Table cols={['Shipment', 'Destination', 'Scan']}>
          {m.ids.map(fo).filter(Boolean).map((o) => <tr key={o.id}><Td><ShipLink o={o} /></Td><Td>{dest(o.stn)}</Td><Td>{BAG_UI.dbs.has(o.id) ? <Badge tone="g">Found</Badge> : <Badge>Not yet</Badge>}</Td></tr>)}
          {BAG_UI.dbx.map((x) => <tr key={x} className="[&>td]:bg-[#fde8ea]"><Td className="font-mono">{x}</Td><Td colSpan={2} className="text-accent">Not on this bag&apos;s manifest · misroute</Td></tr>)}
        </Table>
        {!readOnly && <Button className="mt-3" variant="primary" onClick={done}>Complete de-bag</Button>}
      </Card>
    </>
  )
}
