import { Link, useNavigate } from 'react-router-dom'
import { ST } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { BUS6, MFS, gt, loadOk, tripWt } from '@/data/hub.js'
import { rangeOK, useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, StatusBadge, PageHead, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import * as L from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { allocate1 } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { ServiceChips, StageBar } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { SJ } from '@/pages/BusinessServices/SpecializedServices/services/specialized.js'
import { CX_UI, etaOf, trackAny, tryIds } from './services/cx.js'
import { hm } from './components/shared.jsx'

/* ---------- Unified tracking ---------- */
const DESC = { biz: 'B2B and enterprise', exp: 'E-commerce', one: 'D2C courier', now: 'Hyperlocal minutes delivery', ful: 'Stock transfers', spc: 'Specialised services' }
const OF = { biz: (o) => o.ch === 'B2B', exp: (o) => o.ch === 'E-commerce' && !o.hl, one: (o) => o.ch === 'D2C', now: (o) => !!o.hl }
const SV_PATH = { cold: 'cold-chain', med: 'medical-and-pharma', fragile: 'fragile-and-white-glove', hv: 'high-value-secure', ind: 'industrial', event: 'event-and-exhibition', conf: 'confidential-documents', it: 'it-asset-delivery', hand: 'hand-carry', nfo: 'next-flight-out', spare: 'critical-spare-parts', drone: 'hybrid-drone', pm: 'packers-and-movers', lug: 'airport-luggage' }
// Return status tones, as on the returns screens.
const RVB = { 'Pickup scheduled': 'y', 'Out for pickup': 'y', 'Awaiting forward leg': 'b', 'Picked up': 'b', 'In transit to FC': 'b', 'Received at FC': 'g', 'QC failed': 'r', Cancelled: 'r' }

// The trip a shipment is on: directly, or through its bag (as in Delivery lifecycle).
const tripOf = (o) => (o.trip && gt(o.trip)) || (o.mf && gt(MFS.find((m) => m.id === o.mf)?.trip)) || null
const hovOk = (t) => !!t?.hov?.ok

// The shipment's lifecycle stage with its checks and the next step, as in Delivery lifecycle.
function TrackStage({ o, orders, readOnly }) {
  const toast = useToast()
  const navigate = useNavigate()
  const s = L.lcStage(o)
  const t = (s === 5 || s === 6) && tripOf(o)
  const rider = s === 4 && o.st === 'DS' && L.bestRiderFor(o, {})
  // Assign a vehicle to every shipment waiting on the same lane.
  const assignTrip = () => {
    const k = L.laneOf(o)
    const g = orders.filter((x) => x.st === 'MAN' && !x.trip && L.laneOf(x) === k)
    if (!g.length) return
    const tr = L.assignVehicle(g, L.laneDriver(g))
    toast(`${tr.id}: ${tr.vt} assigned`)
  }
  const depart = () => {
    const why = !hovOk(t) ? 'finish warehouse handover scans and checks first' : !loadOk(t) ? `load ${tripWt(t)} kg exceeds ${t.vt} capacity` : ''
    if (why) return toast(`${t.id}: dispatch blocked · ${why}`, true)
    if (L.startTrip(t) !== false) toast(`${t.id} scanned and departed`)
  }
  const checks = s === 0 ? L.valChecks(o).map(([l, ok, n]) => [l, o.vErr || ok ? ok : 'auto', n])
    : s === 1 ? L.RDS[o.rdm].map((x, k) => [x, k < o.rd ? true : 'auto', ''])
      : s === 2 ? [['Delivery tasks', 'auto', L.lcTasks(o).join(' · ')]]
        : s === 3 ? L.legs(o).map(([a, b, k]) => [k, 'auto', `${a} → ${b}`])
          : s === 7 ? [['POD required', 'auto', L.podReq(o).join(' · ')]]
            : s === 8 ? L.clChecks(o) : []
  const steps = s === 1 ? L.RDS[o.rdm] : []
  return (
    <StageBar o={o} checks={checks}>
      {!readOnly && s === 0 && o.vErr && L.valFixes(o).map(([k, l]) => <Button key={k} onClick={() => { const ok = L.applyFix(o, k); toast(ok ? `${o.id} fixed and validated` : `${o.id} still has issues`, !ok) }}>{l}</Button>)}
      {!readOnly && s === 0 && <Button variant="primary" onClick={() => { const ok = L.validate(o); toast(ok ? `${o.id} validated` : `${o.id} failed validation`, !ok) }}>Validate order</Button>}
      {!readOnly && s === 1 && o.rd < steps.length && <Button variant="primary" onClick={() => { const n = L.readyStep(o); toast(`${o.id}: ${n || o.ev[o.ev.length - 1].note}`) }}>Confirm: {steps[o.rd]}</Button>}
      {!readOnly && rider && <Button variant="primary" onClick={() => { const id = allocate1(o, rider.r); toast(`${o.awb} → ${rider.r} (${id})`) }}>Assign rider {rider.r}</Button>}
      {!readOnly && s === 4 && o.st === 'DS' && !rider && <span className="self-center font-semibold text-accent">No qualified rider free at this station</span>}
      {!readOnly && s === 4 && o.st !== 'DS' && <Button variant="primary" onClick={assignTrip}>Assign vehicle &amp; create trip</Button>}
      {!readOnly && s === 5 && t && (hovOk(t)
        ? <Button variant="yellow" onClick={depart}>Start {t.id}</Button>
        : <Button variant="primary" onClick={() => navigate(`/hub-operations/warehouse-handover?trip=${t.id}`)}>Warehouse handover for {t.id}</Button>)}
      {!readOnly && s === 6 && o.st === 'LH' && t && <Button variant="primary" onClick={() => { L.arriveTrip(t, t.seal); toast(`${t.id} arrived · seal intact`) }}>Mark {t.id} arrived</Button>}
      {!readOnly && s === 8 && L.clOk(o) && <Button variant="primary" onClick={() => { const b = L.closeOrder(o); toast(b ? `${o.awb} closed · ${b}` : 'Reconciliation checks are not complete', !b) }}>Reconcile &amp; close</Button>}
    </StageBar>
  )
}

export default function UnifiedTracking({ readOnly }) {
  const { orders, transfers, scope } = useNetwork()
  const r = trackAny(CX_UI.t)
  // Transfers in the date range; with a hub selected, only those leaving or reaching it.
  const sto = transfers.filter((x) => rangeOK(scope.rng, x.t) && (!scope.hub || x.from === scope.hub || x.to === scope.hub))
  const count = (k) => (OF[k] ? orders.filter(OF[k]).length : k === 'ful' ? sto.length : SJ.length)
  const go = (v) => { if (v !== CX_UI.t) { CX_UI.t = v; bump() } }
  const e = r?.k === 'order' && etaOf(r.o)
  const biz = r?.k === 'order' && BUS6.find(([k]) => OF[k]?.(r.o))
  return (
    <>
      <PageHead title="Unified tracking" sub="One tracking search for every Delivez business: shipments, specialised jobs, pickups, returns and stock transfers." />
      <div className="mb-4 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
        {BUS6.map(([k, n]) => <div key={k} className="rounded-lg border border-line bg-panel p-2.5"><b className="font-display text-2xl">{count(k)}</b><br /><span className="font-semibold">{n}</span><br /><small className="text-muted">{DESC[k]}</small></div>)}
      </div>
      <Card title="Track anything">
        <label className="flex max-w-md flex-col gap-1 text-[13px] text-muted">AWB, order, job, pickup, return or transfer number<input className={`${inputCls} font-mono`} defaultValue={CX_UI.t} key={CX_UI.t} placeholder={`e.g. ${orders[0]?.awb || 'DZ…'}, SJ7001, PK4101`} onKeyDown={(ev) => ev.key === 'Enter' && go(ev.target.value)} onBlur={(ev) => go(ev.target.value)} /></label>
        <p className="mt-2 text-[13.5px] text-muted">Try: {tryIds(orders).map((x, i) => <span key={x}>{i > 0 && ' · '}<button className="font-mono font-semibold text-info hover:underline" onClick={() => go(x)}>{x}</button></span>)}</p>
      </Card>
      {r && (
        <Card title="Result">
          {r.k === 'order' ? (
            <>
              <p className="mb-2 flex flex-wrap items-center gap-2"><b>{biz ? biz[1] : 'Delivez'}</b> · <AwbLink o={r.o} /> <StatusBadge st={r.o.st} /> <ServiceChips o={r.o} /></p>
              <TrackStage o={r.o} orders={orders} readOnly={readOnly} />
              {e && <p className="mt-2 text-[14px]">Expected {fT(e.lo)} – {hm(e.hi)}</p>}
              <ul className="mt-2 flex flex-col gap-1.5 border-l-2 border-line pl-4">{r.o.ev.slice(-8).reverse().map((x, i) => <li key={i} className="text-[14px]"><b>{ST[x.s]?.[0] ?? x.s}</b> · <small className="text-muted">{fT(x.t)}</small><br />{x.note}</li>)}</ul>
            </>
          ) : r.k === 'job' ? (
            <>
              <p><b>Delivez Specialised · {r.svc}</b> · <span className="font-mono">{r.j.id}</span> · {r.j.st}</p>
              <p className="mt-1">Step: {r.step}</p>
              <Link to={`/specialized-services/${SV_PATH[r.j.svc]}`} className="mt-1 inline-block font-semibold text-info">Open job</Link>
            </>
          ) : r.k === 'pickup' ? <p><b>Pickup</b> · {r.p.id} · {r.p.mer} · {r.p.st}</p>
            : r.k === 'return' ? <p><b>{r.r.type}</b> · {r.r.id} · <Badge tone={RVB[r.r.st] ?? 'n'}>{r.r.st}</Badge></p>
              : r.k === 'sto' ? <p><b>Delivez Fulfilment transfer</b> · {r.t.id} · {r.t.st}</p>
                : <p className="font-semibold text-accent">Nothing found for that number</p>}
        </Card>
      )}
    </>
  )
}
