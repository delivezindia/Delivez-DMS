import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, Empty, Grid, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { HO, RHOL, whGo } from './services/returns.js'
import { useRR } from './components/parts.jsx'

export default function WmsHandover({ readOnly }) {
  const { R, rtos } = useRR()
  const toast = useToast()
  const RR = R.filter((r) => ['Picked up', 'In transit to FC'].includes(r.st))
  const T = rtos.filter((o) => !HO[o.id] && !o.rtoRecv)
  const recR = R.filter((r) => ['Received at FC', 'Return closed'].includes(r.st))
  const recT = rtos.filter((o) => HO[o.id] || o.rtoRecv)

  return (
    <>
      <PageHead
        title={`${RR.length + T.length} items for WMS handover`}
        sub="Hand returned items to the fulfilment centre with a handover note; the WMS gets a GRN for each."
        actions={!readOnly && <Button variant="yellow" disabled={!RR.length && !T.length} onClick={() => toast(whGo(RR, T))}>Hand over all to FC</Button>}
      />
      <Card title="WMS receipts">
        {recR.length || recT.length ? (
          <Table cols={['Item', 'Warehouse receipt (GRN)', 'Return QC reference']}>
            {recR.map((r) => <tr key={r.id}><Td className="font-mono">{r.rawb}</Td><Td className="font-mono">GRN-R{r.id.slice(2)}</Td><Td className="font-mono">{r.qc2 ? `RQC-${r.id.slice(2)}` : 'Pending'}</Td></tr>)}
            {recT.map((o) => <tr key={o.id}><Td><AwbLink o={o} /></Td><Td className="font-mono">GRN-{o.awb.slice(-6)}</Td><Td>{o.rqc ? `RQC-${o.awb.slice(-6)}` : 'Pending'}</Td></tr>)}
          </Table>
        ) : <Empty>No receipts yet</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Receipt and QC references come back from the WMS.</p>
      </Card>
      <Grid>
        <Card title="Ready">
          {RR.length || T.length ? (
            <Table cols={['Item', 'Type', 'Return to', 'Condition']}>
              {RR.map((r) => <tr key={r.id}><Td className="font-mono">{r.rawb}</Td><Td>{r.type}</Td><Td>{FCS[r.fc].name}</Td><Td>{r.qcNote || 'QC passed at doorstep'}</Td></tr>)}
              {T.map((o) => <tr key={o.id}><Td><AwbLink o={o} /></Td><Td>RTO</Td><Td>{FCS[o.fc].name}</Td><Td>Sealed, undelivered</Td></tr>)}
            </Table>
          ) : <Empty>Nothing to hand over</Empty>}
        </Card>
        <Card title="Handover notes">
          {RHOL.length ? (
            <Table cols={['Note', 'When', 'Items#', 'To']}>
              {RHOL.slice().reverse().map((x) => <tr key={x.id}><Td className="font-mono">{x.id}</Td><Td className="whitespace-nowrap">{fT(x.t)}</Td><Td num>{x.n}</Td><Td>{x.to}</Td></tr>)}
            </Table>
          ) : <Empty>No handover notes yet</Empty>}
        </Card>
      </Grid>
    </>
  )
}
