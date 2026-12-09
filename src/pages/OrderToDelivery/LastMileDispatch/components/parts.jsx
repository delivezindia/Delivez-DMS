import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { Button, Field, Modal, inputCls } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { DSP, NDR_R, deliver, failAttempt, otpOf, rto } from '../services/dispatch.js'

// Network in scope plus the selected station (kept valid for the scope).
export function useDsp(key = 'stn') {
  const net = useNetwork()
  if (net.stations.length && !net.stations.includes(DSP[key])) DSP[key] = net.stations[0]
  return { ...net, k: DSP[key] }
}

export const selCls = 'min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink'
export function StationSel({ stations, k, onPick, label = 'Station', all }) {
  return (
    <label className="flex flex-col gap-1 text-[13.5px] text-muted">
      {label}
      <select className={selCls} value={k} onChange={(e) => { onPick(e.target.value); bump() }}>
        {all && <option value="">{all}</option>}
        {stations.map((s) => <option key={s} value={s}>{STATIONS[s].name}</option>)}
      </select>
    </label>
  )
}

export const Bar = ({ p, label, warn }) => (
  <div className="min-w-[110px]">
    <div className="h-2.5 overflow-hidden rounded-[5px] bg-panel-2">
      <i className="block h-full" style={{ width: `${Math.min(100, Math.max(0, p))}%`, background: p > 100 || warn ? '#D40511' : '#FFCC00' }} />
    </div>
    {label != null && <small>{label}</small>}
  </div>
)

const ago = (t) => {
  const m = Math.max(0, Math.round((Date.now() - t) / 6e4))
  return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} d`
}
export { ago }

// Delivery attempt (or counter handover): checks, OTP, receiver and payment, or a failed attempt.
export function AttemptModal({ o, onClose, toast }) {
  const counter = o.st === 'HOLD'
  const boxes = [
    ...(o.ob ? ['Showed sealed, untampered package to customer', 'Opened package in front of customer', 'Customer confirmed item matches order and is undamaged'] : []),
    ...(o.qc ? ['No dents, scratches or seal damage', 'Powers on and accessories complete'] : []),
  ]
  const serials = o.qc ? o.items.filter((i) => i.sr).map((i) => i.sr) : []
  const [f, setF] = useState({ ck: {}, sr: {}, otp: '', rcv: '', rel: 'Self', pm: 'Cash', nr: NDR_R[0] })
  const [err, setErr] = useState('')
  const go = () => {
    if (boxes.some((b) => !f.ck[b])) return setErr('Complete every check before handing over')
    if (serials.some((s) => (f.sr[s] || '').trim().toUpperCase() !== s)) return setErr('Serial / IMEI does not match the shipment')
    if (f.otp.trim() !== otpOf(o)) {
      o.otpBad = (o.otpBad || 0) + 1 // wrong tries feed the OTP log in POD & Compliance
      return setErr('OTP does not match. Ask the customer for the 4-digit code.')
    }
    deliver(o, { rcv: f.rcv.trim() || o.cust, rel: f.rel, pm: o.pay === 'COD' ? f.pm : '' })
    toast(`${o.awb} delivered`)
    onClose()
  }
  const fail = () => {
    failAttempt(o, f.nr)
    toast(o.st === 'RTO' ? `${o.awb} moved to RTO after 3 attempts` : `${o.awb} marked undelivered`, true)
    onClose()
  }
  const refuse = () => {
    rto(o, 'Customer refused at open-box check · returning to origin')
    toast(`${o.awb} refused, RTO raised`, true)
    onClose()
  }
  return (
    <Modal title={`${counter ? 'Counter handover' : 'Deliver'} ${o.awb}`} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={go}>{counter ? 'Confirm handover' : 'Confirm delivery'}</Button></>}>
      <p className="mb-3 text-[14px]"><b>{o.cust}</b> · {o.addr} · {o.item}</p>
      {o.ob && <h4 className="mb-1 font-semibold">Open box</h4>}
      {o.qc && serials.map((s) => (
        <Field key={s} label={`Serial / IMEI for ${o.item}`}><input className={inputCls} placeholder={s} value={f.sr[s] || ''} onChange={(e) => setF({ ...f, sr: { ...f.sr, [s]: e.target.value } })} /></Field>
      ))}
      {boxes.map((b) => (
        <label key={b} className="flex items-center gap-2 py-0.5 text-[14.5px]"><input type="checkbox" className="size-4" checked={!!f.ck[b]} onChange={(e) => setF({ ...f, ck: { ...f.ck, [b]: e.target.checked } })} />{b}</label>
      ))}
      <div className="mt-3 grid gap-x-3 sm:grid-cols-2">
        <Field label={`Customer OTP (demo: ${otpOf(o)})`}><input className={inputCls} inputMode="numeric" maxLength={4} value={f.otp} onChange={(e) => setF({ ...f, otp: e.target.value })} /></Field>
        <Field label="Received by"><input className={inputCls} placeholder={o.cust} value={f.rcv} onChange={(e) => setF({ ...f, rcv: e.target.value })} /></Field>
        <Field label="Relation"><select className={inputCls} value={f.rel} onChange={(e) => setF({ ...f, rel: e.target.value })}>{['Self', 'Family', 'Colleague', 'Security', 'Reception', 'Store manager'].map((x) => <option key={x}>{x}</option>)}</select></Field>
        {o.pay === 'COD' && (
          <Field label={`Collect ${inr(o.cod)} by`}><select className={inputCls} value={f.pm} onChange={(e) => setF({ ...f, pm: e.target.value })}>{['Cash', 'UPI', 'Card (POS)'].map((x) => <option key={x}>{x}</option>)}</select></Field>
        )}
      </div>
      {o.pay === 'COD' && f.pm === 'UPI' && <p className="mb-2 rounded-lg border border-line bg-panel-2 p-3 text-center font-mono text-[13px]">UPI QR · delivez@upi · {inr(o.cod)}</p>}
      {err && <p className="text-[14px] font-semibold text-accent">{err}</p>}
      {!counter && (
        <details className="mt-3 rounded-lg border border-line p-3">
          <summary className="cursor-pointer font-semibold">Could not deliver?</summary>
          <Field label="Reason"><select className={inputCls} value={f.nr} onChange={(e) => setF({ ...f, nr: e.target.value })}>{NDR_R.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <div className="flex flex-wrap gap-2">
            <Button small variant="red" onClick={fail}>Record failed attempt</Button>
            {o.ob && <Button small onClick={refuse}>Refused at open-box check</Button>}
          </div>
        </details>
      )}
    </Modal>
  )
}
