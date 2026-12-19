import { useNetwork } from '@/hooks/useNetwork.js'
import { CFG } from '@/data/admin.js'
import { SLA_H } from '@/data/network.js'
import { Card, Field, Grid, PageHead, inputCls, useToast } from '@/components/ui'
import { setCfg } from './services/admin.js'
import { ChgInput, Frm, say } from './components/shared.jsx'

/* ---------- Configurations (artifact ad-cfg) ---------- */
export default function Configurations({ readOnly }) {
  useNetwork()
  const toast = useToast()
  const save = (k) => (v) => say(toast, setCfg(k, v))
  const f = (k, l, type = 'text') => <Field key={k} label={l}><ChgInput type={type} disabled={readOnly} value={CFG[k]} onCommit={save(k)} /></Field>
  const s = (k, l, o) => <Field key={k} label={l}><select className={inputCls} disabled={readOnly} value={String(CFG[k])} onChange={(e) => save(k)(e.target.value)}>{o.map((v) => <option key={v}>{v}</option>)}</select></Field>
  return (
    <>
      <PageHead title="Configurations" sub="System-wide settings." />
      <Grid>
        <Card title="Company">
          <Frm>
            {f('company', 'Legal name')}
            {f('support', 'Support phone')}
            {s('tz', 'Time zone', ['Asia/Kolkata'])}
            {s('cur', 'Currency', ['INR (₹)'])}
            {s('lang', 'Default language', ['English', 'Hindi', 'Kannada', 'Tamil', 'Telugu', 'Marathi', 'Bengali'])}
          </Frm>
        </Card>
        <Card title="Shipments & documents">
          <Frm>
            {f('awb', 'AWB prefix')}
            {s('label', 'Label stock', ['4 × 6 inch thermal', 'A6', 'A4 (2 per page)'])}
            {s('otpLen', 'OTP length', ['4', '6'])}
            {s('defSvc', 'Default service', Object.keys(SLA_H))}
            {f('drsClose', 'Auto-close run sheets at', 'time')}
            {f('retain', 'Keep tracking data (days)', 'number')}
          </Frm>
          <p className="text-[13.5px] text-muted">AWB prefix applies to new AWBs.</p>
        </Card>
      </Grid>
    </>
  )
}
