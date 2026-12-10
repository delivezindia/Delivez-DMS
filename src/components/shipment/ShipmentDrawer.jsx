// Side drawer with a shipment's details and tracking timeline. Open it from anywhere with <AwbLink>.
import { createContext, useContext, useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { HUBS, NETWORK, ST, stationCity } from '@/data/network.js'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { StatusBadge, Chip } from '@/components/ui/Badge.jsx'
import { fT, inr } from '@/utils/format.js'

// Customer numbers are never shown in full: calls go through the masked number (Customer Experience › Contact masking).
export const maskPhone = (p) => {
  const s = String(p || '')
  const d = s.replace(/\D/g, '')
  if (d.length < 6) return s ? '••••••' : '—'
  const cc = s.trim().startsWith('+') && d.length > 10 ? d.slice(0, d.length - 10) : ''
  const n = d.slice(cc.length)
  return `${cc ? `+${cc} ` : ''}${n.slice(0, 2)}${'•'.repeat(n.length - 4)}${n.slice(-2)}`
}

const DrawerContext = createContext(() => {})
export const useShipmentDrawer = () => useContext(DrawerContext)

export function ShipmentDrawerProvider({ children }) {
  const [id, setId] = useState(null)
  const o = id && NETWORK.orders.find((x) => x.id === id || x.awb === id)

  useEffect(() => {
    if (!o) return
    const key = (e) => e.key === 'Escape' && setId(null)
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [o])

  return (
    <DrawerContext.Provider value={setId}>
      {children}
      {o && (
        <div className="fixed inset-0 z-[85] flex justify-end bg-black/45" onMouseDown={(e) => e.target === e.currentTarget && setId(null)}>
          <aside role="dialog" aria-modal="true" aria-label={`Shipment ${o.awb || o.id}`} className="h-full w-[min(560px,100%)] overflow-auto bg-white p-5 shadow-[-10px_0_30px_rgba(0,0,0,.2)]">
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
                {o.cust}
                <br />
                <span className="font-mono">{maskPhone(o.phone)}</span>{' '}
                <small className="text-muted">· call via masked number</small>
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

export function AwbLink({ o }) {
  const open = useShipmentDrawer()
  return (
    <button onClick={() => open(o.id)} className="whitespace-nowrap font-mono text-[.88em] font-semibold text-info hover:underline">
      {o.awb || o.id}
    </button>
  )
}
