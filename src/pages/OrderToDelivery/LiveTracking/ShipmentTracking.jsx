import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { ST } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { StatusBadge } from '@/components/ui/Badge.jsx'
import { Badge, Button, Card, Empty, LinkBtn, PageHead, inputCls } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { LT_UI, STEPS, findShipment, h01, stepOf } from './services/tracking.js'
import { USE_API } from '@/config/env.js'
import { LiveShipmentTracking } from './components/LiveTracking.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function ShipmentTracking(props) {
  return USE_API ? <LiveShipmentTracking {...props} /> : <SampleShipmentTracking {...props} />
}

function SampleShipmentTracking() {
  const { orders } = useNetwork()
  const [q, setQ] = useState(LT_UI.q)
  const go = (v) => { LT_UI.q = v.trim(); setQ(LT_UI.q); bump() }
  const o = findShipment(LT_UI.q)
  const si = o ? (o.st === 'RTO' ? -1 : stepOf(o)) : -1
  const late = o && o.st !== 'DEL' && o.sla < Date.now()

  return (
    <>
      <PageHead title="Shipment tracking" sub="Look up any shipment by AWB or order number for the full journey and current position." />
      <Card>
        <div className="flex flex-wrap gap-2">
          <input className={`${inputCls} max-w-md font-mono`} placeholder="AWB or order number" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go(q)} />
          <Button variant="primary" onClick={() => go(q)}>Track</Button>
        </div>
        {!LT_UI.q && (
          <p className="mt-2 text-[14px] text-muted">Try {orders.slice(-3).map((x, i) => <span key={x.id}>{i > 0 && ', '}<LinkBtn className="font-mono" onClick={() => go(x.awb || x.id)}>{x.awb || x.id}</LinkBtn></span>)}</p>
        )}
      </Card>
      {LT_UI.q && !o && <Empty>No shipment found for {LT_UI.q}</Empty>}
      {o && (
        <Card>
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-mono text-2xl font-bold">{o.awb || o.id}</h2>
              <p className="text-[14px] text-muted">{o.cust} · {STATIONS[o.stn].cn} {o.pin} · {o.opt}</p>
            </div>
            <StatusBadge st={o.st} />
          </div>
          <ol className="mb-4 grid grid-cols-5 gap-1">
            {STEPS.map(([l], i) => (
              <li key={l} className={`rounded-lg border-t-4 px-2 py-1.5 text-center text-[13px] font-semibold ${i < si ? 'border-ok text-ok' : i === si ? 'border-ink bg-brand' : 'border-line text-muted'}`}>{l}</li>
            ))}
          </ol>
          {o.st === 'RTO' && <p className="mb-3 font-semibold text-accent">Returning to origin</p>}
          <dl className="mb-4 grid grid-cols-[150px_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 text-[14.5px]">
            <dt className="text-muted">Expected by</dt><dd>{fT(o.sla)} {late && <Badge tone="r">Late</Badge>}</dd>
            <dt className="text-muted">Current location</dt><dd>{o.ev.at(-1)?.loc}</dd>
            {o.st === 'OFD' && <><dt className="text-muted">Rider</dt><dd>{o.rider} · {(1 + h01(o.id) * 5).toFixed(1)} km away</dd></>}
            <dt className="text-muted">Tracking link</dt><dd className="font-mono">delivez.com/track/{o.awb || o.id}</dd>
          </dl>
          <ul className="flex flex-col gap-3 border-l-2 border-line pl-4">
            {o.ev.slice().reverse().map((e, i) => (
              <li key={i} className="text-[14px]"><b>{ST[e.s]?.[0] ?? e.s}</b> · <small className="text-muted">{fT(e.t)}</small><br />{e.note}<br /><small className="text-muted">{e.loc}</small></li>
            ))}
          </ul>
        </Card>
      )}
    </>
  )
}
