import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { ROLES } from '@/config/roles.js'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { NETWORK } from '@/data/network.js'
import { MFS, bagOf } from '@/data/hub.js'
import { Button, Field, Modal, inputCls, useToast } from '@/components/ui'
import { privOf } from '@/pages/InsightsGovernance/SecurityRisk/services/security.js'
import { fT } from '@/utils/format.js'
import { BAG_UI, h01, reopenBag } from '../services/bags.js'

export const P = '/courier-bags/'
// Artifact lcAgo: minutes under an hour, hours under two days, then days.
export const lcAgo = (t) => {
  const h = (Date.now() - t) / 3600e3
  return h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} d`
}

// Scope helpers as on the artifact: O() orders in scope, MF() bags holding an in-scope order,
// TR() trips carrying such a bag, scopeStns() stations in scope (with a hub, its city's stations for an FC).
export function useBags() {
  const net = useNetwork()
  const { scope, cityOK, orders } = net
  const ids = new Set(orders.map((o) => o.id))
  const anyIn = (L) => L.some((i) => ids.has(i))
  const MF = MFS.filter((m) => anyIn(m.ids))
  const inMF = new Set(MF.map((m) => m.id))
  const TR = NETWORK.trips.filter((t) => (t.mfs || []).some((id) => inMF.has(id)))
  const scopeStns = Object.keys(STATIONS).filter((k) => (scope.hub ? k === scope.hub || (FCS[scope.hub] && STATIONS[k].city === FCS[scope.hub].city) : cityOK(STATIONS[k].city)))
  return { ...net, O: orders, MF, TR, scopeStns }
}

// Artifact uBar: bar plus the percentage; orange above 85%, red above 100%.
export const UBar = ({ u }) => (
  <div className="grid grid-cols-[minmax(40px,1fr)_46px] items-center gap-1.5">
    <div className="h-2.5 overflow-hidden rounded-[5px] bg-panel-2">
      <i className="block h-full" style={{ width: `${Math.max(0, Math.min(100, u))}%`, background: u > 100 ? '#D40511' : u > 85 ? '#e06a00' : '#FFCC00' }} />
    </div>
    <b className="text-right text-[13px]">{u}%</b>
  </div>
)

// Artifact dLink: opens a document in Labels & documents.
export const DocLink = ({ t, id, children }) => (
  <Link to={`/delivery-management/labels-and-documents?doc=${t}&id=${id}`} className="font-semibold text-info">{children}</Link>
)

// Consignee name, masked for roles without name access (Security › Data privacy).
export function useName() {
  const { user } = useAuth()
  const ok = privOf(user?.role).n
  return (o) => (ok ? o.cust : String(o.cust).split(' ').map((w) => `${w[0]}.`).join(' '))
}

// Courier bag illustration (artifact bagSvg): barcode tag with the bag ID and a red seal tab once sealed.
export function BagSvg({ m, sealed }) {
  return (
    <svg viewBox="0 0 560 360" className="mx-auto block h-auto w-full max-w-[420px]" role="img" aria-label={`Bag ${bagOf(m)}`}>
      <path d="M200 70 Q280 40 360 70 L350 100 H210 Z" fill="#7a7a7a" />
      <rect x="110" y="90" width="340" height="250" rx="34" fill="#FFCC00" stroke="#a98d00" strokeWidth="6" />
      <rect x="140" y="118" width="280" height="28" rx="6" fill="#1b1b1b" />
      {sealed && <rect x="266" y="108" width="28" height="48" rx="5" fill="#e5484d" />}
      <text x="280" y="210" textAnchor="middle" fontSize="52" fontWeight="900" fontStyle="italic" fill="#111">DELIVEZ</text>
      <rect x="150" y="222" width="260" height="78" rx="8" fill="#fff" />
      {Array.from({ length: 30 }, (_, i) => <rect key={i} x={168 + i * 6.4} y="232" width={h01(m.id + i) > 0.5 ? 3 : 1.6} height="42" fill="#111" />)}
      <text x="280" y="292" textAnchor="middle" fontSize="13" fill="#111" fontFamily="monospace">{bagOf(m)}</text>
    </svg>
  )
}

const REASONS = ['Shipment added late by customer request', 'Wrong shipment inside', 'Weight or count mismatch', 'Damaged item to be removed']
// Reopen a sealed bag: only city operations or the network admin can approve; the error shows inside the dialog.
export function ReopenModal({ m, onClose, onDone }) {
  const { user } = useAuth()
  const toast = useToast()
  const [why, setWhy] = useState(REASONS[0])
  const [err, setErr] = useState('')
  const ok = () => {
    if (![ROLES.SUPER_ADMIN, ROLES.NATIONAL_OPS_HEAD, ROLES.CITY_OPS_MANAGER].includes(user?.role)) return setErr('Only city operations or the network admin can approve a reopen')
    reopenBag(m, why, user?.roleLabel ?? 'Ops user')
    BAG_UI.fill = m.id
    BAG_UI.fz = {}
    onClose()
    toast(`${bagOf(m)} reopened; a new seal is needed`)
    onDone?.()
  }
  return (
    <Modal title={`Reopen sealed bag ${bagOf(m)}`} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={ok}>Approve reopen</Button></>}>
      <p className="mb-3 text-[13.5px] text-muted">Breaking a seal needs a reason and approval by city operations or the network admin. The broken seal is kept in the custody trail.</p>
      <Field label="Reason"><select className={inputCls} value={why} onChange={(e) => setWhy(e.target.value)}>{REASONS.map((r) => <option key={r}>{r}</option>)}</select></Field>
      {err && <p className="font-semibold text-accent" role="alert">{err}</p>}
    </Modal>
  )
}

// Artifact .tl custody timeline.
export const Timeline = ({ events }) => (
  <ul className="border-l-2 border-line">
    {events.map(([t, ev, d, who], i) => (
      <li key={i} className="relative pb-3 pl-4 text-sm before:absolute before:-left-[7px] before:top-1 before:size-3 before:rounded-full before:border-2 before:border-ink before:bg-brand">
        <b>{ev}</b> · <small className="text-muted">{fT(t)}</small>
        <br />{d}<br /><small className="text-muted">Responsible: {who}</small>
      </li>
    ))}
  </ul>
)
