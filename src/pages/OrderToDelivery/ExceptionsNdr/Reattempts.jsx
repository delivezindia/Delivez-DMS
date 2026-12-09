import { STATIONS } from '@/config/scope.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { useNetwork } from '@/hooks/useNetwork.js'
import { RULE, allocate1, apprWhy, dapNew, sugR } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { StatusBadge } from '@/components/ui/Badge.jsx'
import { Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'

export default function Reattempts({ readOnly }) {
  const { orders } = useNetwork()
  const { user } = useAuth()
  const toast = useToast()
  const L = orders.filter((o) => o.att > 0 && ['DS', 'OFD', 'HOLD'].includes(o.st))
  const add = (o, r) => {
    if (apprWhy([o]).length) {
      const id = dapNew([o], r, 'Pending allocation', user?.name ?? 'Dispatcher')
      return toast(`${o.awb} needs approval · ${id}`)
    }
    toast(`${o.awb} → ${r} (${allocate1(o, r)})`)
  }

  return (
    <>
      <PageHead title={`${L.length} re-attempts`} sub="Shipments that failed once and are back in the queue, with the customer’s new slot where given." />
      <Card title="Re-attempts">
        {L.length ? (
          <Table cols={['Shipment', 'Attempt', 'Last failure', 'New slot', 'Station', 'Status', '']}>
            {L.map((o) => {
              const r = sugR(o.stn)
              return (
                <tr key={o.id}>
                  <Td><AwbLink o={o} /><br /><small className="text-muted">{o.cust}</small></Td>
                  <Td>{o.att + 1} of {RULE.maxAtt}</Td><Td>{o.ndr?.r ?? '—'}</Td><Td>{o.slot || 'Next run'}</Td><Td>{STATIONS[o.stn].name}</Td>
                  <Td><StatusBadge st={o.st} /></Td>
                  <Td>{o.st === 'DS' && !o.dapp && !o.hold && !readOnly && <Button small variant="primary" onClick={() => add(o, r)}>Add to {r}</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No re-attempts in the queue</Empty>}
      </Card>
    </>
  )
}
