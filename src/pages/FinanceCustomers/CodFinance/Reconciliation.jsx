import { Badge, Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { DEP, codPaid, runsIn, varDecide } from './services/finance.js'
import { Money, say, useFin } from './components/parts.jsx'

/* ---------- Reconciliation ---------- */
export default function Reconciliation({ readOnly }) {
  const { stations, orders, user } = useFin()
  const toast = useToast()
  const D = runsIn(stations)
  const C = D.filter((d) => d.st === 'Closed')
  const disc = C.filter((d) => (d.cashExp || 0) > (d.cash || 0))
  const del = orders.filter((o) => o.st === 'DEL' && o.pay === 'COD' && o.pod)
  const due = del.reduce((a, o) => a + o.cod, 0)
  const dig = del.filter((o) => o.pod.pm !== 'Cash').reduce((a, o) => a + codPaid(o), 0)
  const cash = del.filter((o) => o.pod.pm === 'Cash').reduce((a, o) => a + codPaid(o), 0)
  const exp = C.reduce((a, d) => a + (d.cashExp || 0), 0)
  const hand = C.reduce((a, d) => a + (d.cash || 0), 0)
  const DP = DEP.filter((x) => stations.includes(x.stn))
  const dep = DP.reduce((a, x) => a + x.amt, 0)
  const cr = DP.filter((x) => x.st === 'Credited').reduce((a, x) => a + x.amt, 0)
  const banked = (d) => DEP.some((x) => x.drs.includes(d.id))
  const ok = C.filter((d) => d.cash >= d.cashExp)
  return (
    <>
      <PageHead title={`${ok.length} of ${C.length} run sheets reconciled`} sub="Expected COD cash against what riders handed in and what reached the bank." />
      <Card title="Discrepancies for approval">
        {disc.length ? (
          <Table cols={['Run sheet', 'Rider', 'Expected#', 'Actual#', 'Discrepancy#', 'Decision', '']}>
            {disc.map((d) => (
              <tr key={d.id}>
                <Td className="font-mono">{d.id}</Td><Td>{d.rider}</Td><Td num>{inr(d.cashExp)}</Td><Td num>{inr(d.cash)}</Td><Td num className="font-semibold text-accent">{inr(d.cashExp - d.cash)}</Td>
                <Td>{d.var ? <>{d.var.act}<br /><small className="text-muted">{d.var.by}</small></> : 'Pending'}</Td>
                <Td className="whitespace-nowrap">{!readOnly && !d.var && ['Recount', 'Recover from employee', 'Write off'].map((k) => <Button key={k} small variant={k === 'Write off' ? 'red' : 'default'} className="mr-1" onClick={() => say(toast, varDecide(d, k, user))}>{k}</Button>)}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No cash discrepancies</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Write-offs need city operations or network admin approval.</p>
      </Card>
      <Card title="Collection to bank">
        <Table cols={['Stage', 'Amount#', 'Variance#']}>
          {[['COD due on delivered shipments', due, null], ['Collected digitally (UPI, card)', dig, 'Settled by gateway'], ['Collected in cash', cash, null], ['Cash expected on closed run sheets', exp, null], ['Cash handed in by riders', hand, hand - exp], ['Deposited at bank', dep, dep - hand], ['Credited by bank', cr, cr - dep]].map(([l, a, v]) => (
            <tr key={l}><Td>{l}</Td><Td num>{inr(a)}</Td><Td num>{typeof v === 'number' ? <Money v={v} /> : v ?? '—'}</Td></tr>
          ))}
        </Table>
      </Card>
      <Card title="Reconciliation">
        <Table cols={['Run sheet', 'Rider', 'Expected#', 'Handed in#', 'Banked#', 'Variance#', 'Status']}>
          {C.map((d) => {
            const v = (d.cash || 0) - (d.cashExp || 0)
            const b = banked(d)
            return <tr key={d.id}><Td className="font-mono">{d.id}</Td><Td>{d.rider}</Td><Td num>{inr(d.cashExp)}</Td><Td num>{inr(d.cash)}</Td><Td num>{b ? inr(d.cash) : '—'}</Td><Td num><Money v={v} /></Td><Td><Badge tone={v < 0 ? 'r' : b ? 'g' : 'y'}>{v < 0 ? 'Short' : b ? 'Matched & banked' : 'Matched, not banked'}</Badge></Td></tr>
          })}
        </Table>
      </Card>
    </>
  )
}
