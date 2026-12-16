import { useState } from 'react'
import { Badge, Button, Card, Empty, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { GOB, go } from './services/go.js'
import { BookingSel, useGo } from './components/parts.jsx'
import { say } from './components/shared.jsx'

/* ---------- Additional charges ---------- */
export default function AdditionalCharges({ readOnly }) {
  const { b, user } = useGo()
  const toast = useToast()
  const [n, setN] = useState(2)
  go.syncDistance()
  const rows = GOB.flatMap((x) => x.chg.map((c, i) => ({ b: x, c, i })))
  return (
    <>
      <PageHead title="Additional charges" sub="Waiting, extra distance and loading adjustments, each approved before they go on the invoice." />
      <Card title="Charges">
        {rows.length ? (
          <Table cols={['Booking', 'Charge', 'Reason', 'Amount#', 'Status', '']}>
            {rows.map(({ b: x, c, i }) => (
              <tr key={x.id + i}>
                <Td className="font-mono">{x.id}</Td><Td>{c.k}</Td><Td>{c.d}</Td><Td num>{inr(c.amt)}</Td>
                <Td><Badge tone={c.st === 'Approved' ? 'g' : c.st === 'Rejected' ? 'r' : 'y'}>{c.st}</Badge>{c.by && <><br /><small className="text-muted">{c.by}</small></>}</Td>
                <Td className="whitespace-nowrap">{c.st === 'Pending' && !readOnly && <><Button small variant="primary" onClick={() => say(toast, go.decide(x, i, 'Approved', user))}>Approve</Button> <Button small onClick={() => say(toast, go.decide(x, i, 'Rejected', user))}>Reject</Button></>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No additional charges</Empty>}
      </Card>
      {!readOnly && (
        <Card title="Add a loading adjustment">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-[13px] text-muted">Booking<BookingSel b={b} plain /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Labour (helpers × hours)<input type="number" min="1" className={`${inputCls} w-32`} value={n} onChange={(e) => setN(e.target.value)} /></label>
            <Button onClick={() => say(toast, go.loadCharge(b, n))}>Add loading charge</Button>
          </div>
        </Card>
      )}
    </>
  )
}
