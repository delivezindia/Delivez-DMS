import { bump } from '@/data/store.js'
import { Button, Card, Empty, PageHead, inputCls, useToast } from '@/components/ui'
import { QC_COND, RR_UI, itemOf, qcGo } from './services/returns.js'
import { useRR } from './components/parts.jsx'

export default function ReturnQC({ readOnly }) {
  const { R, user } = useRR()
  const toast = useToast()
  const L = R.filter((r) => ['Picked up', 'In transit to FC', 'Received at FC'].includes(r.st) && !r.qc2)
  const F = (r) => (RR_UI.qc[r.id] ??= { cond: '', sr: '', ph: 0 })
  const set = (r, p) => { Object.assign(F(r), p); bump() }
  const go = (r, res) => {
    const x = qcGo(r, res, F(r), user.name)
    toast(x.err || x.msg, !!x.err)
  }

  return (
    <>
      <PageHead title="Return quality check" sub="Product condition, serial number and evidence for each returned item." />
      {!L.length && <Empty>No returns waiting for QC</Empty>}
      {L.map((r) => {
        const f = F(r)
        const sr = r.items.find((i) => i.sr)
        const ok = f.cond && f.ph >= 2
        return (
          <Card key={r.id} title={`${r.rawb} · ${itemOf(r)}`}>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-[13.5px] text-muted">Condition
                <select className={inputCls} value={f.cond} disabled={readOnly} onChange={(e) => set(r, { cond: e.target.value })}><option value="">Select</option>{QC_COND.map((x) => <option key={x}>{x}</option>)}</select>
              </label>
              {sr && <label className="flex flex-col gap-1 text-[13.5px] text-muted">Serial number (expected {sr.sr})<input className={`${inputCls} font-mono`} value={f.sr} disabled={readOnly} onChange={(e) => set(r, { sr: e.target.value })} /></label>}
            </div>
            <p className="mt-3 text-[14px]">Evidence photos: <b>{f.ph}</b> {!readOnly && <Button small className="ml-2" onClick={() => set(r, { ph: f.ph + 1 })}>Add photo</Button>}</p>
            {!readOnly && (
              <div className="mt-3 flex gap-2">
                <Button variant="primary" disabled={!ok} onClick={() => go(r, 'Pass')}>Pass</Button>
                <Button variant="red" disabled={!ok} onClick={() => go(r, 'Fail')}>Fail</Button>
              </div>
            )}
            <p className="mt-2 text-[13.5px] text-muted">{r.type} · {r.reason}{!ok ? ' · choose a condition and add at least 2 photos' : ''}</p>
          </Card>
        )
      })}
    </>
  )
}
