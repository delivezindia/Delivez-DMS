import { useState } from 'react'
import { Button, Card, inputCls, useToast } from '@/components/ui'
import { go } from './services/go.js'
import { GoHead, GoSum, useGo } from './components/parts.jsx'
import { say } from './components/shared.jsx'

/* ---------- Trip verification ---------- */
export default function TripVerification({ readOnly }) {
  const { b } = useGo()
  const toast = useToast()
  const [otp, setOtp] = useState('')
  const checks = [['p', 'Pickup verified', 'Shipper OTP and driver ID'], ['c', 'Cargo handover', 'Package count, condition photo, seal if any'], ['d', 'Delivery confirmed', 'Receiver OTP or signature']]
  const ver = (k) => {
    const r = go.verify(b, k, otp.trim())
    say(toast, r)
    if (!r.err) setOtp('')
  }
  const needOtp = (!b.ver.p && b.tm.arr) || (b.ver.c && !b.ver.d && b.tm.da)
  return (
    <>
      <GoHead title="Trip verification" sub="Pickup verification, cargo handover and delivery confirmation." b={b} />
      <GoSum b={b} />
      <Card title="Checks">
        <ul className="mb-3 flex flex-col gap-1.5">
          {checks.map(([k, l, d]) => <li key={k} className={`text-[14.5px] ${b.ver[k] ? 'text-ok' : ''}`}><b>{b.ver[k] ? '✓' : '○'} {l}</b> <small className="text-muted">{d}</small></li>)}
        </ul>
        {!readOnly && (
          <div className="flex flex-wrap items-end gap-2">
            {needOtp && <label className="flex flex-col gap-1 text-[13px] text-muted">OTP from {b.ver.p ? 'receiver' : 'shipper'}<input className={`${inputCls} w-32 font-mono`} inputMode="numeric" maxLength={4} placeholder="Demo: 1234" value={otp} onChange={(e) => setOtp(e.target.value)} /></label>}
            {!b.ver.p && b.tm.arr > 0 && <Button variant="primary" onClick={() => ver('p')}>Verify pickup</Button>}
            {b.ver.p && !b.ver.c && <Button variant="primary" onClick={() => ver('c')}>Confirm cargo handover</Button>}
            {b.ver.c && !b.ver.d && b.tm.da > 0 && <Button variant="primary" onClick={() => ver('d')}>Confirm delivery</Button>}
          </div>
        )}
        {!b.tm.arr && <p className="text-[13.5px] text-muted">The driver has not reached the pickup yet.</p>}
      </Card>
    </>
  )
}
