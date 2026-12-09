import { useState } from 'react'
import { ST } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Card, Empty, Grid, Kpis, PageHead, inputCls, useToast } from '@/components/ui'
import { AUDS, QA_UI, QCHK, expList, incidentList, qPass, qcAdd, qcDel, qcDone, tick, ticks } from './services/quality.js'
import { say } from './components/shared.jsx'

const P = '/quality-compliance/'

/* ---------- Quality assurance centre ---------- */
export default function QaCentre({ readOnly }) {
  const n = useNetwork()
  const toast = useToast()
  const [nw, setNw] = useState('')
  const cand = n.orders.filter((o) => ['RTD', 'MAN', 'DS'].includes(o.st)).slice(-20)
  const o = cand.find((x) => x.id === QA_UI.o) ?? cand[0]
  const T = o ? ticks(o) : new Set()
  const ED = expList(n.cityOK, n.stations).filter((x) => x.dd <= 30)
  const inc = incidentList(n.orders).filter((x) => !x.done && x.ty !== 'Delay').length
  return (
    <>
      <PageHead title="Quality assurance centre" sub="Quality pass rate, audits, incidents and expiring documents, with the pre-dispatch quality checklist." />
      <Kpis items={[{ v: `${qPass(n.orders)}%`, l: 'Quality pass rate', to: `${P}quality-performance-reports` }, { v: AUDS.filter((a) => a.st !== 'Done').length, l: 'Pending audits', to: `${P}audit-scheduling` }, { v: inc, l: 'Open incidents', tone: 'r', to: `${P}incident-investigations` }, { v: ED.length, l: 'Documents expired or due in 30 days', tone: 'r', to: `${P}document-expiry-tracking` }]} />
      <Grid>
        <Card title="Pre-dispatch quality checklist">
          {o ? (
            <>
              <select className={`${inputCls} mb-3`} value={o.id} onChange={(e) => { QA_UI.o = e.target.value; bump() }} aria-label="Shipment">{cand.map((x) => <option key={x.id} value={x.id}>{x.awb || x.id} · {ST[x.st][0]}{qcDone(x) ? ' · checked' : ''}</option>)}</select>
              <ul className="flex flex-col gap-1.5">{QCHK.map((c) => <li key={c.id}><label className="flex items-center gap-2 text-[15px]"><input type="checkbox" className="h-5 w-5" disabled={readOnly} checked={T.has(c.id)} onChange={(e) => tick(o, c.id, e.target.checked)} />{c.n}</label></li>)}</ul>
              <p className={`mt-3 font-semibold ${qcDone(o) ? 'text-ok' : 'text-warn'}`}>{qcDone(o) ? `All ${QCHK.length} quality checks passed for ${o.awb || o.id}` : `${QCHK.filter((c) => !T.has(c.id)).length} quality checks pending`}</p>
            </>
          ) : <Empty>No shipments waiting for dispatch</Empty>}
        </Card>
        <Card title="Configure checklist">
          <ul className="mb-3 flex flex-col gap-1">{QCHK.map((c) => <li key={c.id} className="flex items-center justify-between gap-2 text-[14.5px]">{c.n}{!readOnly && <button className="text-[13px] font-semibold text-accent" onClick={() => qcDel(c.id)}>Remove</button>}</li>)}</ul>
          {!readOnly && <div className="flex gap-2"><input className={inputCls} placeholder="e.g. Fragile label visible" value={nw} onChange={(e) => setNw(e.target.value)} /><Button onClick={() => { const r = qcAdd(nw); say(toast, r); if (r.msg) setNw('') }}>Add check</Button></div>}
          <p className="mt-2 text-[13.5px] text-muted">Ticks are kept per check, so removing or adding a check does not move ticks to another item.</p>
        </Card>
      </Grid>
    </>
  )
}
