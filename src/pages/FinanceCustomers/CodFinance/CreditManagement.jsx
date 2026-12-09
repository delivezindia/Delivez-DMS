import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { ACCTS, acct, credit } from './services/finance.js'
import { Bar, say, useFin } from './components/parts.jsx'

/* ---------- Credit management ---------- */
export default function CreditManagement({ readOnly }) {
  const { orders, user } = useFin()
  const toast = useToast()
  const A = ACCTS().map(([n, ty]) => ({ ...acct(n, orders), ty })).sort((a, b) => b.u - a.u)
  return (
    <>
      <PageHead title="Credit management" sub="Credit limits and outstanding for enterprise accounts. Accounts over their limit or more than 60 days overdue go on hold, and new credit orders from them fail validation." />
      <Kpis items={[{ v: A.filter((a) => a.hold).length, l: 'On hold', tone: 'r' }, { v: A.filter((a) => !a.hold && a.u > 0.85).length, l: 'Near limit' }, { v: inr(A.reduce((s, a) => s + a.out, 0)), l: 'Total outstanding' }, { v: A.filter((a) => a.req).length, l: 'Limit requests' }]} />
      <Card title="Accounts">
        <Table cols={['Account', 'Type', 'Limit#', 'Outstanding#', 'Utilisation', 'Overdue', 'Status', '']}>
          {A.map((a) => (
            <tr key={a.n} className={a.hold ? '[&>td]:bg-[#fdeff0]' : ''}>
              <Td><b>{a.n}</b><br /><small className="text-muted">opening {inr(a.open)} · invoiced {inr(a.inv)} · unbilled {inr(a.unb)}</small></Td>
              <Td>{a.ty}</Td><Td num>{inr(a.lim)}</Td><Td num>{inr(a.out)}</Td><Td><Bar p={a.u * 100} warn={a.u > 1} /></Td>
              <Td className={a.od > 60 ? 'font-semibold text-accent' : a.od > 30 ? 'font-semibold text-[#b06000]' : ''}>{a.od} days</Td>
              <Td><Badge tone={a.hold ? 'r' : a.u > 0.85 ? 'y' : 'g'}>{a.hold ? 'On hold' : a.u > 0.85 ? 'Near limit' : 'Active'}</Badge>{a.req ? <><br /><small className="text-muted">Limit raise to {inr(a.req)} pending</small></> : null}</Td>
              <Td>{!readOnly && (
                <div className="flex flex-col items-start gap-1">
                  <Button small onClick={() => toast(credit.pay(a))}>Record payment</Button>
                  {a.req ? <Button small variant="primary" onClick={() => say(toast, credit.approve(a, user))}>Approve limit</Button> : <Button small onClick={() => toast(credit.request(a))}>Request higher limit</Button>}
                  {a.hold && <Button small variant="red" onClick={() => say(toast, credit.release(a, user))}>Release hold</Button>}
                </div>
              )}</Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">A B2B account on hold fails the Payment check in Delivery lifecycle validation.</p>
      </Card>
    </>
  )
}
