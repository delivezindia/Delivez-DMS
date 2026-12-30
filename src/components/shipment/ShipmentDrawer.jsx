// Side drawer with a shipment's details and tracking timeline. Open it from anywhere with <AwbLink>.
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { X } from 'lucide-react'
import { HUBS, NETWORK, ST, stationCity } from '@/data/network.js'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { StatusBadge, Chip } from '@/components/ui/Badge.jsx'
import { useToast } from '@/components/ui/Toast.jsx'
import { useStoreVersion } from '@/data/store.js'
import { fT, inr } from '@/utils/format.js'
import { useLayer } from '@/components/ui/layers.js'
import { usePriv } from './usePriv.js'
import { trackingApi } from '@/services/dmsApi.js'
import { USE_API } from '@/config/env.js'

const DrawerContext = createContext(() => {})
export const useShipmentDrawer = () => useContext(DrawerContext)

export function ShipmentDrawerProvider({ children }) {
  const [id, setId] = useState(null)
  const o = id && NETWORK.orders.find((x) => x.id === id || x.awb === id)
  useStoreVersion() // re-render after a reveal
  const toast = useToast()
  const { pvN, pvA, phOk, mPh, doReveal } = usePriv()

  const ref = useRef(null)
  useLayer(!!o, () => setId(null), ref, true)
  // a new page closes the drawer
  const { key, pathname } = useLocation()
  useEffect(() => setId(null), [key, pathname])

  return (
    <DrawerContext.Provider value={setId}>
      {children}
      {id && !o && USE_API && <LiveShipment code={id} onClose={() => setId(null)} />}
      {o && (
        <div className="fixed inset-0 z-[85] flex justify-end bg-black/45" onMouseDown={(e) => e.target === e.currentTarget && setId(null)}>
          <aside ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Shipment ${o.awb || o.id}`} className="h-full outline-none w-[min(560px,100%)] overflow-auto bg-white p-5 shadow-[-10px_0_30px_rgba(0,0,0,.2)]">
            <header className="mb-3 flex items-center justify-between gap-2.5 border-b border-line pb-3">
              <div>
                <h2 className="font-mono text-xl font-bold">{o.awb || o.id}</h2>
                <small className="text-muted">
                  {o.id} · {o.ch} · {o.src}
                </small>
              </div>
              <button onClick={() => setId(null)} aria-label="Close" className="grid size-11 place-items-center">
                <X className="size-5" />
              </button>
            </header>
            <p className="mb-4 flex flex-wrap items-center gap-1">
              <StatusBadge st={o.st} />
              <Chip dark>{o.opt.toUpperCase()}</Chip>
              {o.pay === 'COD' && <Chip>COD {inr(o.cod)}</Chip>}
              {o.pcs > 1 && <Chip>{o.pcs} pcs</Chip>}
            </p>
            <dl className="mb-4 grid grid-cols-[120px_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 text-[14.5px]">
              <dt className="text-muted">Consignee</dt>
              <dd>
                {pvN(o)}
                <br />
                {pvA(o)}
                <br />
                {phOk(o) ? o.phone : <>{mPh(o)} <button onClick={() => toast(doReveal(o))} className="ml-1 font-semibold text-info hover:underline">Reveal</button></>}
              </dd>
              <dt className="text-muted">Route</dt>
              <dd>
                {FCS[o.fc].name} → {HUBS[stationCity(o.stn)].name} → {STATIONS[o.stn].name}
              </dd>
              <dt className="text-muted">Item</dt>
              <dd>{o.item}</dd>
              <dt className="text-muted">Package</dt>
              <dd>
                {o.pcs} pcs · {o.wt} kg
              </dd>
              <dt className="text-muted">Value</dt>
              <dd>
                {inr(o.val)} · {o.pay}
              </dd>
              <dt className="text-muted">SLA</dt>
              <dd className={o.sla < Date.now() && !['DEL', 'RTO'].includes(o.st) ? 'font-semibold text-accent' : ''}>{fT(o.sla)}</dd>
              {o.rider && (
                <>
                  <dt className="text-muted">Rider</dt>
                  <dd>{o.rider}</dd>
                </>
              )}
              {o.att > 0 && (
                <>
                  <dt className="text-muted">Attempts</dt>
                  <dd>{o.att} of 3</dd>
                </>
              )}
            </dl>
            <h3 className="mb-2 font-display text-lg font-bold">Tracking</h3>
            <ul className="border-l-2 border-line">
              {o.ev
                .slice()
                .reverse()
                .map((e, i) => (
                  <li key={i} className="relative pb-3 pl-4 text-sm before:absolute before:-left-[7px] before:top-1 before:size-3 before:rounded-full before:border-2 before:border-ink before:bg-brand">
                    <b>{ST[e.s][0]}</b> · <small className="text-muted">{fT(e.t)}</small>
                    <br />
                    {e.note}
                    <br />
                    <small className="text-muted">{e.loc}</small>
                  </li>
                ))}
            </ul>
          </aside>
        </div>
      )}
    </DrawerContext.Provider>
  )
}

// A live shipment (an AWB or order number that is not in the sample network): the same drawer, filled from
// Live Tracking (GET /tracking/:code) in the user's scope. The name follows the role's privacy rule; the phone stays masked.
function LiveShipment({ code, onClose }) {
  const [d, setD] = useState(null)
  const toast = useToast()
  const { pvN } = usePriv()
  const ref = useRef(null)
  useLayer(!!d, onClose, ref, true)
  useEffect(() => {
    let on = true
    trackingApi.track(code).then(
      (x) => on && setD(x),
      (e) => { if (on) { toast(e.message, true); onClose() } },
    )
    return () => { on = false }
  }, [code]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return null
  const done = ['DEL', 'RTO'].includes(d.st)
  return (
    <div className="fixed inset-0 z-[85] flex justify-end bg-black/45" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Shipment ${d.awb || d.orderId}`} className="h-full outline-none w-[min(560px,100%)] overflow-auto bg-white p-5 shadow-[-10px_0_30px_rgba(0,0,0,.2)]">
        <header className="mb-3 flex items-center justify-between gap-2.5 border-b border-line pb-3">
          <div>
            <h2 className="font-mono text-xl font-bold">{d.awb || d.orderId}</h2>
            <small className="text-muted">
              {d.orderId} · {d.service}
            </small>
          </div>
          <button onClick={onClose} aria-label="Close" className="grid size-11 place-items-center">
            <X className="size-5" />
          </button>
        </header>
        <p className="mb-4 flex flex-wrap items-center gap-1">
          <StatusBadge st={d.st} />
          {d.payment === 'COD' && <Chip>COD {inr(d.codAmount)}</Chip>}
        </p>
        <dl className="mb-4 grid grid-cols-[120px_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 text-[14.5px]">
          <dt className="text-muted">Consignee</dt>
          <dd>
            {pvN({ id: d.orderId, cust: d.customer || '' })}
            <br />
            {[d.city, d.pincode].filter(Boolean).join(' ')}
            <br />
            {d.phoneMasked}
          </dd>
          <dt className="text-muted">Route</dt>
          <dd>{[d.warehouse, d.hub?.name].filter(Boolean).join(' → ')}</dd>
          <dt className="text-muted">SLA</dt>
          <dd className={d.late && !done ? 'font-semibold text-accent' : ''}>{d.slaDue ? fT(d.slaDue) : d.expected || '—'}</dd>
          {d.rider && (
            <>
              <dt className="text-muted">Rider</dt>
              <dd>{d.rider}</dd>
            </>
          )}
        </dl>
        <h3 className="mb-2 font-display text-lg font-bold">Tracking</h3>
        <ul className="border-l-2 border-line">
          {d.events
            .slice()
            .reverse()
            .map((e, i) => (
              <li key={i} className="relative pb-3 pl-4 text-sm before:absolute before:-left-[7px] before:top-1 before:size-3 before:rounded-full before:border-2 before:border-ink before:bg-brand">
                <b>{ST[e.s]?.[0] ?? e.s}</b> · <small className="text-muted">{fT(e.t)}</small>
                <br />
                {e.note}
                <br />
                <small className="text-muted">{e.loc}</small>
              </li>
            ))}
        </ul>
      </aside>
    </div>
  )
}

export function AwbLink({ o }) {
  const open = useShipmentDrawer()
  return (
    <button onClick={() => open(o.id)} className="-my-1.5 whitespace-nowrap py-1.5 font-mono text-[.88em] font-semibold text-info hover:underline">
      {o.awb || o.id}
    </button>
  )
}
