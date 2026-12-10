import { useNetwork } from '@/hooks/useNetwork.js'
import { LOC } from '@/utils/format.js'
import { Card, Field, Grid, PageHead, inputCls, useToast } from '@/components/ui'
import { LOC_F, LOC_FIXED, locPreview, setLoc } from './services/admin.js'
import { say, useMe } from './components/shared.jsx'

/* ---------- Localisation ---------- */
export default function Localisation({ readOnly }) {
  useNetwork()
  const { by } = useMe()
  const toast = useToast()
  return (
    <>
      <PageHead title="Localisation" sub="Language and display formats. Date and number formats apply across every screen at once." />
      <Grid>
        <Card title="Settings">
          <div className="grid gap-3">
            {LOC_F.map(([k, l, o]) => <Field key={k} label={l}><select className={inputCls} disabled={readOnly} value={LOC[k]} onChange={(e) => say(toast, setLoc(k, e.target.value, by))}>{o.map((x) => <option key={x}>{x}</option>)}</select></Field>)}
            {LOC_FIXED.map(([l, v]) => <Field key={l} label={l}><input className={inputCls} disabled value={v} /></Field>)}
          </div>
        </Card>
        <Card title="Preview" sticky>
          <p className="font-mono text-lg">{locPreview()}</p>
          <p className="mt-2 text-[13.5px] text-muted">Dates use the chosen format; amounts use the chosen digit grouping. Pilot languages translate customer messages only; screens stay in English.</p>
        </Card>
      </Grid>
    </>
  )
}
