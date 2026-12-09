import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { SLA_H } from '@/data/network.js'
import { rowsOf } from '@/pages/System/MasterData/services/masterData.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Card, Chip, Field, Grid, PageHead, Table, Td, useToast } from '@/components/ui'
import { CUT_L, SLA_CFG, escStages, setSla } from './services/admin.js'
import { EditVal, saver, useMe } from './components/shared.jsx'

/* ---------- SLA configuration ---------- */
export default function SlaConfig({ readOnly }) {
  const { orders } = useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const E = escStages(orders)
  const row = (l, L, tone) => <tr><Td>{l}</Td><Td num><Badge tone={tone}>{L.length}</Badge></Td><Td className="text-[13px]">{L.slice(0, 6).map((o) => <span key={o.id} className="mr-2"><AwbLink o={o} /></span>)}{L.length > 6 && `+${L.length - 6}`}</Td></tr>
  return (
    <>
      <PageHead title="SLA configuration" sub="Order cut-offs, the Delivez Now promise and escalation timing. Delivery promise hours per service are in the SLA master." />
      <Grid>
        <Card title="Cut-offs">
          <div className="grid gap-3">
            {Object.keys(SLA_CFG.cut).map((k) => <Field key={k} label={CUT_L[k]}><EditVal type="time" value={SLA_CFG.cut[k]} disabled={readOnly} onSave={saver(toast, (v) => setSla(k, v, by))} /></Field>)}
            <Field label="Delivez Now delivery promise (minutes)"><EditVal type="number" min={10} max={240} value={SLA_CFG.now} disabled={readOnly} onSave={saver(toast, (v) => setSla('now', v, by))} /></Field>
          </div>
        </Card>
        <Card title="Escalation">
          <div className="grid gap-3">
            <Field label="First escalation (hours before breach)"><EditVal type="number" min={1} max={24} value={SLA_CFG.esc1} disabled={readOnly} onSave={saver(toast, (v) => setSla('esc1', v, by))} /></Field>
            <Field label="Second escalation (hours before breach)"><EditVal type="number" min={0} max={23} value={SLA_CFG.esc2} disabled={readOnly} onSave={saver(toast, (v) => setSla('esc2', v, by))} /></Field>
          </div>
          <p className="mt-2 text-[13.5px] text-muted">Operating days come from the <Link className="font-semibold underline" to="/master-data/master-records">holiday calendar</Link> ({rowsOf('hol').length} dates).</p>
        </Card>
      </Grid>
      <Card title="Open shipments by escalation stage now">
        <Table cols={['Stage', 'Shipments#', 'Examples']}>
          {row('Breached', E.breached, 'r')}
          {row(`Second escalation (under ${SLA_CFG.esc2} h left)`, E.esc2, 'r')}
          {row(`First escalation (${SLA_CFG.esc2}–${SLA_CFG.esc1} h left)`, E.esc1, 'y')}
        </Table>
      </Card>
      <Card title="Delivery promise (hours)">
        <div className="flex flex-wrap gap-2">{Object.entries(SLA_H).map(([k, h]) => <Chip key={k}>{k} · {h} h</Chip>)}</div>
        <p className="mt-2 text-[13.5px] text-muted">Change these in the <Link className="font-semibold underline" to="/master-data/master-records">SLA master</Link>.</p>
      </Card>
    </>
  )
}
