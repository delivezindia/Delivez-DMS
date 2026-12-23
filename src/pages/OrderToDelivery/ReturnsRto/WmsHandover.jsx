import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { RHOL, rtoIn, whGo } from './services/returns.js'
import { RLink, Sub, useRR } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveWmsHandover } from './components/LiveRto.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function WmsHandover(props) {
  return USE_API ? <LiveWmsHandover {...props} /> : <SampleWmsHandover {...props} />
}

function SampleWmsHandover({ readOnly }) {
  const { R, rtos } = useRR()
  const toast = useToast()
  const RR = R.filter((r) => ['Picked up', 'In transit to FC'].includes(r.st))
  const T = rtos.filter((o) => !rtoIn(o))
  const recR = R.filter((r) => ['Received at FC', 'Return closed'].includes(r.st))
  const recT = rtos.filter(rtoIn)
  const rqc = (r) => (r.qc2 || r.st === 'Return closed' ? `RQC-${r.id.slice(2)}` : 'Pending')

  return (
    <>
      <PageHead
        title={`${RR.length + T.length} items for WMS handover`}
        sub="Hand returned items to the fulfilment centre with a handover note; the WMS gets a GRN for each."
        actions={!readOnly && <Button variant="yellow" disabled={!RR.length && !T.length} onClick={() => toast(whGo(RR, T))}>Hand over all to FC</Button>}
      />
      <Card title="WMS receipts">
        <Sub>Receipt and QC references come back from the WMS.</Sub>
        <Table empty cols={['Item', 'Warehouse receipt (GRN)', 'Return QC reference']}>
          {recR.map((r) => <tr key={r.id}><Td><RLink r={r} /></Td><Td className="font-mono">GRN-R{r.id.slice(2)}</Td><Td className="font-mono">{rqc(r)}</Td></tr>)}
          {recT.map((o) => <tr key={o.id}><Td><span className="font-mono">R{o.awb}</span></Td><Td className="font-mono">GRN-{o.awb.slice(-6)}</Td><Td className="font-mono">{o.rqc ? `RQC-${o.awb.slice(-6)}` : 'Pending'}</Td></tr>)}
        </Table>
      </Card>
      <Card title="Ready">
        <Table empty cols={['Item', 'Type', 'Return to', 'Condition']}>
          {RR.map((r) => <tr key={r.id}><Td className="font-mono">{r.rawb}</Td><Td>{r.type}</Td><Td>{FCS[r.fc].name}</Td><Td>{r.qcNote || 'QC passed at doorstep'}</Td></tr>)}
          {T.map((o) => <tr key={o.id}><Td><AwbLink o={o} /></Td><Td>RTO</Td><Td>{FCS[o.fc].name}</Td><Td>Sealed, undelivered</Td></tr>)}
        </Table>
      </Card>
      <Card title="Handover notes">
        <Table empty cols={['Note', 'When', 'Items#', 'To']}>
          {RHOL.slice().reverse().map((x) => <tr key={x.id}><Td className="font-mono">{x.id}</Td><Td className="whitespace-nowrap">{fT(x.t)}</Td><Td num>{x.n}</Td><Td>{x.to}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
