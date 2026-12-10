import { useState } from 'react'
import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { MFS, bagOf, dest } from '@/data/hub.js'
import { Button, Card, Empty, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { ago } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { fT, plural } from '@/utils/format.js'
import { HUB_UI, arrLookup, arriveAt, atGateway, awbArrive, bagArrive, stationReceivable } from './services/hubOps.js'
import { beep, useHub } from './components/parts.jsx'

export default function InboundReceiving({ readOnly }) {
  const { orders, trips, transfers, stations, cityOK } = useHub()
  const toast = useToast()
  const [v, setV] = useState('')
  const [pend, setPend] = useState(null) // { kind: 'trip' | 'bag', t | m, seal }
  const destOK = (t) => cityOK(STATIONS[t.to]?.city ?? t.to)
  const inb = orders.filter((o) => o.st === 'INB')
  const atStation = inb.filter(stationReceivable)
  const atGw = inb.filter(atGateway)
  const road = trips.filter((t) => t.st === 'Departed' && destOK(t))
  const bags = MFS.filter((m) => m.st === 'Received' && !m.bscan && !m.deb && (stations.includes(m.to) || stations.some((k) => STATIONS[k].city === m.to)))
  const inTransit = transfers.filter((s) => s.st === 'In transit')

  const logIt = (r) => {
    HUB_UI.arrLog.unshift(r)
    HUB_UI.arrLog.length = Math.min(8, HUB_UI.arrLog.length)
    beep(r[2] === 'warn' ? 'warn' : r[0])
    toast(r[1], !r[0])
  }
  const doScan = (raw) => {
    const r = arrLookup(raw, cityOK)
    setV('')
    if (!r) return
    if (r.err) return logIt([false, r.err, r.warn ? 'warn' : ''])
    if (r.kind === 'awb') return logIt(awbArrive(r.o))
    setPend(r.kind === 'trip' ? { kind: 'trip', t: r.t, seal: r.t.seal ?? '' } : { kind: 'bag', m: r.m, seal: r.m.seal ?? '' })
  }
  const confirm = () => {
    const r = pend.kind === 'trip' ? arriveAt(pend.t, pend.seal) : bagArrive(pend.m, pend.seal)
    logIt(r)
    setPend(null)
  }

  return (
    <>
      <PageHead
        title={`${plural(atStation.length, 'shipment')} due at stations, ${plural(road.length, 'truck')} inbound`}
        sub="Everything arriving: hub shuttles to stations, line-haul trucks to gateways and stock transfers to fulfilment centres."
        actions={<Link to="/hub-operations/inbound-and-outbound-scanning" className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-brand px-3.5 font-semibold">Open scanner</Link>}
      />
      <Card title="Arrival scans">
        {!readOnly && (
          <label className="flex flex-col gap-1 text-[13.5px] text-muted">
            Scan a trip ID or vehicle number, a bag, or a shipment AWB
            <input className={`${inputCls} font-mono`} placeholder="e.g. LH905 · KA 01 AB 1234 · BG3130 · DZ5020001652" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && doScan(v)} />
          </label>
        )}
        {pend && !readOnly && (
          <div className="mt-3 rounded-lg border-[1.5px] border-ink bg-brand-soft p-3">
            <p className="mb-2 font-semibold">{pend.kind === 'trip' ? `${pend.t.id} · ${pend.t.veh} → ${dest(pend.t.to)}: read the trip seal on the vehicle` : `${bagOf(pend.m)}: read the bag seal`}</p>
            <div className="flex flex-wrap items-center gap-2">
              <input className={`${inputCls} !w-56 font-mono`} value={pend.seal} onChange={(e) => setPend({ ...pend, seal: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && confirm()} aria-label="Seal read" autoFocus />
              <Button variant="primary" onClick={confirm}>{pend.kind === 'trip' ? 'Record arrival' : 'Receive bag'}</Button>
              <Button onClick={() => setPend(null)}>Cancel</Button>
            </div>
            <small className="mt-1 block text-muted">Expected seal {pend.kind === 'trip' ? pend.t.seal : pend.m.seal}. A different reading opens a seal investigation and blocks unloading.</small>
          </div>
        )}
        <div className="mt-2 text-sm">
          {HUB_UI.arrLog.length ? HUB_UI.arrLog.map(([ok, m], i) => <div key={i} className={`border-b border-dashed border-line py-1 ${ok ? 'text-ok' : 'text-accent'}`}>{m}</div>) : <p className="text-muted">Vehicle first, then its bags, then shipments.</p>}
        </div>
        <p className="mt-2 text-[13.5px] text-muted">Vehicle arrival checks the trip seal, bag scans verify each bag seal, and shipment scans place parcels on sorting bays.</p>
      </Card>
      {bags.length > 0 && (
        <Card title={`Bags arrived, not yet scanned · ${bags.length}`} scroll>
          <Table cols={['Bag', 'Trip', 'From', 'Seal', 'Shipments#', '']}>
            {bags.map((m) => (
              <tr key={m.id}><Td className="font-mono">{bagOf(m)}</Td><Td className="font-mono">{m.trip}</Td><Td>{m.fc}</Td><Td className="font-mono">{m.seal}</Td><Td num>{m.ids.length}</Td><Td>{!readOnly && <Button small onClick={() => setPend({ kind: 'bag', m, seal: m.seal })}>Scan bag</Button>}</Td></tr>
            ))}
          </Table>
        </Card>
      )}
      <Card title="Station inbound" scroll>
        {atStation.length ? (
          <Table cols={['Shipment', 'Station', 'From', 'Since', '']}>
            {atStation.map((o) => <tr key={o.id}><Td><ShipLink o={o} /></Td><Td>{STATIONS[o.stn].name}</Td><Td>{o.fc}</Td><Td>{ago(o.ev.at(-1).t)} ago</Td><Td>{!readOnly && <Button small variant="primary" onClick={() => logIt(awbArrive(o))}>Receive</Button>}</Td></tr>)}
          </Table>
        ) : <Empty>Nothing pending inbound</Empty>}
      </Card>
      {atGw.length > 0 && (
        <Card title={`At the gateway, waiting for a station shuttle · ${atGw.length}`}>
          <p className="text-sm">These shipments arrived on line-haul and are still at the gateway. Forward their bags in <Link to="/hub-operations/cross-docking" className="font-semibold text-info">Cross-docking</Link>; the station receives them when the shuttle arrives.</p>
        </Card>
      )}
      <Card title="Trucks inbound">
        {road.length ? (
          <Table cols={['Trip', 'Lane', 'Vehicle', 'ETA', '']}>
            {road.map((t) => <tr key={t.id}><Td className="font-mono">{t.id}</Td><Td>{t.from} → {STATIONS[t.to]?.name ?? dest(t.to)}</Td><Td className="font-mono">{t.veh}</Td><Td className={t.eta < Date.now() ? 'font-semibold text-accent' : ''}>{fT(t.eta)}</Td><Td>{!readOnly && <Button small onClick={() => setPend({ kind: 'trip', t, seal: t.seal ?? '' })}>Arrive</Button>}</Td></tr>)}
          </Table>
        ) : <Empty>No trucks on the road to this scope</Empty>}
      </Card>
      <Card title="Stock transfers inbound">
        {inTransit.length ? (
          <Table cols={['Transfer', 'Lane', 'ETA', '']}>
            {inTransit.map((s) => <tr key={s.id}><Td className="font-mono">{s.id}</Td><Td>{s.from} → {s.to}</Td><Td>{s.eta ? fT(s.eta) : '—'}</Td><Td><Link to="/hub-operations/stock-transfers" className="font-semibold text-info">{readOnly ? 'View' : 'Receive'}</Link></Td></tr>)}
          </Table>
        ) : <Empty>No transfers in transit</Empty>}
      </Card>
    </>
  )
}
