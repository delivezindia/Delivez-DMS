import { useState } from 'react'
import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { stnBlocked } from '@/config/permissions.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { bagOf, gt } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Field, Grid, Modal, PageHead, Td, inputCls, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { arriveTrip, inboundScan } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { SLOG } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { fT, plural } from '@/utils/format.js'
import { HUB_UI, arrScan } from './services/hubOps.js'
import { HT, Sub, useHub } from './components/parts.jsx'
import { GrnModal } from './StockTransfers.jsx'
import { USE_API } from '@/config/env.js'
import LiveReceiving from './components/LiveReceiving.jsx'

// api mode: real WMS trips reaching Delivez hubs (same flow and text); sample mode: the reference screen as it was
export default function InboundReceiving(props) {
  return USE_API ? <LiveReceiving {...props} /> : <SampleInbound {...props} />
}

function SampleInbound({ readOnly }) {
  const { orders, MF, TR, STO } = useHub()
  const { user } = useAuth()
  const toast = useToast()
  const can = (a) => !readOnly && !stnBlocked(user?.role, a)
  const [v, setV] = useState('')
  const [arr, setArr] = useState(null) // { t, seal, warned, err }
  const [grn, setGrn] = useState(null)
  const inb = orders.filter((o) => o.st === 'INB')
  const road = TR.filter((t) => t.st === 'Departed')
  const sto = STO.filter((s) => s.st === 'In transit')
  const bags = MF.filter((m) => m.st === 'Received' && !m.bscan).slice(-12).reverse()
  const logIt = (r) => {
    HUB_UI.arrLog.unshift(r)
    HUB_UI.arrLog.length = Math.min(8, HUB_UI.arrLog.length)
    bump()
  }
  const doScan = (raw) => {
    const r = arrScan(raw)
    if (!r) return
    logIt(r)
    toast(r[1], !r[0])
    setV('')
  }
  const receive = (o) => {
    const [ok, msg] = inboundScan(o)
    SLOG.push([ok ? 'ok' : 'er', msg, o.stn])
    toast(msg, !ok)
  }
  const recordArrival = () => {
    const s = arr.seal.trim().toUpperCase()
    if (!s) return setArr({ ...arr, err: 'Scan or type the seal number' })
    if (s !== arr.t.seal && !arr.warned) return setArr({ ...arr, warned: true, err: 'Seal does not match. Press Record arrival again to log a seal exception.' })
    arriveTrip(gt(arr.t.id), s)
    setArr(null)
    toast(s === arr.t.seal ? `${arr.t.id} arrived, seal intact` : `${arr.t.id} arrived with seal exception`, s !== arr.t.seal)
  }

  return (
    <>
      <PageHead
        title={`${inb.length} shipments due at stations, ${road.length} trucks inbound`}
        sub="Everything arriving: hub shuttles to stations, line-haul trucks to gateways and stock transfers to fulfilment centres."
        actions={<Link to="/lastmile-dispatch/manual-dispatch" className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-brand px-3.5 font-semibold">Open scanner</Link>}
      />
      <Card title="Arrival scans">
        <Sub>Vehicle arrival checks the trip seal, bag scans verify each bag seal, and shipment scans place parcels on sorting bays.</Sub>
        <label className="flex flex-col gap-1 text-[13.5px] text-muted">
          Scan a trip ID or vehicle number, a bag, or a shipment AWB
          <input className={`${inputCls} font-mono`} disabled={readOnly} autoComplete="off" placeholder="e.g. LH905 · KA 01 AB 1234 · BG3130 · DZ5020001652" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !readOnly && doScan(v)} aria-label="Arrival scan" />
        </label>
        <div className="mt-2 text-sm">
          {HUB_UI.arrLog.length ? HUB_UI.arrLog.map(([ok, m], i) => <div key={i} className={`border-b border-dashed border-line py-1 ${ok ? 'text-ok' : 'text-accent'}`}>{m}</div>) : <p className="text-[13.5px] text-muted">Vehicle first, then its bags, then shipments.</p>}
        </div>
      </Card>
      <Card title="Bags arrived, not yet scanned">
        <HT cols={['Bag', 'Trip', 'From', 'Seal', 'Shipments#', '']}>
          {bags.map((m) => (
            <tr key={m.id}><Td className="font-mono">{bagOf(m)}</Td><Td className="font-mono">{m.trip}</Td><Td>{m.fc}</Td><Td className="font-mono">{m.seal}</Td><Td num>{m.ids.length}</Td><Td>{!readOnly && <Button small onClick={() => { const r = arrScan(m.id); logIt(r); toast(r[1], !r[0]) }}>Scan bag</Button>}</Td></tr>
          ))}
        </HT>
      </Card>
      <Card title="Station inbound">
        <HT cols={['Shipment', 'Station', 'From', 'Since', '']}>
          {inb.map((o) => <tr key={o.id}><Td><ShipLink o={o} /></Td><Td>{STATIONS[o.stn].name}</Td><Td>{o.fc}</Td><Td>{fT(o.ev.at(-1).t)}</Td><Td>{!readOnly && <Button small onClick={() => receive(o)}>Receive</Button>}</Td></tr>)}
        </HT>
      </Card>
      <Grid>
        <Card title="Trucks inbound">
          <HT cols={['Trip', 'Lane', 'Vehicle', 'ETA', '']}>
            {road.map((t) => <tr key={t.id}><Td className="font-mono">{t.id}</Td><Td>{t.from} → {t.to}</Td><Td className="font-mono">{t.veh}</Td><Td className={t.eta < Date.now() ? 'font-semibold text-accent' : ''}>{fT(t.eta)}</Td><Td>{can('arr') && <Button small variant="yellow" onClick={() => setArr({ t, seal: '', warned: false, err: '' })}>Arrive</Button>}</Td></tr>)}
          </HT>
        </Card>
        <Card title="Stock transfers inbound">
          <HT cols={['Transfer', 'Lane', 'ETA', '']}>
            {sto.map((s) => <tr key={s.id}><Td className="font-mono">{s.id}</Td><Td>{s.from} → {s.to}</Td><Td>{fT(s.eta)}</Td><Td>{can('stoRcv') && <Button small onClick={() => setGrn(s)}>Receive</Button>}</Td></tr>)}
          </HT>
        </Card>
      </Grid>
      {grn && <GrnModal s={grn} onClose={() => setGrn(null)} />}
      {arr && (
        <Modal title={`Arrival · ${arr.t.id}`} onClose={() => setArr(null)} footer={<><Button onClick={() => setArr(null)}>Cancel</Button><Button variant="primary" onClick={recordArrival}>Record arrival</Button></>}>
          <p className="mb-3">{arr.t.veh} from {arr.t.from} with {plural((arr.t.mfs || []).length, 'bag')}. Scan the vehicle seal before unloading.</p>
          <Field label={<>Seal scanned <em className="not-italic text-muted">expected {arr.t.seal}</em></>}>
            <input className={`${inputCls} font-mono`} placeholder={arr.t.seal} value={arr.seal} onChange={(e) => setArr({ ...arr, seal: e.target.value })} autoFocus aria-label="Seal scanned" />
          </Field>
          {arr.err && <p className="font-semibold text-accent">{arr.err}</p>}
        </Modal>
      )}
    </>
  )
}
