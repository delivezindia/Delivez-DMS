import { useNetwork } from '@/hooks/useNetwork.js'
import { LOC } from '@/utils/format.js'
import { Card, Field, PageHead, inputCls } from '@/components/ui'
import { LOC_F, locPreview, setLoc } from './services/admin.js'
import { AdTabs, Frm } from './components/shared.jsx'

/* ---------- Localisation (artifact ad-loc) ---------- */
export default function Localisation({ readOnly }) {
  useNetwork()
  return (
    <>
      <AdTabs />
      <PageHead title="Localisation" sub="Language, currency, time zone and display formats." />
      <Card title="Settings">
        <Frm>
          {LOC_F.map(([k, l, o]) => <Field key={k} label={l}><select className={inputCls} disabled={readOnly} value={LOC[k]} onChange={(e) => setLoc(k, e.target.value)}>{o.map((x) => <option key={x}>{x}</option>)}</select></Field>)}
        </Frm>
        <p className="text-[13.5px] text-muted">{locPreview()}</p>
      </Card>
    </>
  )
}
