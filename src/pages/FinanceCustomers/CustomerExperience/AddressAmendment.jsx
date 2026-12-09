import { fo } from '@/data/hub.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Kpis, PageHead, StatusBadge, Table, Td, useToast } from '@/components/ui'
import { adApply, adReject, adRequests, adRule } from './services/cx.js'
import { say } from './components/shared.jsx'

/* ---------- Address amendment ---------- */
export default function AddressAmendment({ readOnly }) {
  useNetwork()
  const { user } = useAuth()
  const toast = useToast()
  const Q = adRequests()
  return (
    <>
      <PageHead title="Address amendment" sub="Customer requests to change the delivery address, checked against rules: OTP verification, distance from the original address and whether the shipment is already out for delivery." />
      <Kpis items={[{ v: Q.filter((q) => q.st === 'Pending').length, l: 'Waiting' }, { v: Q.filter((q) => q.st === 'Applied').length, l: 'Applied' }, { v: Q.filter((q) => q.st === 'Rejected').length, l: 'Rejected' }]} />
      <Card title="Requests">
        <Table cols={['Request', 'Shipment', 'Current address', 'New address', 'Distance', 'OTP', 'Rule check', 'Status', '']}>
          {Q.map((q) => {
            const o = fo(q.o)
            const rule = adRule(o, q)
            const ok = rule === 'Within rules'
            return (
              <tr key={q.id}>
                <Td className="font-mono">{q.id}</Td><Td><AwbLink o={o} /> <StatusBadge st={o.st} /></Td><Td className="text-[13.5px]">{q.st === 'Applied' ? <span className="text-muted">Replaced</span> : o.addr}</Td><Td className="text-[13.5px]">{q.na}</Td><Td>{q.km} km</Td>
                <Td>{q.otp ? <Badge tone="g">Verified</Badge> : <Badge tone="r">Not verified</Badge>}</Td>
                <Td className={`text-[13.5px] ${ok ? 'text-ok' : 'font-semibold text-warn'}`}>{rule}</Td>
                <Td><Badge tone={q.st === 'Applied' ? 'g' : q.st === 'Rejected' ? 'n' : 'y'}>{q.st}</Badge></Td>
                <Td className="whitespace-nowrap">{q.st === 'Pending' && !readOnly && <><Button small variant="primary" onClick={() => say(toast, adApply(q, user))}>{o.st === 'OFD' ? 'Approve and apply' : 'Apply'}</Button> <Button small variant="red" onClick={() => { adReject(q); toast('Rejected · customer informed') }}>Reject</Button></>}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">A change is applied only after the customer verifies an OTP. Out-for-delivery changes need a supervisor and the rider is notified. More than 2 km away adds a ₹49 reroute charge.</p>
      </Card>
    </>
  )
}
