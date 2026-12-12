import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { Button, Field, Modal, inputCls } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { NETWORK } from '@/data/network.js'
import { ServiceChips } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { DSP, NDR_R, deliver, failAttempt, otpOf, rto } from '../services/dispatch.js'

// Network in scope plus the selected station (kept valid for the scope).
export function useDsp(key = 'stn') {
  const net = useNetwork()
  if (net.stations.length && !net.stations.includes(DSP[key])) DSP[key] = net.stations[0]
  return { ...net, k: DSP[key] }
}

export const selCls = 'min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink'
export function StationSel({ stations, k, onPick, label = 'Station', all, bare, full }) {
  if (bare) return (
    <select aria-label={label} className={selCls} value={k} onChange={(e) => { onPick(e.target.value); bump() }}>
      {all && <option value="">{all}</option>}
      {stations.map((s) => <option key={s} value={s}>{STATIONS[s].name}{full ? `, ${STATIONS[s].cn}` : ''}</option>)}
    </select>
  )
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

// Artifact lcAgo: minutes under an hour, hours under two days, then days.
export const ago = (t) => {
  const h = (Date.now() - t) / 36e5
  return h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} d`
}
// Artifact slaL: hours left, or hours late in red.
export const SlaL = ({ o }) => {
  const h = (o.sla - Date.now()) / 36e5
  return h < 0 ? <span className="font-semibold text-accent">{Math.round(-h)} h late</span> : <>{Math.round(h)} h left</>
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

// Artifact qcList: doorstep QC checks for a return or exchange pickup.
export const qcList = (r) => {
  const L = ['Item matches order (SKU, colour, size)', 'Brand tags and labels intact', 'Unused, no stains, odour or damage', 'All accessories and freebies present', 'Original packaging available']
  if (r.type === 'Replacement') L.splice(2, 1, 'Defect matches customer claim')
  ;(r.items || []).filter((i) => i.sr).forEach((i) => L.push(`Serial matches ${i.sr}`))
  return L
}
const Ck = ({ on, set, children }) => (
  <label className="flex items-center gap-2 py-0.5 text-[14.5px]"><input type="checkbox" className="size-4" checked={!!on} onChange={(e) => set(e.target.checked)} /><span>{children}</span></label>
)
const Fs = ({ legend, children }) => (
  <fieldset className="mb-3 rounded-lg border border-line px-3 pb-2"><legend className="px-1 text-[13.5px] font-semibold">{legend}</legend>{children}</fieldset>
)

// Delivery attempt (or counter handover), as the artifact attemptModal: exchange QC, open-box and doorstep QC checks,
// OTP, receiver and payment, or a failed attempt.
export function AttemptModal({ o, onClose, toast }) {
  const counter = o.st === 'HOLD'
  const x = o.kind && o.kind !== 'Forward'
  const rv = x ? NETWORK.returns.find((r) => r.id === o.link) : null
  const boxes = [
    ...(x && rv ? qcList(rv).map((q, i) => `xq${i}`) : []),
    ...(o.ob ? ['ob0', 'ob1', 'ob2'] : []),
    ...(o.qc ? ['qc0', 'qc1'] : []),
  ]
  const serials = o.qc ? o.items.filter((i) => i.sr) : []
  const [f, setF] = useState({ ck: {}, sr: {}, otp: '', rcv: o.cust, rel: 'Self', pm: 'Cash', nr: NDR_R[0] })
  const [err, setErr] = useState('')
  const ck = (id) => ({ on: f.ck[id], set: (v) => setF({ ...f, ck: { ...f.ck, [id]: v } }) })
  const go = () => {
    if (boxes.some((b) => !f.ck[b])) return setErr('Complete every check before handing over')
    if (serials.some((i) => (f.sr[i.sr] || '').trim().toUpperCase() !== i.sr)) return setErr('Serial / IMEI does not match the shipment')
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
  const xqFail = () => {
    rto(o, `Old item failed doorstep QC · ${o.kind.toLowerCase()} cancelled, new item returning`)
    if (rv) {
      rv.st = 'QC failed'
      ;(rv.ev ??= []).push({ t: Date.now(), note: 'Old item failed doorstep QC at exchange visit' })
    }
    bump()
    toast(`${o.kind} cancelled after QC`, true)
    onClose()
  }
  return (
    <Modal title={`${counter ? 'Counter handover' : 'Deliver'} ${o.awb}`} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={go}>Confirm {counter ? 'handover' : 'delivery'}</Button></>}>
      <p className="mb-3 text-[14.5px]"><b className="font-mono">{o.awb}</b> · {o.cust}<br /><small className="text-muted">{o.addr}, {STATIONS[o.stn]?.cn ?? o.city} {o.pin} · {o.phone}</small><br /><ServiceChips o={o} /></p>
      {x && rv && <Fs legend="Collect old item first · doorstep QC">{qcList(rv).map((q, i) => <Ck key={q} {...ck(`xq${i}`)}>{q}</Ck>)}</Fs>}
      {o.ob && (
        <Fs legend="Open-box delivery">
          <Ck {...ck('ob0')}>Showed sealed, untampered package to customer</Ck>
          <Ck {...ck('ob1')}>Opened package in front of customer</Ck>
          <Ck {...ck('ob2')}>Customer confirmed item matches order and is undamaged</Ck>
        </Fs>
      )}
      {o.qc && (
        <Fs legend="Doorstep quality check">
          {serials.map((i) => (
            <Field key={i.sr} label={`Scan serial or IMEI of ${i.n} (label shows ${i.sr})`}><input className={inputCls} placeholder={i.sr} value={f.sr[i.sr] || ''} onChange={(e) => setF({ ...f, sr: { ...f.sr, [i.sr]: e.target.value } })} /></Field>
          ))}
          <Ck {...ck('qc0')}>No dents, scratches or seal damage</Ck>
          <Ck {...ck('qc1')}>Powers on and accessories complete</Ck>
        </Fs>
      )}
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Field label={<>Customer OTP <em className="not-italic text-muted">demo OTP {otpOf(o)}</em></>}><input className={inputCls} inputMode="numeric" maxLength={4} autoComplete="off" value={f.otp} onChange={(e) => setF({ ...f, otp: e.target.value })} /></Field>
        <Field label="Received by"><input className={inputCls} value={f.rcv} onChange={(e) => setF({ ...f, rcv: e.target.value })} /></Field>
        <Field label="Relation"><select className={inputCls} value={f.rel} onChange={(e) => setF({ ...f, rel: e.target.value })}>{['Self', 'Family', 'Colleague', 'Security', 'Reception', 'Store manager'].map((v) => <option key={v}>{v}</option>)}</select></Field>
        {o.pay === 'COD' && (
          <Field label={`Collect ${inr(o.cod)} by`}><select className={inputCls} value={f.pm} onChange={(e) => setF({ ...f, pm: e.target.value })}>{['Cash', 'UPI', 'Card (POS)'].map((v) => <option key={v}>{v}</option>)}</select></Field>
        )}
      </div>
      {o.pay === 'COD' && f.pm === 'UPI' && (
        <div className="mt-2 flex items-center gap-3">
          <div className="grid size-[120px] shrink-0 place-items-center rounded-md border border-line bg-white font-mono text-[13px]" title={`upi://pay?pa=delivez.cod@axisbank&pn=Delivez&am=${o.cod}&tn=${o.awb}`}>QR</div>
          <small>Customer scans to pay {inr(o.cod)}. Payment confirmation posts to the DRS automatically.</small>
        </div>
      )}
      {!counter && (
        <details className="mt-3 rounded-lg border border-line p-3">
          <summary className="cursor-pointer font-semibold">Could not deliver?</summary>
          <Field label="Reason"><select className={inputCls} value={f.nr} onChange={(e) => setF({ ...f, nr: e.target.value })}>{NDR_R.map((v) => <option key={v}>{v}</option>)}</select></Field>
          <div className="flex flex-wrap gap-2">
            <Button small variant="red" onClick={fail}>Record failed attempt</Button>
            {o.ob && <Button small onClick={refuse}>Refused at open-box check</Button>}
            {x && <Button small onClick={xqFail}>Old item failed QC · cancel {o.kind.toLowerCase()}</Button>}
          </div>
        </details>
      )}
      {err && <p className="mt-2 text-[14px] font-semibold text-accent">{err}</p>}
    </Modal>
  )
}
