import { useNetwork } from '@/hooks/useNetwork.js'
import { SLA_H } from '@/data/network.js'
import { inr } from '@/utils/format.js'
import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { CHN, OPTS, setOpt } from '@/pages/OrderToDelivery/ExceptionsNdr/services/exceptions.js'
import { Card, Field, Grid, PageHead, Table, Td, useToast } from '@/components/ui'
import { setRule, setSlaH } from './services/admin.js'
import { ChgInput, Frm, say } from './components/shared.jsx'

/* ---------- Rules (artifact ad-rules) ---------- */
// [key, label, input attributes]
const G = {
  Exceptions: [['maxAtt', 'Attempts before RTO', { min: 1, max: 5 }], ['respHrs', 'Customer reply window (h)', { min: 1 }]],
  Dispatch: [['maxDrops', 'Max drops per rider per day', { min: 1 }], ['codCap', 'COD cash cap per rider (₹)', { min: 0, step: 5000 }], ['gpsTol', 'POD GPS tolerance (km)', { min: 0.1, step: 0.1 }]],
  'Proof of delivery': [['photoCod', 'Photo needed for COD from (₹)', { min: 0, step: 500 }], ['sigVal', 'Signature needed from value (₹)', { min: 0, step: 1000 }]],
}
const CK = { Exceptions: ['autoRto', 'Move to RTO automatically after the last attempt'], 'Proof of delivery': ['otpAll', 'OTP required on every delivery'] }

export default function Rules({ readOnly }) {
  useNetwork()
  const toast = useToast()
  return (
    <>
      <PageHead title="Rules" sub="Business rules used across dispatch, exceptions and proof of delivery." />
      <Grid>
        {Object.entries(G).map(([g, L]) => (
          <Card key={g} title={g}>
            <Frm>
              {L.map(([k, l, x]) => <Field key={k} label={l}><ChgInput type="number" {...x} disabled={readOnly} value={RULE[k]} onCommit={(v) => say(toast, setRule(k, v))} /></Field>)}
            </Frm>
            {CK[g] && <label className="flex items-center gap-2 text-[14.5px]"><input type="checkbox" className="size-4" disabled={readOnly} checked={!!RULE[CK[g][0]]} onChange={(e) => say(toast, setRule(CK[g][0], e.target.checked))} /> <span>{CK[g][1]}</span></label>}
          </Card>
        ))}
        <Card title="Delivery SLAs (hours)">
          <Frm>
            {Object.keys(SLA_H).map((k) => <Field key={k} label={k}><ChgInput type="number" min={1} disabled={readOnly} value={SLA_H[k]} onCommit={(v) => say(toast, setSlaH(k, v))} /></Field>)}
          </Frm>
          <p className="text-[13.5px] text-muted">Applies to new orders.</p>
        </Card>
      </Grid>
      <Card title="Customer delivery options">
        <p className="mb-2.5 text-[13.5px] text-muted">Which options checkout and the failed-delivery link offer per business.</p>
        <Table cols={['Option', 'What the customer gets', 'Fee#', ...CHN]}>
          {OPTS.map((x, i) => (
            <tr key={x.k}>
              <Td><b>{x.k}</b></Td><Td>{x.d}</Td><Td num>{x.fee ? inr(x.fee) : 'Free'}</Td>
              {CHN.map((c, j) => <Td key={c}><input type="checkbox" className="size-4" disabled={readOnly} checked={!!x.c[j]} aria-label={`${x.k} for ${c}`} onChange={(e) => { setOpt(i, j, e.target.checked); toast('Delivery options saved') }} /></Td>)}
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
