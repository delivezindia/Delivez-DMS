// Live orders from the backend (api mode only, read-only): the WMS / OMS orders that travel on the Delivez network.
// Which orders count and the three stages are decided on the server (Backend src/dms/services/orderIntake.js).
// The sample screens stay as they are; these blocks sit beside them and never mix live rows into the sample data.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ordersApi } from '@/services/dmsApi.js'
import { Badge, Button, Card, Empty, Kpis, LinkBtn, Modal } from '@/components/ui'
import { fD, fT, inr } from '@/utils/format.js'

export const LIVE_STAGES = [
  ['all', 'All stages'],
  ['incoming', 'At the warehouse'],
  ['in_transit', 'On the way to the hub'],
  ['at_hub', 'At the hub'],
]
const STAGE = { incoming: ['At the warehouse', 'n'], in_transit: ['On the way to the hub', 'b'], at_hub: ['At the hub', 'y'], closed: ['Closed', 'g'] }
const StageBadge = ({ s }) => <Badge tone={STAGE[s]?.[1]}>{STAGE[s]?.[0] ?? s}</Badge>
const LIVE_PATH = '/delivery-management/all-deliveries?live='
const PAGE = 25

/* Control Tower: three counts, each opening the live list on that stage */
export function LiveTiles({ canOpen = true }) {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const load = useCallback(() => {
    setErr('')
    ordersApi.summary().then(setD, (e) => setErr(e.message || 'Could not load live orders'))
  }, [])
  useEffect(() => { load() }, [load])
  const since = d?.from ? ` · since ${fD(d.from)}` : ''
  // the list is in Delivery Management: without access to it the tiles show counts only
  const to = (s) => (canOpen ? `${LIVE_PATH}${s}` : undefined)
  return (
    <Card title={`Live from WMS${since}`} action={d && canOpen && <Link to={to('all')} className="text-sm font-semibold text-info">Open list</Link>}>
      {err ? (
        <p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p>
      ) : !d ? (
        <p className="text-[14.5px] text-muted">Loading…</p>
      ) : (
        <>
          <Kpis
            items={[
              { v: d.incoming.count, l: 'At the warehouse', to: to('incoming'), sub: d.incoming.cod ? `COD ${inr(d.incoming.cod)}` : '' },
              { v: d.inTransit.count, l: 'On the way to the hub', to: to('in_transit'), sub: d.inTransit.cod ? `COD ${inr(d.inTransit.cod)}` : '' },
              { v: d.atHub.count, l: 'At the hub', to: to('at_hub'), tone: 'k', sub: d.atHub.cod ? `COD ${inr(d.atHub.cod)}` : '' },
            ]}
          />
          <p className="text-[13.5px] text-muted">Orders packed in the warehouse for delivery by the Delivez network. Orders on a marketplace or outside courier label are not included.</p>
        </>
      )}
    </Card>
  )
}

