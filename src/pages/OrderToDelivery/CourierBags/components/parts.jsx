import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { ROLES } from '@/config/roles.js'
import { MFS, bagOf } from '@/data/hub.js'
import { Button, Field, Modal, inputCls, useToast } from '@/components/ui'
import { reopenBag } from '../services/bags.js'

export function useBags() {
  const net = useNetwork()
  const mine = MFS.filter((m) => net.cityOK(m.fc.split('-')[0]) || net.stations.includes(m.to) || net.cityOK(m.to))
  return { ...net, bags: mine }
}

export const Bar = ({ label, v, max, unit = '' }) => {
  const p = max ? (v / max) * 100 : 0
  return (
    <div className="my-1.5 grid grid-cols-[1fr_auto] gap-1 text-[13px]">
      <span>{label}</span><b>{typeof v === 'number' ? +v.toFixed(3) : v} of {max}{unit}</b>
      <i className="col-span-2 h-2 overflow-hidden rounded bg-panel-2"><em className="block h-full" style={{ width: `${Math.min(100, p)}%`, background: p > 100 ? '#D40511' : p > 90 ? '#e0a800' : '#FFCC00' }} /></i>
    </div>
  )
}

// Courier bag illustration with the bag ID barcode tag and a red seal tab when sealed.
export function BagSvg({ id, sealed }) {
  return (
    <svg viewBox="0 0 220 170" className="mx-auto h-auto w-full max-w-[300px]" role="img" aria-label={`Courier bag ${id}`}>
      <path d="M85 30 q25 -28 50 0" fill="none" stroke="#2a2a2a" strokeWidth="9" strokeLinecap="round" />
      <path d="M30 40 h160 l12 118 h-184 z" fill="#FFCC00" stroke="#111" strokeWidth="3" strokeLinejoin="round" />
      {sealed && <rect x="100" y="30" width="20" height="26" rx="3" fill="#D40511" stroke="#111" strokeWidth="2" />}
      <text x="110" y="92" textAnchor="middle" className="fill-accent font-display text-[26px] font-extrabold italic">DELIVEZ</text>
      <rect x="62" y="108" width="96" height="38" rx="4" fill="#fff" stroke="#111" strokeWidth="1.5" />
      {Array.from({ length: 22 }, (_, i) => <rect key={i} x={68 + i * 3.8} y="112" width={i % 3 ? 1.6 : 2.6} height="20" fill="#111" />)}
      <text x="110" y="142" textAnchor="middle" className="fill-ink font-mono text-[9px] font-bold">{id}</text>
    </svg>
  )
}

const REASONS = ['Shipment added late by customer request', 'Wrong shipment inside', 'Weight or count mismatch', 'Damaged item to be removed']
export function ReopenModal({ m, onClose, onDone }) {
  const { user } = useAuth()
  const toast = useToast()
  const [why, setWhy] = useState(REASONS[0])
  const ok = () => {
    if (![ROLES.SUPER_ADMIN, ROLES.NATIONAL_OPS_HEAD, ROLES.CITY_OPS_MANAGER].includes(user?.role)) return toast('Only city operations or the network admin can approve a reopen', true)
    reopenBag(m, why, user?.roleLabel ?? 'Ops user')
    onClose()
    toast(`${bagOf(m)} reopened; a new seal is needed`)
    onDone?.()
  }
  return (
    <Modal title={`Reopen sealed bag ${bagOf(m)}`} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={ok}>Approve reopen</Button></>}>
      <p className="mb-3 text-sm text-muted">Breaking a seal needs a reason and approval by city operations or the network admin. The broken seal is kept in the custody trail.</p>
      <Field label="Reason"><select className={inputCls} value={why} onChange={(e) => setWhy(e.target.value)}>{REASONS.map((r) => <option key={r}>{r}</option>)}</select></Field>
    </Modal>
  )
}

export const Timeline = ({ events }) => (
  <ul className="border-l-2 border-line">
    {events.map(([t, ev, d, who], i) => (
      <li key={i} className="relative pb-3 pl-4 text-sm before:absolute before:-left-[7px] before:top-1 before:size-3 before:rounded-full before:border-2 before:border-ink before:bg-brand">
        <b>{ev}</b> · <small className="text-muted">{new Date(t).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}</small>
        <br />{d}<br /><small className="text-muted">Responsible: {who}</small>
      </li>
    ))}
  </ul>
)
