import { useStoreVersion } from '@/data/store.js'
import { Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { LMS, SLOTS, lm, slotOk } from './services/local.js'
import { St, say } from './components/shared.jsx'

export default function DeliveryScheduling({ readOnly }) {
  useStoreVersion()
  const toast = useToast()
  const L = LMS.filter((x) => ['Picked', 'Consolidated', 'Out for delivery'].includes(x.st))
  return (
    <>
      <PageHead title="Delivery scheduling" sub="Buyer operating hours and delivery appointments." />
      <Card title="Deliveries">
        {L.length ? (
          <Table cols={['Shipment', 'Buyer', 'Operating hours', 'Appointment', '']}>
            {L.map((x) => (
              <tr key={x.id}>
                <Td className="font-mono">{x.id}<br /><St s={x.st} /></Td><Td>{x.buyer}</Td><Td>{x.hrs}</Td>
                <Td>
                  <select className="min-h-9 rounded-lg border-[1.5px] border-line bg-white px-2 text-[14px]" disabled={readOnly || x.st === 'Out for delivery'} value={x.appt} onChange={(e) => lm.appt(x, e.target.value)} aria-label={`Appointment for ${x.id}`}>
                    <option value="">Not booked</option>{SLOTS.map((s) => <option key={s} value={s} disabled={!slotOk(x, s)}>{s}</option>)}
                  </select>
                </Td>
                <Td>{x.appt && x.st !== 'Out for delivery' && !readOnly && <Button small variant="primary" onClick={() => say(toast, lm.out(x))}>Send out</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>Nothing to schedule</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Slots outside the buyer’s hours cannot be booked.</p>
      </Card>
    </>
  )
}
