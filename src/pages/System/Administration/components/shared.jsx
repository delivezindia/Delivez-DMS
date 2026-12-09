import { useState } from 'react'
import { useAuth } from '@/context/AuthContext.jsx'
import { Badge, Button, inputCls } from '@/components/ui'
import { pTone } from '../services/admin.js'

export const say = (toast, r) => (r?.err ? toast(r.err, true) : r?.msg && toast(r.msg))

export const useMe = () => {
  const u = useAuth()?.user
  return { by: u?.name ?? 'Unknown', role: u?.role, email: u?.email ?? '' }
}

export const SA_NOTE = 'Only a super administrator can change this.'

/** Text or number input that saves on Save, showing the store value until then. */
export function EditVal({ value, onSave, disabled, type = 'text', step, min, max, width = 'w-32' }) {
  const [v, setV] = useState(null)
  const cur = v ?? String(value)
  return (
    <div className="flex items-center gap-1.5">
      <input className={`${inputCls} ${width}`} type={type} step={step} min={min} max={max} disabled={disabled} value={cur} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && v != null && onSave(v) && setV(null)} />
      {!disabled && v != null && v !== String(value) && <Button small variant="primary" onClick={() => onSave(v) && setV(null)}>Save</Button>}
    </div>
  )
}

/** onSave wrapper: toast the result, return true when it worked (so the input resets). */
export const saver = (toast, fn) => (v) => { const r = fn(v); say(toast, r); return !r?.err }

export const PB = ({ p }) => <Badge tone={pTone(p)}>{p}</Badge>
