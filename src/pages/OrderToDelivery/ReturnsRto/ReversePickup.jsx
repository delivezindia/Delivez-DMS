import { RIDERS } from '@/data/network.js'
import { Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { assignPickup, itemOf, pickedUp } from './services/returns.js'
import { RLink, selCls, useRR } from './components/parts.jsx'

export default function ReversePickup({ readOnly }) {
  const { R } = useRR()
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
                <Td><RLink r={r} /></Td><Td>{itemOf(r)}</Td><Td className="text-[13.5px]">{r.addr}, {r.pin}</Td>
                <Td className="whitespace-nowrap">{fT(r.slot || r.t + 20 * 36e5)}</Td>
                <Td>{r.rider || (readOnly ? '—' : (
                  <select className={selCls} value="" onChange={(e) => assignPickup(r, e.target.value)} aria-label={`Assign crew to ${r.rawb}`}>
                    <option value="">Assign</option>{RIDERS[r.stn].map((x) => <option key={x}>{x}</option>)}
                  </select>
                ))}</Td>
                <Td>{r.rider && !readOnly && <Button small variant="primary" onClick={() => { pickedUp(r); toast(`${r.rawb} collected`) }}>Collected</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No pickups scheduled</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">For pickups with a doorstep QC checklist, use Returns and exchanges.</p>
      </Card>
    </>
  )
}
