import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { MFS, bagOf, fo, pkgs } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, Field, Grid, Kpis, LinkBtn, PageHead, Td, inputCls, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { HT, beep } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { BAG_UI, BT, bagClose, bagElig, bagRemove, bagScan, bagVol, bdest, btOf, openBags } from './services/bags.js'
import { P, ReopenModal, UBar, useBags } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveBagFilling } from './components/LiveBags.jsx'

function SampleBagFilling({ readOnly }) {
  const net = useBags()
  const toast = useToast()
  const navigate = useNavigate()
  const ref = useRef(null)
  const [v, setV] = useState('')
  const [reo, setReo] = useState(null)
  const OB = openBags(net).filter((m) => m.st === 'Open')
  const m = OB.find((x) => x.id === BAG_UI.fill) ?? OB[0]
  const head = <PageHead title="Bag filling" sub="Scan package barcodes into an open bag; destination and capacity are checked on every scan." />
  if (!m) return <>{head}<Empty>No open bags. Create one first.</Empty></>
  BAG_UI.fill = m.id
  const c = BT[btOf(m)]
  const os = m.ids.map(fo).filter(Boolean)
  const vol = bagVol(m)
  const E = bagElig(m, net.O)
  const z = BAG_UI.fz || {}

  const scan = (raw) => {
    const val = String(raw || '').trim().toUpperCase()
    BAG_UI.fz = {}
    if (!val) return
    const o = fo(val.replace(/-\d{3}$/, ''))
    const sb = o?.mf && MFS.find((x) => x.id === o.mf)
    if (sb?.seal) {
      BAG_UI.fz = { err: `${val} is already in sealed bag ${bagOf(sb)}. Sealed bags cannot take additions without an approved reopen.`, reo: sb }
      beep(false)
    } else {
      const r = bagScan(m, val.replace(/-\d{3}$/, ''))
      BAG_UI.fz = r[0] ? { ok: r[1] } : { err: r[1] }
      beep(r[0])
    }
    setV('')
    bump()
    setTimeout(() => ref.current?.focus(), 0)
  }
  const askReopen = (b) => (b.trip ? toast(`${bagOf(b)} is already loaded on ${b.trip}; unload it first`, true) : setReo(b))

  return (
    <>
      {head}
      <Card>
        <Field label="Bag">
          <select className={inputCls} value={m.id} onChange={(e) => { BAG_UI.fill = e.target.value; BAG_UI.fz = {}; bump() }}>
            {OB.map((x) => <option key={x.id} value={x.id}>{bagOf(x)} · {btOf(x)} · {FCS[x.fc].name} → {bdest(x.to)}</option>)}
          </select>
        </Field>
      </Card>
      <Kpis items={[{ v: `${os.length} / ${c.n}`, l: 'Shipments' }, { v: `${m.wt} / ${c.wt} kg`, l: 'Weight' }, { v: `${vol.toFixed(2)} / ${c.vol} m³`, l: 'Volume' }, { v: E.length, l: 'Can still go in' }]} />
      <Grid>
        <Card title="Scan">
          {!readOnly && <input ref={ref} autoFocus aria-label="Package barcode" autoComplete="off" className={`${inputCls} mb-2 !min-h-[52px] font-mono text-lg ${z.err ? '!border-accent' : ''}`} placeholder={`Package barcode, e.g. ${E[0] ? pkgs(E[0])[0] : 'DZ…'}`} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); scan(v) } }} />}
          {z.err ? <p className="font-semibold text-accent" role="alert"><b>{z.err}</b>{z.reo && !readOnly && <> <Button small onClick={() => askReopen(z.reo)}>Request reopen</Button></>}</p> : z.ok ? <p className="font-semibold text-ok"><b>✓ {z.ok}</b></p> : null}
          <p className="my-2 text-[13.5px] text-muted">Can go in: {E.length ? E.slice(0, 12).map((o) => <LinkBtn key={o.id} className="mr-2 font-mono" disabled={readOnly} onClick={() => scan(pkgs(o)[0])}>{pkgs(o)[0]}</LinkBtn>) : 'none'}</p>
          <div className="my-2 grid gap-3 sm:grid-cols-3">
            <div>Weight <UBar u={Math.round((m.wt / c.wt) * 100)} /></div>
            <div>Volume <UBar u={Math.round((vol / c.vol) * 100)} /></div>
            <div>Count <UBar u={Math.round((os.length / c.n) * 100)} /></div>
          </div>
          {!readOnly && <Button variant="primary" disabled={!os.length} onClick={() => { bagClose(m); toast(`${bagOf(m)} closed · ready to seal`) }}>Close bag for sealing</Button>}
        </Card>
        <Card title="In this bag">
          {os.length ? (
            <HT cols={['Shipment', 'Packages', 'Destination', 'Weight#', '']}>
              {os.map((o) => <tr key={o.id}><Td><ShipLink o={o} /></Td><Td className="font-mono"><small>{pkgs(o).map((p) => <div key={p}>{p}</div>)}</small></Td><Td>{STATIONS[o.stn].name}</Td><Td num>{o.wt} kg</Td><Td>{!readOnly && <LinkBtn onClick={() => bagRemove(m, o.id)}>Remove</LinkBtn>}</Td></tr>)}
            </HT>
          ) : <Empty>Empty</Empty>}
        </Card>
      </Grid>
      {reo && <ReopenModal m={reo} onClose={() => setReo(null)} onDone={() => navigate(`${P}bag-filling`)} />}
    </>
  )
}

// api mode: the same screen on the WMS bags (through the DMS server)
export default function BagFilling(props) {
  return USE_API ? <LiveBagFilling {...props} /> : <SampleBagFilling {...props} />
}
