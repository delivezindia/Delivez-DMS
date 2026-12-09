import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT, inr } from '@/utils/format.js'
import { RC, RCFIX, rcFix, rcRun, recon } from './services/integrations.js'
import { say, useMe } from './components/shared.jsx'

/* ---------- Data reconciliation ---------- */
export default function DataReconciliation({ readOnly }) {
  const { orders } = useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const r = recon(orders)
  return (
    <>
      <PageHead title="Data reconciliation" sub="Shipment records compared across OMS, WMS, finance and DMS. Differences are listed for correction." actions={!readOnly && <Button variant="yellow" onClick={() => say(toast, rcRun(orders, by))}>Run reconciliation now</Button>} />
      <Kpis items={[{ v: r.M.filter((x) => x.kind === 'Status').length, l: 'Status not in OMS', tone: 'r' }, { v: r.M.filter((x) => x.kind === 'Weight').length, l: 'Weight differs', tone: 'y' }, { v: r.M.filter((x) => x.kind === 'COD').length, l: 'COD differs', tone: 'r' }]} />
      <Card title="Record counts">
        <Table cols={['Check', 'Other system#', 'DMS#', 'Result']}>
          {r.rows.map(([l, a, b]) => <tr key={l}><Td>{l}</Td><Td num>{/₹/.test(l) ? inr(a) : a}</Td><Td num>{/₹/.test(l) ? inr(b) : b}</Td><Td><Badge tone={a === b ? 'g' : 'r'}>{a === b ? 'Match' : 'Mismatch'}</Badge></Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Last run {fT(RC.at)} by {RC.by}{RC.n != null ? ` · ${RC.n} differences found` : ''}. OMS status comes from acknowledged messages; weights from WMS packing; COD from proof of delivery.</p>
      </Card>
      <Card title={`Differences · ${r.M.length}`}>
        {r.M.length ? (
          <Table cols={['Shipment', 'Type', 'Difference', '']}>
            {r.M.map((x) => (
              <tr key={x.k} className="bg-accent/5">
                <Td><AwbLink o={x.o} /></Td><Td>{x.kind}</Td><Td>{x.why}</Td>
                <Td>{x.kind === 'COD' ? <Link className="font-semibold underline" to="/cod-finance/reconciliation">COD reconciliation</Link> : !readOnly && <Button small onClick={() => say(toast, rcFix(x, by))}>{x.kind === 'Status' ? 'Resend status to OMS' : 'Push DMS value to OMS'}</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>Everything matches</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">DMS is the source of truth for delivery execution, OMS for commercial data. {Object.keys(RCFIX).length > 0 && `${Object.keys(RCFIX).length} weight corrections pushed so far.`}</p>
      </Card>
    </>
  )
}