/* All deliveries › Live from WMS: the server list with stage tabs, search and pages; a row opens its detail */
export function LiveOrderList() {
  const [params, setParams] = useSearchParams()
  const stage = LIVE_STAGES.some(([k]) => k === params.get('live')) ? params.get('live') : 'all'
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [open, setOpen] = useState('')
  const seq = useRef(0)

  const load = useCallback(() => {
    const n = ++seq.current // an older answer arriving late never replaces a newer one
    setErr('')
    ordersApi
      .list({ stage, q: term || undefined, page, pageSize: PAGE })
      .then((d) => n === seq.current && setData(d), (e) => n === seq.current && setErr(e.message || 'Could not load live orders'))
  }, [stage, term, page])
  useEffect(() => { load() }, [load])

  const pickStage = (k) => {
    setPage(1)
    setParams((p) => { const x = new URLSearchParams(p); x.set('live', k); return x }, { replace: true })
  }
  const search = (e) => {
    e.preventDefault()
    setPage(1)
    setTerm(q.trim().slice(0, 60))
  }
  const rows = data?.rows ?? []
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE))
  // the list shrank (shipments moved on) past the page being shown: go to the last page that exists
  useEffect(() => { if (data && page > pages) setPage(pages) }, [data, page, pages])

  return (
    <>
      <div className="scroll-thin mb-3 flex gap-1 overflow-x-auto overflow-y-hidden">
        {LIVE_STAGES.map(([k, l]) => (
          <button key={k} onClick={() => pickStage(k)} aria-pressed={stage === k} className={`shrink-0 rounded-full border-[1.5px] px-3 py-1 text-sm font-semibold ${stage === k ? 'border-ink bg-ink text-white' : 'border-line bg-white text-muted hover:text-ink'}`}>
            {l}
          </button>
        ))}
      </div>
      <Card>
        <form onSubmit={search} className="flex flex-wrap items-end gap-2.5">
          <label className="flex min-w-[240px] flex-1 flex-col gap-1 text-[13.5px] text-muted">
            Search
            <input value={q} maxLength={60} onChange={(e) => setQ(e.target.value)} placeholder="Order no., channel order no., AWB or PIN" className="min-h-[42px] rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" />
          </label>
          <Button type="submit">Search</Button>
          {term && <LinkBtn type="button" onClick={() => { setQ(''); setTerm(''); setPage(1) }}>Clear</LinkBtn>}
        </form>
      </Card>

      {err ? (
        <Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card>
      ) : (
        <div className="overflow-auto rounded-lg border border-line">
          <table className="w-full border-collapse whitespace-nowrap text-[13.5px]">
            <thead>
              <tr>
                {['Order', 'AWB', 'Stage', 'Customer', 'Delivery PIN', 'Hub', 'Payment', 'Weight', 'Last movement'].map((h) => (
                  <th key={h} className="border-b-[1.5px] border-line bg-panel-2 p-2 text-left text-[13px] font-semibold text-muted">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="[&>tr:hover>td]:bg-[#fbfaf5]">
              {!data && <tr><td colSpan={9} className="p-3 text-muted">Loading…</td></tr>}
              {data && !rows.length && <tr><td colSpan={9}><Empty>{term ? 'No live orders match this search' : 'No live orders in this stage'}</Empty></td></tr>}
              {rows.map((o) => {
                const moved = o.trip?.arrivedAt || o.trip?.dispatchedAt
                return (
                  <tr key={o.orderId}>
                    <td className="border-b border-line p-2"><LinkBtn onClick={() => setOpen(o.orderId)}>{o.orderId}</LinkBtn></td>
                    <td className="border-b border-line p-2 font-mono text-[13px]">{o.awb || '—'}</td>
                    <td className="border-b border-line p-2"><StageBadge s={o.stage} /></td>
                    <td className="border-b border-line p-2">{o.customer}<small className="block text-muted">{o.phoneMasked}</small></td>
                    <td className="border-b border-line p-2">{o.city} {o.pincode}</td>
                    <td className="border-b border-line p-2">{o.hub.name || o.hub.code}<small className="block text-muted">{o.hub.city}</small></td>
                    <td className="border-b border-line p-2">{o.payment === 'COD' ? `COD ${inr(o.codAmount)}` : o.payment}</td>
                    <td className="border-b border-line p-2 text-right">{o.weightKg ? `${o.weightKg} kg` : '—'}</td>
                    <td className="border-b border-line p-2">{moved ? fT(moved) : o.bag ? `Bagged · ${o.bag.bagNo}` : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
        <span className="text-muted">{data?.total ? `${(page - 1) * PAGE + 1}–${Math.min(data.total, page * PAGE)} of ${data.total}` : ''}</span>
        <span className="flex items-center gap-1.5">
          <Button small disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</Button>
          <span className="mx-1.5 text-muted">Page {Math.min(page, pages)} of {pages}</span>
          <Button small disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </span>
      </div>
      <p className="mt-2 text-[13.5px] text-muted">Read-only. Bagging, manifests and the warehouse dispatch are done in WMS; DMS takes over when the vehicle reaches the hub.</p>
      {open && <LiveOrderDetail orderId={open} onClose={() => setOpen('')} />}
    </>
  )
}

const Row = ({ k, children }) => (
  <div className="flex justify-between gap-3 border-b border-line py-1.5 text-[14px]">
    <span className="text-muted">{k}</span>
    <span className="text-right">{children}</span>
  </div>
)
const Sec = ({ title, children }) => (
  <section className="mb-4">
    <h3 className="mb-1.5 font-display text-[16px] font-bold">{title}</h3>
    {children}
  </section>
)

function LiveOrderDetail({ orderId, onClose }) {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let live = true
    ordersApi.get(orderId).then((x) => live && setD(x), (e) => live && setErr(e.message || 'Could not load the order'))
    return () => { live = false }
  }, [orderId])
  const a = d?.address
  const flags = d && [d.delivery.otpRequired && 'Delivery OTP', d.delivery.podRequired && 'POD', d.delivery.photoRequired && 'Photo', d.delivery.signatureRequired && 'Signature', d.handling.fragile && 'Fragile', d.handling.hazardous && 'Hazardous', d.handling.temperatureControlled && 'Temperature controlled'].filter(Boolean)
  return (
    <Modal title={orderId} onClose={onClose} side>
      {err && <p className="text-muted">{err}</p>}
      {!d && !err && <p className="text-muted">Loading…</p>}
      {d && (
        <>
          <Sec title="Order">
            <Row k="Stage"><StageBadge s={d.stage} /></Row>
            <Row k="Order status">{d.status}</Row>
            <Row k="AWB"><span className="font-mono">{d.awb || '—'}</span></Row>
            <Row k="Channel">{d.channel}{d.channelOrderId ? ` · ${d.channelOrderId}` : ''}</Row>
            <Row k="Payment">{d.payment === 'COD' ? `COD ${inr(d.codAmount)}` : d.payment}</Row>
            <Row k="Weight · pieces">{d.weightKg ? `${d.weightKg} kg` : '—'} · {d.pieces}</Row>
            {d.dispatchSlaAt && <Row k="Warehouse dispatch due">{fT(d.dispatchSlaAt)}</Row>}
          </Sec>
          <Sec title="Deliver to">
            <Row k="Name">{a.consignee}</Row>
            <Row k="Phone">{d.phoneMasked}</Row>
            <Row k="Address">{[a.line1, a.line2, a.landmark, a.area].filter(Boolean).join(', ') || '—'}</Row>
            <Row k="City">{a.city}{a.state ? `, ${a.state}` : ''} {a.pincode}</Row>
            {d.delivery.slot && <Row k="Slot">{d.delivery.slot}</Row>}
            {d.delivery.instructions && <Row k="Instructions">{d.delivery.instructions}</Row>}
            {flags.length > 0 && <Row k="Needs">{flags.join(', ')}</Row>}
          </Sec>
          <Sec title="Route">
            <Row k="From">{d.warehouse ? `${d.warehouse.name}${d.warehouse.code ? ` (${d.warehouse.code})` : ''}` : '—'}</Row>
            <Row k="To hub">{d.hub.name || d.hub.code}{d.hub.city ? ` · ${d.hub.city}` : ''}</Row>
            <Row k="Bag">{d.bag ? `${d.bag.bagNo} · ${d.bag.status}` : '—'}</Row>
            <Row k="Manifest">{d.manifest ? `${d.manifest.manifestNo} · ${d.manifest.status}` : '—'}</Row>
            <Row k="Vehicle">{d.trip ? `${d.trip.vehicleNo || d.trip.dispatchNo} · ${d.trip.status}${d.trip.transporter ? ` · ${d.trip.transporter}` : ''}` : 'Not dispatched yet'}</Row>
            {d.trip?.dispatchedAt && <Row k="Left the warehouse">{fT(d.trip.dispatchedAt)}</Row>}
            {d.trip?.arrivedAt && <Row k="Reached the hub">{fT(d.trip.arrivedAt)}{d.trip.receivedBy ? ` · ${d.trip.receivedBy}` : ''}</Row>}
          </Sec>
          <Sec title={`Items · ${d.items.length}`}>
            {d.items.length ? d.items.map((i, n) => <Row key={n} k={i.sku}>{i.name} × {i.qty}</Row>) : <p className="text-muted">No items</p>}
          </Sec>
          {d.packages.length > 0 && (
            <Sec title={`Packages · ${d.packages.length}`}>
              {d.packages.map((p) => <Row key={p.packageNo} k={p.packageNo}><span className="font-mono">{p.awb || '—'}</span> · {p.status}{p.weightKg ? ` · ${p.weightKg} kg` : ''}</Row>)}
            </Sec>
          )}
          <Sec title="History">
            {d.history.length ? d.history.map((h, n) => (
              <div key={n} className="border-b border-line py-1.5 text-[14px]">
                <b>{h.status}</b> <span className="text-muted">· {fT(h.at)}</span>
                {h.note && <small className="block text-muted">{h.note}</small>}
              </div>
            )) : <p className="text-muted">No history yet</p>}
          </Sec>
        </>
      )}
    </Modal>
  )
}
