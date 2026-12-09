import { useNetwork } from '@/hooks/useNetwork.js'
import { CFG } from '@/data/admin.js'
import { SLA_H } from '@/data/network.js'
import { Card, Field, Grid, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { CFG_F, nextAwb, setCfg } from './services/admin.js'
import { EditVal, saver, say, useMe } from './components/shared.jsx'

/* ---------- Configurations ---------- */
export default function Configurations({ readOnly }) {
  useNetwork()
  const { by } = useMe()
  const toast = useToast()
  return (
    <>
      <PageHead title="Configurations" sub="System-wide settings. Language, date and number formats are in Localisation." />
      <Grid>
        <Card title="Company and shipments">
          <div className="grid gap-3">
            {CFG_F.map(([k, l]) => (
              <Field key={k} label={l}>
                {k === 'defSvc' ? (
                  <select className={inputCls} disabled={readOnly} value={CFG.defSvc} onChange={(e) => say(toast, setCfg(k, e.target.value, by))}>{Object.keys(SLA_H).map((s) => <option key={s}>{s}</option>)}</select>
                ) : (
                  <EditVal width="w-full" value={CFG[k]} disabled={readOnly} onSave={saver(toast, (v) => setCfg(k, v, by))} />
                )}
              </Field>
            ))}
          </div>
        </Card>
        <Card title="Where these apply">
          <Table cols={['Setting', 'Effect now']}>
            <tr><Td>AWB prefix</Td><Td>Next AWB generated in Delivery management: <b className="font-mono">{nextAwb()}</b>. Existing AWBs keep their number.</Td></tr>
            <tr><Td>Default service</Td><Td>Bulk upload rows with no service are booked as <b>{CFG.defSvc}</b> ({SLA_H[CFG.defSvc]} h promise).</Td></tr>
            <tr><Td>Legal name, support phone</Td><Td>Shown on labels and customer messages.</Td></tr>
          </Table>
        </Card>
      </Grid>
    </>
  )
}
