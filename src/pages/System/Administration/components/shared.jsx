import { useState } from 'react'
import { useAuth } from '@/context/AuthContext.jsx'
import { Tabs, inputCls } from '@/components/ui'
import { pTone } from '../services/admin.js'

export const say = (toast, r) => (r?.err ? toast(r.err, true) : r?.msg && toast(r.msg))

export const useMe = () => {
  const u = useAuth()?.user
  return { by: u?.name ?? 'Unknown', role: u?.role, email: u?.email ?? '', id: u?.id }
}

/** Input that saves when the value is committed (blur or Enter), like a native change event. */
export function ChgInput({ value, onCommit, className = '', ...rest }) {
  const [v, setV] = useState(null)
  const cur = v ?? String(value ?? '')
  const commit = (x) => {
    if (x !== String(value ?? '')) onCommit(x)
    setV(null)
  }
  return <input className={`${inputCls} ${className}`} value={cur} onChange={(e) => setV(e.target.value)} onBlur={(e) => commit(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} {...rest} />
}

/** Settings form grid (artifact .frm): two columns of fields from small tablets up. */
export const Frm = ({ children }) => <div className="grid gap-x-3 sm:grid-cols-2">{children}</div>

/** On/off switch (artifact .sw). */
export const Sw = ({ on, disabled, onChange, label }) => (
  <label className={`relative inline-block h-[22px] w-[38px] ${disabled ? 'opacity-60' : 'cursor-pointer'}`}>
    <input type="checkbox" className="peer absolute size-0 opacity-0" aria-label={label} checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    <i className="absolute inset-0 rounded-full bg-[#bbb] transition peer-checked:bg-[#1a9c55] peer-focus-visible:ring-2 peer-focus-visible:ring-ink before:absolute before:left-[3px] before:top-[3px] before:size-4 before:rounded-full before:bg-white before:transition before:content-[''] peer-checked:before:translate-x-4" />
  </label>
)

// Presentation-state badge (artifact .pst); `dark` for the dark status panel.
const PST_C = { n: 'text-[#888]', y: 'bg-[rgba(255,204,0,.14)] text-[#b58900]', b: 'bg-[rgba(80,140,240,.12)] text-[#3b78d8]', g: 'bg-[rgba(40,180,100,.12)] text-[#1a9c55]', r: 'bg-[rgba(220,60,60,.1)] text-[#d33]', p: 'bg-[rgba(140,90,220,.12)] text-[#8a5cd6]' }
const PST_D = { n: 'text-[#888]', y: 'text-[#FFCC00]', b: 'text-[#8fb5ff]', g: 'text-[#5fd38d]', r: 'text-[#ff7a6b]', p: 'text-[#c3a6ff]' }
export const PB = ({ p, dark }) => {
  const t = pTone(p)
  return <span className={`inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-[12px] ${dark ? `bg-[#26272b] ${PST_D[t]}` : `bg-[rgba(0,0,0,.06)] ${PST_C[t]}`}`}>{p}</span>
}
export const PDOT = { n: 'bg-[#999]', y: 'bg-[#FFCC00]', b: 'bg-[#8fb5ff]', g: 'bg-[#5fd38d]', r: 'bg-[#ff7a6b]', p: 'bg-[#c3a6ff]' }

// Tab row shared by the system administration screens (artifact adTabs).
const ADS = [['organisation-settings', 'Organisation settings'], ['user-management', 'User management'], ['approval-policies', 'Approval policies'], ['custom-fields', 'Custom fields'], ['workflow-configuration', 'Workflow configuration'], ['sla-configuration', 'SLA configuration'], ['branding', 'Branding'], ['notification-settings', 'Notification settings'], ['feature-flags', 'Feature flags'], ['data-retention', 'Data retention'], ['system-health', 'System health'], ['backup-and-recovery', 'Backup and recovery'], ['localisation', 'Localisation']]
export const AdTabs = () => <Tabs items={ADS.map(([s, l]) => [`/administration/${s}`, l])} />
