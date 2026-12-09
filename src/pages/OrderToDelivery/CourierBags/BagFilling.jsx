import { useRef, useState } from 'react'
import { MFS, bagOf, dest, fo, pkgs } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, Kpis, LinkBtn, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { beep } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { BAG_UI, BT, bagElig, bagRemove, bagScan, bagVol, btOf, openBags } from './services/bags.js'
import { Bar, ReopenModal, useBags } from './components/parts.jsx'

export default function BagFilling({ readOnly }) {
  const { orders } = useBags()
  const toast = useToast()
  const ref = useRef(null)
  const [v, setV] = useState('')
  const [msg, setMsg] = useState(null)
  const [reo, setReo] = useState(null)
  const L = openBags().filter((m) => m.st === 'Open')
  const m = L.find((x) => x.id === BAG_UI.fill) ?? L[0]
  const head = <PageHead title="Bag filling" sub="Scan package barcodes into an open bag; destination and capacity are checked on every scan." />
  if (!m) return <>{head}<Empty>No open bags. Create one first.</Empty></>
  const c = BT[btOf(m)]
  const vol = bagVol(m)
  const elig = bagElig(m, orders)

  const scan = (raw) => {
    const val = raw.trim().toUpperCase()
    if (!val) return
    const o = fo(val.split('-')[0]) || fo(val)
    const sealed = o && MFS.find((x) => x.ids.includes(o.id) && x.seal && x.id !== m.id)
    if (sealed) {
      beep(false)
      setMsg([false, `${val} is already in sealed bag ${bagOf(sealed)}. Sealed bags cannot take additions without an approved reopen.`, sealed])
    } else {
      const r = bagScan(m, val)
      beep(r[0])
      setMsg(r)
    }
    setV('')
    ref.current?.focus()
  }

  return (
    <>
      {head}
      <select aria-label="Bag" className="mb-3 min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5" value={m.id} onChange={(e) => { BAG_UI.fill = e.target.value; setMsg(null); bump() }}>
        {L.map((x) => <option key={x.id} value={x.id}>{bagOf(x)} · {btOf(x)} · {x.fc} → {dest(x.to)}</option>)}
      </select>
      <Kpis items={[{ v: `${m.ids.length} / ${c.n}`, l: 'Shipments' }, { v: `${m.wt} / ${c.wt} kg`, l: 'Weight', tone: m.wt > c.wt * 0.9 ? 'r' : '' }, { v: `${vol.toFixed(3)} m³`, l: 'Volume' }, { v: elig.length, l: 'Can still go in' }]} />
      <Card title="Scan">
        {!readOnly && <input ref={ref} autoFocus className={`${inputCls} mb-2 !min-h-[52px] font-mono text-lg ${msg && !msg[0] ? 'border-accent' : ''}`} placeholder={`Package barcode, e.g. ${elig[0] ? pkgs(elig[0])[0] : 'DZ5020001234'}`} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && scan(v)} />}
        {msg && (msg[0] ? <p className="font-semibold text-ok">✓ {msg[1]}</p> : <p className="font-semibold text-accent">{msg[1]} {msg[2] && !readOnly && <Button small onClick={() => (msg[2].trip ? toast(`${bagOf(msg[2])} is already loaded on ${msg[2].trip}; unload it first`, true) : setReo(msg[2]))}>Request reopen</Button>}</p>)}
        {elig.length > 0 && <p className="my-2 text-[13.5px] text-muted">Can go in: {elig.slice(0, 12).map((o) => <LinkBtn key={o.id} className="mr-2 font-mono" onClick={() => scan(o.awb)}>{o.awb}</LinkBtn>)}</p>}
        <Bar label="Weight" v={m.wt} max={c.wt} unit=" kg" />
        <Bar label="Volume" v={vol} max={c.vol} unit=" m³" />
        <Bar label="Count" v={m.ids.length} max={c.n} />
        {!readOnly && <Button className="mt-2" variant="primary" disabled={!m.ids.length} onClick={() => { m.st = 'Ready to seal'; bump(); toast(`${bagOf(m)} closed · ready to seal`) }}>Close bag for sealing</Button>}
      </Card>
      <Card title="In this bag">
        {m.ids.length ? (
          <Table cols={['Shipment', 'Packages', 'Destination', 'Weight#', '']}>
            {m.ids.map(fo).map((o) => <tr key={o.id}><Td><ShipLink o={o} /></Td><Td className="font-mono text-[13px]">{pkgs(o).join(', ')}</Td><Td>{dest(o.stn)}</Td><Td num>{o.wt} kg</Td><Td>{!readOnly && <LinkBtn onClick={() => bagRemove(m, o.id)}>Remove</LinkBtn>}</Td></tr>)}
          </Table>
        ) : <Empty>Nothing scanned yet</Empty>}
      </Card>
      {reo && <ReopenModal m={reo} onClose={() => setReo(null)} onDone={() => { BAG_UI.fill = reo.id; bump() }} />}
    </>
  )
}
