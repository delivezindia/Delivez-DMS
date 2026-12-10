import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { SLA_H } from '@/data/network.js'
import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { Card, Field, Grid, PageHead, Table, Td, useToast } from '@/components/ui'
import { RULES, setAutoRto, setRule } from './services/admin.js'
import { EditVal, saver, say, useMe } from './components/shared.jsx'

/* ---------- Rules ---------- */
export default function Rules({ readOnly }) {
  useNetwork()
  const { by } = useMe()
  const toast = useToast()
  return (
    <>
      <PageHead title="Rules" sub="Business rules used across dispatch, exceptions, proof of delivery and security. Each value is read live by the screens listed beside it." />
      <Grid cols="masonry">
        {RULES.map(([g, L]) => (
          <Card key={g} title={g}>
            <div className="grid gap-3">
              {L.map(([k, S, l, min, max, step, use]) => (
                <Field key={k} label={l}>
                  <EditVal type="number" min={min} max={max} step={step} value={S[k]} disabled={readOnly} onSave={saver(toast, (v) => setRule(k, v, by))} />
                  <small className="text-muted">Used by {use} · allowed {min}–{max}</small>
                </Field>
              ))}
              {g === 'Exceptions' && (
                <label className="flex items-center gap-2 text-[14.5px]"><input type="checkbox" disabled={readOnly} checked={!!RULE.autoRto} onChange={(e) => say(toast, setAutoRto(e.target.checked, by))} /> Move to return to origin automatically after the last attempt</label>
              )}
            </div>
          </Card>
        ))}
        <Card title="Delivery promise (hours)">
          <Table cols={['Service', 'Hours#']}>
            {Object.entries(SLA_H).map(([k, h]) => <tr key={k}><Td>{k}</Td><Td num>{h}</Td></tr>)}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">Owned by the <Link className="font-semibold underline" to="/master-data/master-records">SLA master</Link>, where changes go through maker-checker. Applies to new orders.</p>
        </Card>
      </Grid>
    </>
  )
}
