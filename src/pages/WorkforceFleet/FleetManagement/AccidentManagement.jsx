import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, Kpis, PageHead, inputCls, useToast } from '@/components/ui'
import { fD, inr } from '@/utils/format.js'
import { accNew, accidents, clmSt } from './services/fleet.js'
import { KV, say, useFleet } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveAccidentManagement } from './components/LiveFleetRecords.jsx'

/* ---------- Accident management ---------- */
function SampleAccidentManagement({ readOnly }) {
  const { V } = useFleet()
  const toast = useToast()
  const [f, setF] = useState({ v: '', loc: 'Silk Board junction', desc: 'Side swipe by bus while turning', est: 12000 })
  const A = accidents().slice().reverse()
  const vSel = V.some((x) => x.id === f.v) ? f.v : V[0]?.id ?? ''
  return (
    <>
      <PageHead title="Accident management" sub="Accident records with evidence, injuries, third parties and the insurance claim." />
      <Kpis items={[{ v: A.length, l: 'Accidents' }, { v: A.filter((a) => !['Settled', 'Rejected'].includes(clmSt(a))).length, l: 'Claims in progress' }, { v: inr(A.reduce((s, a) => s + a.est, 0)), l: 'Damage estimated' }]} />
      {A.map((a) => (
        <Card key={a.id} title={`${a.id} · ${a.veh} · ${fD(a.t)}`}>
          <KV rows={[['Where', a.loc], ['What happened', a.desc], ['Injuries', a.inj], ['Third party', a.tp], ['Police', a.fir || 'Not reported'], ['Evidence', `${a.ph} photos · dashcam clip · driver statement`], ['Damage estimate', inr(a.est)], ['Claim', <span key="c"><span className="font-mono">{a.claim}</span> · {clmSt(a)} · <Link to="/fleet-management/insurance-claims" className="font-semibold text-info">Insurance</Link></span>]]} />
        </Card>
      ))}
      {!readOnly && (
        <Card title="Record an accident">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-[13px] text-muted">Vehicle<select className={inputCls} value={vSel} onChange={(e) => setF({ ...f, v: e.target.value })}>{V.slice(0, 80).map((x) => <option key={x.id} value={x.id}>{x.id}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Where<input className={inputCls} value={f.loc} onChange={(e) => setF({ ...f, loc: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">What happened<input className={inputCls} value={f.desc} onChange={(e) => setF({ ...f, desc: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Damage estimate (₹)<input type="number" min="0" className={inputCls} value={f.est} onChange={(e) => setF({ ...f, est: e.target.value })} /></label>
          </div>
          <Button variant="primary" className="mt-3" onClick={() => say(toast, accNew(vSel, f.loc, f.desc, f.est))}>Record and file claim</Button>
        </Card>
      )}
    </>
  )
}

// api mode: the live screen (components/LiveFleetRecords.jsx); otherwise the reference sample
export default function AccidentManagement(props) {
  return USE_API ? <LiveAccidentManagement {...props} /> : <SampleAccidentManagement {...props} />
}
