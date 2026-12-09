import { useState } from 'react'
import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { NETWORK } from '@/data/network.js'
import { MFS, bagOf, gt } from '@/data/hub.js'
import { Button, Card, Empty, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { ago, arriveTrip, inboundScan } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { fT } from '@/utils/format.js'
import { HUB_UI, arrScan } from './services/hubOps.js'
import { useHub } from './components/parts.jsx'

export default function InboundReceiving({ readOnly }) {
  const { orders, trips, transfers, stations } = useHub()
  const toast = useToast()
  const [v, setV] = useState('')
  const inb = orders.filter((o) => o.st === 'INB')
  const road = trips.filter((t) => t.st === 'Departed')
  const bags = MFS.filter((m) => m.st === 'Received' && !m.bscan && (stations.includes(m.to) || stations.some((k) => STATIONS[k].city === m.to))).slice(-12)
  const doScan = (raw) => {
    const r = arrScan(raw)
    if (!r) return
    HUB_UI.arrLog.unshift(r)
    HUB_UI.arrLog.length = Math.min(8, HUB_UI.arrLog.length)
    toast(r[1], !r[0])
    setV('')
  }

  return (
    <>
      <PageHead
        title={`${inb.length} shipments due at stations, ${road.length} trucks inbound`}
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
        <div className="mt-2 text-sm">
          {HUB_UI.arrLog.length ? HUB_UI.arrLog.map(([ok, m], i) => <div key={i} className={`border-b border-dashed border-line py-1 ${ok ? 'text-ok' : 'text-accent'}`}>{m}</div>) : <p className="text-muted">Vehicle first, then its bags, then shipments.</p>}
        </div>
        <p className="mt-2 text-[13.5px] text-muted">Vehicle arrival checks the trip seal, bag scans verify each bag seal, and shipment scans place parcels on sorting bays.</p>
      </Card>
      {bags.length > 0 && (
        <Card title="Bags arrived, not yet scanned">
          <Table cols={['Bag', 'Trip', 'From', 'Seal', 'Shipments#', '']}>
            {bags.map((m) => (
              <tr key={m.id}><Td className="font-mono">{bagOf(m)}</Td><Td className="font-mono">{m.trip}</Td><Td>{m.fc}</Td><Td className="font-mono">{m.seal}</Td><Td num>{m.ids.length}</Td><Td>{!readOnly && <Button small onClick={() => doScan(bagOf(m))}>Scan bag</Button>}</Td></tr>
            ))}
          </Table>
        </Card>
      )}
      <Card title="Station inbound">
        {inb.length ? (
          <Table cols={['Shipment', 'Station', 'From', 'Since', '']}>
            {inb.map((o) => <tr key={o.id}><Td><ShipLink o={o} /></Td><Td>{STATIONS[o.stn].name}</Td><Td>{o.fc}</Td><Td>{ago(o.ev.at(-1).t)} ago</Td><Td>{!readOnly && <Button small variant="primary" onClick={() => { inboundScan(o); toast(`${o.awb}: received at ${STATIONS[o.stn].name}`) }}>Receive</Button>}</Td></tr>)}
          </Table>
        ) : <Empty>Nothing pending inbound</Empty>}
      </Card>
      <Card title="Trucks inbound">
        {road.length ? (
          <Table cols={['Trip', 'Lane', 'Vehicle', 'ETA', '']}>
            {road.map((t) => <tr key={t.id}><Td className="font-mono">{t.id}</Td><Td>{t.from} → {STATIONS[t.to]?.name ?? t.to}</Td><Td className="font-mono">{t.veh}</Td><Td className={t.eta < Date.now() ? 'font-semibold text-accent' : ''}>{fT(t.eta)}</Td><Td>{!readOnly && <Button small onClick={() => { arriveTrip(gt(t.id)); toast(`${t.id} arrived · seal intact`) }}>Arrive</Button>}</Td></tr>)}
          </Table>
        ) : <Empty>No trucks on the road</Empty>}
      </Card>
      <Card title="Stock transfers inbound">
        {transfers.filter((s) => s.st === 'In transit').length ? (
          <Table cols={['Transfer', 'Lane', 'ETA', '']}>
            {transfers.filter((s) => s.st === 'In transit').map((s) => <tr key={s.id}><Td className="font-mono">{s.id}</Td><Td>{s.from} → {s.to}</Td><Td>{fT(s.eta)}</Td><Td><Link to="/hub-operations/stock-transfers" className="font-semibold text-info">Receive</Link></Td></tr>)}
          </Table>
        ) : <Empty>No transfers in transit</Empty>}
      </Card>
      <p className="text-[13px] text-muted">{NETWORK.trips.length} trips on the network.</p>
    </>
  )
}
