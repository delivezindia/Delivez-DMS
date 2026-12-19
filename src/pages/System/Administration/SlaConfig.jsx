import { useNavigate } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { MD_UI } from '@/pages/System/MasterData/services/masterData.js'
import { Card, Field, Grid, PageHead, useToast } from '@/components/ui'
import { SLA_CFG, SLA_CUT, setSla } from './services/admin.js'
import { AdTabs, ChgInput, Frm, say } from './components/shared.jsx'

/* ---------- SLA configuration (artifact ad-sla) ---------- */
export default function SlaConfig({ readOnly }) {
  useNetwork()
  const toast = useToast()
  const nav = useNavigate()
  const save = (k) => (v) => say(toast, setSla(k, v))
  return (
    <>
      <AdTabs />
      <PageHead title="SLA configuration" sub="Order cut-offs, the operating calendar and escalation timing." />
      <Grid>
        <Card title="Cut-offs">
          <Frm>
            {SLA_CUT.map(([k, l]) => <Field key={k} label={l}><ChgInput disabled={readOnly} value={SLA_CFG[k]} onCommit={save(k)} /></Field>)}
          </Frm>
        </Card>
        <Card title="Escalation">
          <Frm>
            <Field label="First escalation (hours before breach)"><ChgInput type="number" min={0} disabled={readOnly} value={SLA_CFG.esc1} onCommit={save('esc1')} /></Field>
            <Field label="Second escalation (hours before breach)"><ChgInput type="number" min={0} disabled={readOnly} value={SLA_CFG.esc2} onCommit={save('esc2')} /></Field>
          </Frm>
          <p className="text-[13.5px] text-muted">Operating days come from the <button type="button" className="font-semibold text-ink underline" onClick={() => { MD_UI.k = 'hol'; MD_UI.q = ''; nav('/master-data/master-records') }}>holiday calendar</button>.</p>
        </Card>
      </Grid>
    </>
  )
}
