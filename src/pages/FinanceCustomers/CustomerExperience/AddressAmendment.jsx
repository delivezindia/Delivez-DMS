import { fo } from '@/data/hub.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, LinkBtn, PageHead, StatusBadge, Table, Td, useToast } from '@/components/ui'
import { adApply, adReject, adRequests, adRule } from './services/cx.js'
import { RED, say, usePriv } from './components/shared.jsx'

/* ---------- Address correction ---------- */
export default function AddressAmendment({ readOnly }) {
  useNetwork()
  const { by, pvA } = usePriv()
  const toast = useToast()
  const Q = adRequests().slice().reverse()
  return (
    <>
      <PageHead title="Address correction" sub="Controlled address changes: allowed before dispatch within the same station, verified by customer OTP. Larger moves carry a reroute charge; changes on the run need a supervisor." />
      <Card title="Requests">
        <Table empty cols={['Request', 'Shipment', 'Current address', 'New address', 'Distance', 'Rule check', 'Status', '']}>
          {Q.map((q) => {
            const o = fo(q.o)
            const rule = adRule(o, q)
            const ok = rule === 'Within rules'
            return (
              <tr key={q.id} className={ok ? '' : RED}>
                <Td className="font-mono">{q.id}</Td><Td><AwbLink o={o} /> <StatusBadge st={o.st} /></Td><Td><small>{pvA(o)}</small></Td><Td><small>{q.na}</small></Td><Td>{q.km} km</Td>
                <Td><small>{rule}</small></Td>
                <Td><Badge tone={q.st === 'Applied' ? 'g' : q.st === 'Rejected' ? 'n' : 'y'}>{q.st}</Badge></Td>
                <Td className="whitespace-nowrap">{q.st === 'Pending' && !readOnly && <><Button small variant="primary" onClick={() => say(toast, adApply(q, by))}>{ok ? 'Apply' : 'Approve and apply'}</Button> <LinkBtn onClick={() => adReject(q, by)}>Reject</LinkBtn></>}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Every change is logged on the shipment and sent back to OMS.</p>
      </Card>
    </>
  )
}
