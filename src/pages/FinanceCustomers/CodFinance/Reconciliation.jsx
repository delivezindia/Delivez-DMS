import { Badge, Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { DEP, finO, varDecide } from './services/finance.js'
import { RED, say, useFin } from './components/parts.jsx'

/* ---------- Reconciliation ---------- */
export default function Reconciliation({ readOnly }) {
  const { drs, orders, user } = useFin()
  const toast = useToast()
  const C = drs.filter((d) => d.st === 'Closed')
  const short = (d) => (d.cash || 0) < (d.cashExp || 0)
  const disc = C.filter(short)
  // Collection to bank: deposits are counted network-wide.
  const del = finO(orders).filter((o) => o.st === 'DEL' && o.pay === 'COD')
  const due = del.reduce((a, o) => a + o.cod, 0)
  const cash = del.filter((o) => o.pod?.pm === 'Cash').reduce((a, o) => a + o.cod, 0)
  const exp = C.reduce((a, d) => a + (d.cashExp || 0), 0)
  const hand = C.reduce((a, d) => a + (d.cash || 0), 0)
  const dep = DEP.reduce((a, x) => a + x.amt, 0)
  const cr = DEP.filter((x) => x.st === 'Credited').reduce((a, x) => a + x.amt, 0)
  return (
    <>
      <PageHead title={`${C.length - disc.length} of ${C.length} run sheets reconciled`} sub="Expected COD cash against what riders handed in and what reached the bank." />
      <Card title="Discrepancies for approval">
        {disc.length ? (
          <Table cols={['Run sheet', 'Rider', 'Expected#', 'Actual#', 'Discrepancy#', 'Decision', '']}>
            {disc.map((d) => (
              <tr key={d.id}>
                <Td className="font-mono">{d.id}</Td><Td>{d.rider}</Td><Td num>{inr(d.cashExp)}</Td><Td num>{inr(d.cash)}</Td><Td num className="text-accent">{inr(d.cashExp - d.cash)}</Td>
                <Td>{d.var ? <>{d.var.act}<br /><small className="text-muted">{d.var.by}</small></> : 'Pending'}</Td>
                <Td className="whitespace-nowrap">{!readOnly && !d.var && ['Recount', 'Recover from employee', 'Write off'].map((k) => <Button key={k} small className="mr-1" onClick={() => say(toast, varDecide(d, k, user))}>{k}</Button>)}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No cash discrepancies</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Write-offs need city operations or network admin approval.</p>
      </Card>
      <Card title="Collection to bank">
        <Table cols={['Stage', 'Amount#', 'Variance#']}>
          {[['COD due on delivered shipments', due, ''], ['Collected digitally (UPI, card)', due - cash, 'Settled by gateway'], ['Collected in cash', cash, ''], ['Cash expected on closed run sheets', exp, ''], ['Cash handed in by riders', hand, hand - exp], ['Deposited at bank', dep, dep - hand], ['Credited by bank', cr, cr - dep]].map(([l, a, v]) => (
            <tr key={l}><Td>{l}</Td><Td num>{inr(a)}</Td><Td num className={typeof v === 'number' && v < 0 ? 'text-accent' : ''}>{typeof v === 'number' ? `${v < 0 ? '−' : ''}${inr(Math.abs(v))}` : v}</Td></tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Negative variance at hand-in is a rider shortage. Between hand-in and bank it is cash still at the station or in transit to the bank.</p>
      </Card>
      <Card title="Reconciliation">
        <Table empty cols={['Run sheet', 'Rider', 'Expected#', 'Handed in#', 'Banked#', 'Variance#', 'Status']}>
          {C.map((d) => {
            const x = DEP.find((y) => y.drs.includes(d.id))
            const credited = x?.st === 'Credited'
            const bad = short(d)
            return (
              <tr key={d.id} className={bad ? RED : ''}>
                <Td className="font-mono">{d.id}</Td><Td>{d.rider}</Td><Td num>{inr(d.cashExp || 0)}</Td><Td num>{inr(d.cash || 0)}</Td><Td num>{x ? inr(credited ? d.cash : 0) : '—'}</Td>
                <Td num className={bad ? 'text-accent' : ''}>{inr((d.cash || 0) - (d.cashExp || 0))}</Td>
                <Td><Badge tone={bad ? 'r' : credited ? 'g' : 'y'}>{bad ? 'Short' : credited ? 'Matched & banked' : 'Matched, not banked'}</Badge></Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}
