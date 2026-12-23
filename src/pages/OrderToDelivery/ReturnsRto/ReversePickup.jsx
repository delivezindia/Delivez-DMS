import { RIDERS } from '@/data/network.js'
import { Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { assignPickup, itemOf, pickedUp } from './services/returns.js'
import { RLink, selCls, useRR } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveReversePickup } from '@/pages/OrderToDelivery/LastMileDispatch/components/LiveReverse.jsx'

function SampleReversePickup({ readOnly }) {
  const { R, user } = useRR()
  const toast = useToast()
  const L = R.filter((r) => ['Pickup scheduled', 'Out for pickup'].includes(r.st))

  return (
    <>
      <PageHead title="Reverse pickup" sub="Item, pickup address, scheduled time and crew for each approved return." />
      <Card title="Pickups">
        {L.length ? (
          <Table cols={['Reverse ID', 'Item', 'Address', 'Scheduled', 'Crew', '']}>
            {L.map((r) => (
              <tr key={r.id}>
                <Td><RLink r={r} /></Td><Td><small>{itemOf(r)}</small></Td><Td><small>{r.addr}, {r.pin}</small></Td>
                <Td className="whitespace-nowrap">{fT(r.slot || r.t + 20 * 36e5)}</Td>
                <Td>{r.rider || (readOnly ? '' : (
                  <select className={selCls} value="" onChange={(e) => e.target.value && assignPickup(r, e.target.value)} aria-label="Crew">
                    <option value="">Assign</option>{(RIDERS[r.stn] || []).map((x) => <option key={x}>{x}</option>)}
                  </select>
                ))}</Td>
                <Td>{r.rider && !readOnly && <Button small variant="primary" onClick={() => { pickedUp(r, user.name); toast(`${r.rawb} collected`) }}>Collected</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No pickups scheduled</Empty>}
      </Card>
    </>
  )
}

// api mode: the same screen on live returns (step G)
export default function ReversePickup(props) {
  return USE_API ? <LiveReversePickup {...props} /> : <SampleReversePickup {...props} />
}
