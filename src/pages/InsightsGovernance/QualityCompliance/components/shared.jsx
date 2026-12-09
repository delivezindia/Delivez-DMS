import { useState } from 'react'
import { Button, Modal } from '@/components/ui'

export const say = (toast, r) => (typeof r === 'string' ? toast(r) : r?.err ? toast(r.err, true) : r?.msg && toast(r.msg))

export const Ok = ({ v }) => (v ? <span className="font-bold text-ok">✓</span> : <span className="font-bold text-accent">✕</span>)

export const Bar = ({ v }) => <div className="flex min-w-[120px] items-center gap-2"><div className="h-2 flex-1 overflow-hidden rounded-full bg-line"><i className={`block h-full rounded-full ${v < 80 ? 'bg-accent' : v < 90 ? 'bg-warn' : 'bg-ok'}`} style={{ width: `${Math.min(100, v)}%` }} /></div><b className="w-10 text-right text-[13.5px]">{v}%</b></div>

// Tick-every-item checklist used by hub, crew and shipment QC.
export function CheckModal({ title, items, onSave, onClose }) {
  const [ok, setOk] = useState(items.map(() => true))
  return (
    <Modal title={title} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => onSave(ok)}>Record result</Button></>}>
      <p className="mb-2 text-[13.5px] text-muted">Untick anything that fails. Failures raise a nonconformance report.</p>
      <ul className="flex flex-col gap-1.5">{items.map((x, i) => <li key={x}><label className="flex items-center gap-2 text-[15px]"><input type="checkbox" className="h-5 w-5" checked={ok[i]} onChange={(e) => setOk(ok.map((v, j) => (j === i ? e.target.checked : v)))} />{x}</label></li>)}</ul>
    </Modal>
  )
}

export const P = '/quality-compliance/'
