import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, Card, inputCls, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { MAX_KM, approved, baseFare, go, pending } from './services/go.js'
import { GoHead, GoSum, KV, useGo } from './components/parts.jsx'
import { say } from './components/shared.jsx'

/* ---------- Trip closure ---------- */
export default function TripClosure({ readOnly }) {
  const { b } = useGo()
  const toast = useToast()
  const navigate = useNavigate()
  // Final distance typed per booking; it starts at the quoted distance (artifact value="${b.km}").
  const [kfs, setKfs] = useState({})
  const kf = kfs[b.id] ?? String(b.km)
  const setKf = (v) => setKfs({ ...kfs, [b.id]: v })
  const A = approved(b)
  const P = pending(b)
  const base = baseFare(b)
  const close = () => {
    const r = go.close(b, b.kmF || kf)
    say(toast, r)
    if (r.redirect) navigate('/delivez-go/additional-charges')
  }
  return (
    <>
      <GoHead title="Trip closure" sub="Final distance, approved charges and proof of delivery." b={b} />
      <GoSum b={b} />
      <Card title="Close trip">
        <KV rows={[
          ['Quoted distance', `${b.km} km`],
          ['Final distance', b.kmF ? `${b.kmF} km` : <span key="k"><input type="number" min="0.1" max={MAX_KM} step="0.1" aria-label="Final distance (km)" className={`${inputCls} max-w-[120px]`} disabled={readOnly} value={kf} onChange={(e) => setKf(e.target.value)} /> km</span>],
          ['Base fare', inr(base)],
          ['Approved charges', A.length ? A.map((c) => `${c.k} ${inr(c.amt)}`).join(', ') : 'None'],
          ['Pending charges', P.length || 'None'],
          ['Total', <b key="t">{inr(base + A.reduce((a, c) => a + c.amt, 0))}</b>],
          ['Proof of delivery', b.pod || 'Not captured'],
        ]} />
        <div className="mt-3">
          {b.st === 'Closed' ? <Badge tone="g">Closed</Badge> : !readOnly && <Button variant="yellow" disabled={!b.ver.d || P.length > 0} onClick={close}>Close trip</Button>}
          {b.st !== 'Closed' && !b.ver.d && <p className="mt-1 text-[13.5px] text-muted">Delivery must be confirmed first.</p>}
          {b.st !== 'Closed' && b.ver.d && P.length > 0 && <p className="mt-1 text-[13.5px] text-muted">Approve or reject pending charges first.</p>}
        </div>
      </Card>
    </>
  )
}
