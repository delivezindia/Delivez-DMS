import { useNetwork } from '@/hooks/useNetwork.js'
import { ST } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { Badge, Card, Empty, Field, Kpis, PageHead, Table, Td, inputCls } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { SEC_UI, auditRows } from './services/security.js'

/* ---------- Audit trail ---------- */
export default function AuditTrail() {
  const { orders } = useNetwork()
  const T = auditRows(orders, ST)
  const users = [...new Set(T.map((x) => x.u))].sort()
  const q = SEC_UI.axq.trim().toLowerCase()
  const L = T.filter((x) => (!SEC_UI.axu || x.u === SEC_UI.axu) && (!q || [x.a, x.e, x.b, x.af, x.u, x.v].some((v) => String(v).toLowerCase().includes(q))))
  return (
    <>
      <PageHead title="Audit trail" sub="Search every change by user, action and record, with the value before and after." />
      <Kpis items={[{ v: T.length, l: 'Entries' }, { v: T.filter((x) => x.t >= new Date().setHours(0, 0, 0, 0)).length, l: 'Today' }, { v: T.filter((x) => x.s === 'Denied').length, l: 'Denied by permissions', tone: 'r' }]} />
      <Card>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Field label="User"><select className={inputCls} value={SEC_UI.axu} onChange={(e) => { SEC_UI.axu = e.target.value; bump() }}><option value="">All users</option>{users.map((u) => <option key={u}>{u}</option>)}</select></Field>
          <Field label="Action, record or value"><input className={inputCls} placeholder="e.g. status, DZ5020, maker-checker" value={SEC_UI.axq} onChange={(e) => { SEC_UI.axq = e.target.value; bump() }} /></Field>
        </div>
      </Card>
      <Card title={`${L.length} entries`}>
        {L.length ? (
          <Table cols={['When', 'User', 'Action', 'Record', 'Before', 'After', 'Result']}>
            {L.slice(0, 100).map((x, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(x.t)}</Td><Td>{x.u}</Td><Td>{x.a}</Td><Td className="font-mono text-[13px]">{x.e}</Td><Td>{x.b}</Td><Td className="font-semibold">{x.af}</Td><Td><Badge tone={x.s === 'Denied' ? 'r' : 'g'}>{x.s}</Badge></Td></tr>)}
          </Table>
        ) : <Empty>No entries match</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Read-only. Showing the latest {Math.min(100, L.length)}. Kept for 10 years in production; this demo keeps the last 2,000 actions in memory.</p>
      </Card>
    </>
  )
}
