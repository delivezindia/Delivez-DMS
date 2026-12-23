import { STATIONS } from '@/config/scope.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { RULE, allocate1, sugR } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { StatusBadge } from '@/components/ui/Badge.jsx'
import { Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { USE_API } from '@/config/env.js'
import { LiveReattempts } from './components/LiveNdr.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function Reattempts(props) {
  return USE_API ? <LiveReattempts {...props} /> : <SampleReattempts {...props} />
}

function SampleReattempts({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const L = orders.filter((o) => o.att > 0 && ['DS', 'OFD', 'HOLD'].includes(o.st))
  const add = (o, r) => toast(`${o.awb} → ${r} (${allocate1(o, r)})`)

  return (
    <>
      <PageHead title={`${L.length} re-attempts`} sub="Shipments that failed once and are back in the queue, with the customer’s new slot where given." />
      <Card title="Re-attempts">
        <Table empty cols={['Shipment', 'Attempt', 'Last failure', 'New slot', 'Station', 'Status', '']}>
          {L.map((o) => {
            const r = sugR(o.stn)
            return (
              <tr key={o.id}>
                <Td><AwbLink o={o} /><br /><small className="text-muted">{o.cust}</small></Td>
                <Td>{o.att + 1} of {RULE.maxAtt}</Td><Td>{o.ndr ? o.ndr.r : ''}</Td><Td>{o.slot || 'Next run'}</Td><Td>{STATIONS[o.stn].name}</Td>
                <Td><StatusBadge st={o.st} /></Td>
                <Td>{o.st === 'DS' && !readOnly && <Button small variant="primary" onClick={() => add(o, r)}>Add to {r}</Button>}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}
