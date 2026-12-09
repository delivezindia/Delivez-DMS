import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, StatusBadge, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { rsConfirm, rsDecline, rsRequests, slotLeft } from './services/cx.js'
import { fo } from '@/data/hub.js'

const say = (toast, r) => (typeof r === 'string' ? toast(r) : r?.err ? toast(r.err, true) : r?.msg && toast(r.msg))

/* ---------- Rescheduling ---------- */
export default function Rescheduling({ readOnly }) {
  useNetwork()
  const toast = useToast()
  const R = rsRequests()
  return (
    <>
      <PageHead title="Customer rescheduling" sub="Customers move their delivery to another date and slot. Requests are checked against slot capacity before they are confirmed." />
      <Kpis items={[{ v: R.filter((r) => r.st === 'Pending').length, l: 'Waiting' }, { v: R.filter((r) => r.st === 'Confirmed').length, l: 'Confirmed' }, { v: R.filter((r) => r.st === 'Declined').length, l: 'Declined' }]} />
      <Card title="Requests">
        <Table cols={['Request', 'Shipment', 'New date', 'Slot', 'Capacity', 'Via', 'Status', '']}>
          {R.map((r) => {
            const o = fo(r.o)
            const left = slotLeft(o, r.s)
            return (
              <tr key={r.id}>
                <Td className="font-mono">{r.id}</Td><Td><AwbLink o={o} /> <StatusBadge st={o.st} /></Td><Td>{fD(r.d)}</Td><Td>{r.s}</Td>
                <Td className={left > 0 ? 'text-ok' : 'font-semibold text-accent'}>{left > 0 ? `${left} left` : 'Full'}</Td><Td>{r.via}</Td>
                <Td><Badge tone={r.st === 'Confirmed' ? 'g' : r.st === 'Declined' ? 'n' : 'y'}>{r.st}</Badge></Td>
                <Td>{r.st === 'Pending' && !readOnly && (left > 0 ? <Button small variant="primary" onClick={() => say(toast, rsConfirm(r))}>Confirm</Button> : <Button small onClick={() => toast(rsDecline(r))}>Offer next slot</Button>)}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Capacity uses the slot limits in Delivery management › Slot management. A rescheduled shipment that was out for delivery returns to the station queue.</p>
      </Card>
    </>
  )
}
