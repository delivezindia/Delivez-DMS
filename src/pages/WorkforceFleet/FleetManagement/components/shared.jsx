import { useState } from 'react'
import { Button, Field, Modal, inputCls } from '@/components/ui'
import { WKS, jobNew } from '../services/fleet.js'

export const DAY = 864e5

export function JobModal({ dlg, setDlg, V, onDone }) {
  const [err, setErr] = useState('')
  const go = () => {
    const r = jobNew(dlg.v, dlg.fault, dlg.wk)
    if (r.err) return setErr(r.err)
    setDlg(null)
    onDone(r)
  }
  return (
    <Modal title="New service job card" onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={go}>Open job card</Button></>}>
      <Field label="Vehicle"><select className={inputCls} value={dlg.v} onChange={(e) => setDlg({ ...dlg, v: e.target.value })}>{V.filter((f) => f.st === 'Active').map((f) => <option key={f.id} value={f.id}>{f.id} · {f.t}</option>)}</select></Field>
      <Field label="Fault or work"><input className={inputCls} placeholder="e.g. Brake noise at low speed" value={dlg.fault} onChange={(e) => setDlg({ ...dlg, fault: e.target.value })} /></Field>
      <Field label="Workshop"><select className={inputCls} value={dlg.wk} onChange={(e) => setDlg({ ...dlg, wk: e.target.value })}>{WKS.map((w) => <option key={w}>{w}</option>)}</select></Field>
      <p className="text-[13px] text-muted">The vehicle is taken out of service until the job is closed.</p>
      {err && <p className="mt-2 font-semibold text-accent">{err}</p>}
    </Modal>
  )
}

export const hm = (t) => new Date(t).toTimeString().slice(0, 5)
