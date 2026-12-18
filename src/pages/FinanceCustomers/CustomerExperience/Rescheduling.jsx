import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, StatusBadge, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { rsCap, rsConfirm, rsDecline, rsRequests } from './services/cx.js'
import { fo } from '@/data/hub.js'
import { say, usePriv } from './components/shared.jsx'

/* ---------- Rescheduling ---------- */
export default function Rescheduling({ readOnly }) {
  useNetwork()
  const toast = useToast()
  const { by } = usePriv()
  const R = rsRequests().slice().reverse()
  return (
    <>
      <PageHead title="Customer rescheduling" sub="Customers move their delivery to another date and slot. Requests are checked against slot capacity before they are confirmed." />
      <Kpis items={[{ v: R.filter((r) => r.st === 'Pending').length, l: 'Waiting' }, { v: R.filter((r) => r.st === 'Confirmed').length, l: 'Confirmed' }, { v: R.filter((r) => r.st === 'Declined').length, l: 'Declined' }]} />
      <Card title="Requests">
        <Table empty cols={['Request', 'Shipment', 'New date', 'Slot', 'Capacity', 'Via', 'Status', '']}>
          {R.map((r) => {
            const o = fo(r.o)
            const c = rsCap(r)
            return (
              <tr key={r.id}>
                <Td className="font-mono">{r.id}</Td><Td><AwbLink o={o} /> <StatusBadge st={o.st} /></Td><Td>{fD(c.d)}</Td><Td>{r.s}</Td>
                <Td className={c.ok ? 'text-ok' : 'text-accent'}>{c.ok ? `${c.left} left` : 'Full'}</Td><Td>{r.via}</Td>
                <Td><Badge tone={r.st === 'Confirmed' ? 'g' : r.st === 'Declined' ? 'n' : 'y'}>{r.st}</Badge></Td>
                <Td>{r.st === 'Pending' && !readOnly && (c.ok ? <Button small variant="primary" onClick={() => say(toast, rsConfirm(r, by))}>Confirm</Button> : <Button small onClick={() => toast(rsDecline(r, by))}>Offer next slot</Button>)}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}
