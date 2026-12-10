import { STATIONS } from '@/config/scope.js'
import { ST } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Card, Chip, StatusBadge, PageHead, inputCls } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { CX_UI, trackAny, tryIds } from './services/cx.js'
import { BUS6 } from '@/data/hub.js'

/* ---------- Unified tracking ---------- */
const BIZ_OF = (o) => (o.ch === 'B2B' ? 'biz' : o.ch === 'D2C' ? 'one' : 'exp')

export default function UnifiedTracking() {
  const { orders, transfers } = useNetwork()
  const r = trackAny(CX_UI.q)
  const count = (k) => (k === 'ful' ? transfers.length : k === 'spc' ? '—' : orders.filter((o) => BIZ_OF(o) === k).length)
  return (
    <>
      <PageHead title="Unified tracking" sub="One tracking search for every Delivez business: shipments, specialised jobs, pickups, returns and stock transfers." />
      <div className="mb-4 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
        {BUS6.map(([k, n]) => <div key={k} className="rounded-lg border border-line bg-panel p-2.5"><b className="font-display text-2xl">{count(k)}</b><br /><small className="text-muted">{n}</small></div>)}
      </div>
      <Card title="Track anything">
        <label className="flex max-w-md flex-col gap-1 text-[13px] text-muted">AWB, order, job, pickup, return or transfer number<input className={`${inputCls} font-mono`} defaultValue={CX_UI.q} key={CX_UI.q} onKeyDown={(e) => { if (e.key === 'Enter') { CX_UI.q = e.target.value; bump() } }} /></label>
        <p className="mt-2 text-[13.5px] text-muted">Try: {tryIds().map((x, i) => <span key={x}>{i > 0 && ', '}<button className="font-mono font-semibold text-info hover:underline" onClick={() => { CX_UI.q = x; bump() }}>{x}</button></span>)}</p>
      </Card>
      {r && (
        <Card title="Result">
          {r.k === 'order' ? (
            <>
              <p className="mb-2 flex flex-wrap items-center gap-2"><b>{BUS6.find((b) => b[0] === BIZ_OF(r.o))?.[1]}</b> · <AwbLink o={r.o} /> <StatusBadge st={r.o.st} /> <Chip>{r.o.opt}</Chip></p>
              <p className="mb-2 text-[14px] text-muted">Expected by {fT(r.o.sla)}</p>
              <ul className="flex flex-col gap-1.5 border-l-2 border-line pl-4">{r.o.ev.slice(-8).reverse().map((e, i) => <li key={i} className="text-[14px]"><b>{ST[e.s]?.[0] ?? e.s}</b> · <small className="text-muted">{fT(e.t)}</small> · {e.note}</li>)}</ul>
            </>
          ) : r.k === 'job' ? <p>Delivez Specialised · {r.svc} · <b className="font-mono">{r.j.id}</b> · {r.j.st} · current step: <b>{r.step}</b></p>
            : r.k === 'pickup' ? <p>Pickup · <b className="font-mono">{r.p.id}</b> · {r.p.mer} · {STATIONS[r.p.stn]?.name ?? 'No station'} · <Badge>{r.p.st}</Badge></p>
              : r.k === 'return' ? <p>{r.r.type} · <b className="font-mono">{r.r.id}</b> · <Badge>{r.r.st}</Badge></p>
                : r.k === 'sto' ? <p>Delivez Fulfilment transfer · <b className="font-mono">{r.t.id}</b> · {r.t.from} → {r.t.to} · <Badge>{r.t.st}</Badge></p>
                  : <p className="font-semibold text-accent">Nothing found for that number</p>}
        </Card>
      )}
    </>
  )
}
