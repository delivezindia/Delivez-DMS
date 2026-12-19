import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ST } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Card, PageHead, inputCls } from '@/components/ui'
import { AUDS, QA_UI, QCHK, expDocs, openIncidents, pendingChecks, qPass, qcAdd, qcDel, tick, ticks } from './services/quality.js'
import { P } from './components/shared.jsx'

/* ---------- Quality assurance centre ---------- */
export default function QaCentre({ readOnly }) {
  const n = useNetwork()
  const [nw, setNw] = useState('')
  const cand = n.orders.filter((o) => ['RTD', 'MAN', 'DS'].includes(o.st)).slice(-20)
  const o = cand.find((x) => x.id === QA_UI.o) ?? cand[0]
  const T = o ? ticks(o) : new Set()
  const left = o ? pendingChecks(o) : 0
  const tiles = [
    ['Quality pass rate', `${qPass(n.scope.rng)}%`, 'quality-performance-reports'],
    ['Pending audits', AUDS.filter((a) => a.st !== 'Done').length, 'audit-scheduling'],
    ['Open incidents', openIncidents(), 'incident-investigations'],
    ['Expiring documents', expDocs(n.cityOK, n.stations).filter((x) => x.dd <= 30).length, 'document-expiry-tracking'],
  ]
  return (
    <>
      <PageHead title="Quality assurance centre" sub="Quality pass rate, audits, incidents and expiring documents, with the pre-dispatch quality checklist." />
      <div className="mb-4 rounded-2xl bg-[#111214] p-4 text-[#f1f1ee]">
        <h2 className="mb-3 font-display text-[19px] font-bold text-white">Quality Assurance Centre</h2>
        <div className="grid grid-cols-2 gap-2">
          {tiles.map(([l, v, to]) => (
            <Link key={l} to={P + to} className="grid gap-1 rounded-[10px] bg-[#222327] px-3 py-2.5">
              <small className="text-[#c9c9c3]">{l}</small>
              <b className="text-xl text-brand">{v}</b>
            </Link>
          ))}
        </div>
        <div className="mt-3 rounded-xl bg-[#222327] p-3.5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-white">Pre-dispatch quality checklist</h3>
            {o && <select className="min-h-10 max-w-full rounded-lg bg-[#16171a] px-2 text-white" value={o.id} onChange={(e) => { QA_UI.o = e.target.value; bump() }} aria-label="Shipment">{cand.map((x) => <option key={x.id} value={x.id}>{x.awb || x.id} · {ST[x.st][0]}</option>)}</select>}
          </div>
          {o ? (
            <>
              {QCHK.map((c) => (
                <label key={c.id} className="flex cursor-pointer items-center gap-2.5 py-1.5">
                  <input type="checkbox" className="peer sr-only" disabled={readOnly} checked={T.has(c.id)} onChange={(e) => tick(o, c.id, e.target.checked)} />
                  <i className="h-5 w-5 flex-none rounded-full border-[1.5px] border-[#77787e] peer-checked:border-[#43d18f] peer-checked:bg-[#43d18f] peer-focus-visible:outline-2 peer-focus-visible:outline-brand" />
                  {c.n}
                </label>
              ))}
              <p className={`mt-2 border-t border-[#3a3b40] pt-2.5 ${left ? 'text-brand' : 'text-[#6edb9c]'}`}>{left ? `Pending ${left} quality checks` : `All ${QCHK.length} quality checks passed for ${o.awb || o.id}`}</p>
            </>
          ) : <p className="text-[13.5px] text-[#b9b9b2]">No shipments waiting for dispatch.</p>}
        </div>
        <p className="mt-2 text-[13.5px] text-[#b9b9b2]">Checklist is configurable below.</p>
      </div>
      <Card title="Configure checklist">
        {QCHK.map((c) => (
          <div key={c.id} className="flex items-center justify-between gap-2 border-b border-line py-1.5">
            <span>{c.n}</span>
            {!readOnly && <Button small onClick={() => qcDel(c.id)}>Remove</Button>}
          </div>
        ))}
        {!readOnly && (
          <>
            <label className="mt-2 flex flex-col gap-1 text-[13px] text-muted">New check<input className={inputCls} placeholder="e.g. Fragile label visible" value={nw} onChange={(e) => setNw(e.target.value)} /></label>
            <Button small className="mt-2" onClick={() => qcAdd(nw) && setNw('')}>Add check</Button>
          </>
        )}
      </Card>
    </>
  )
}
