import { Link } from 'react-router-dom'
import { USE_API } from '@/config/env.js'
import { LivePendingAllocation } from './components/LiveDispatch.jsx'
import { STATIONS } from '@/config/scope.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { ServiceChips } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { allocate1, apprWhy, dapNew, rLoad, sortCode, sugR } from './services/dispatch.js'
import { useDsp } from './components/parts.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function PendingAllocation(props) {
  return USE_API ? <LivePendingAllocation {...props} /> : <SamplePendingAllocation {...props} />
}

function SamplePendingAllocation({ readOnly }) {
  const { orders } = useDsp()
  const { user } = useAuth()
  const toast = useToast()
  const L = orders.filter((o) => o.st === 'DS')
  const rtd = orders.filter((o) => o.st === 'RTD').length
  const al = (o) => {
    const r = sugR(o.stn)
    if (apprWhy([o]).length) {
      const id = dapNew([o], r, 'Pending allocation', user?.name ?? 'Dispatcher')
      return toast(`${o.awb} needs approval · ${id}`)
    }
    toast(`${o.awb} → ${r} (${allocate1(o, r)})`)
  }

  return (
    <>
      <PageHead
        title={`${L.length} shipments waiting for a rider`}
        sub="Shipments sorted at delivery stations and not yet on a run sheet, with the least-loaded rider suggested."
        actions={<Link to="/lastmile-dispatch/auto-dispatch" className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-brand px-3.5 font-semibold">Auto-dispatch all</Link>}
      />
      {rtd > 0 && <p className="mb-3 text-[14px] text-muted">{rtd} more shipments have AWBs but are not yet manifested. <Link to="/outbound-dispatch/dispatch-planning" className="font-semibold text-info">Batch dispatch</Link></p>}
      <Card title="Pending allocation">
          <Table empty cols={['Shipment', 'Station', 'Bay', 'Service', 'Waiting', 'Suggested rider', '']}>
            {L.map((o) => {
              const h = Math.round((Date.now() - o.ev.at(-1).t) / 36e5)
              const r = sugR(o.stn)
              return (
                <tr key={o.id}>
                  <Td><AwbLink o={o} /><br /><small className="text-muted">{o.cust}</small></Td>
                  <Td>{STATIONS[o.stn].name}</Td>
                  <Td className="font-mono">{sortCode(o).split('· ')[2]}</Td>
                  <Td><ServiceChips o={o} /></Td>
                  <Td className={h > 6 ? 'font-semibold text-accent' : ''}>{h} h</Td>
                  <Td>{r} <small>({rLoad(r, o.stn)} out)</small></Td>
                  <Td>{!readOnly && !o.dapp && <Button small variant="primary" onClick={() => al(o)}>Allocate</Button>}</Td>
                </tr>
              )
            })}
          </Table>
      </Card>
    </>
  )
}
