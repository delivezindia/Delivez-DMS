import { useNetwork } from '@/hooks/useNetwork.js'
import { ST } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { Cap, Card, Field, PageHead, Table, Td, inputCls } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { SEC_UI, auditRows } from './services/security.js'
import { useServerAudit } from './services/auditRemote.js'

/* ---------- Audit explorer ---------- */
export default function AuditTrail() {
  const { orders } = useNetwork()
  // api mode: sign-ins, user access, roles and settings from the server trail, next to this browser's operational entries
  const server = useServerAudit('all')
  const T = [...(server ?? []), ...auditRows(orders, ST)]
  const users = [...new Set(T.map((x) => x.u))]
  const q = SEC_UI.axq.toLowerCase()
  const fu = SEC_UI.axu
  const L = T.filter((x) => (!fu || x.u === fu) && (!q || [x.a, x.e, x.b, x.af].join(' ').toLowerCase().includes(q))).sort((a, b) => b.t - a.t).slice(0, 80)
  return (
    <>
      <PageHead title="Audit explorer" sub="Search every change by user, action and record, with the value before and after." />
      <div className="mb-4 grid max-w-[640px] gap-2.5 sm:grid-cols-2">
        <Field label="User"><select className={inputCls} value={fu} onChange={(e) => { SEC_UI.axu = e.target.value; bump() }}><option value="">All users</option>{users.map((u) => <option key={u}>{u}</option>)}</select></Field>
        <Field label="Action or record"><input className={inputCls} placeholder="e.g. status, DZ5020" value={SEC_UI.axq} onChange={(e) => { SEC_UI.axq = e.target.value; bump() }} /></Field>
      </div>
      <Card title={`${L.length} entries`}>
        <Table empty cols={['When', 'User', 'Action', 'Record', 'Before', 'After']}>
          {L.map((x, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(x.t)}</Td><Td>{x.u}</Td><Td>{x.a}</Td><Td className="font-mono text-[13px]">{x.e}</Td><Td><small>{x.b}</small></Td><Td><small><b>{x.af}</b></small></Td></tr>)}
        </Table>
        <Cap>Read-only. Entries cannot be edited or deleted.</Cap>
      </Card>
    </>
  )
}
