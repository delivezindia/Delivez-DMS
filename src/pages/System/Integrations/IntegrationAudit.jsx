import { useNetwork } from '@/hooks/useNetwork.js'
import { INLOG } from '@/data/integrations.js'
import { bump } from '@/data/store.js'
import { Card, Empty, Field, PageHead, Table, Td, inputCls } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { IN_UI } from './services/integrations.js'

/* ---------- Integration audit log ---------- */
export default function IntegrationAudit() {
  useNetwork()
  const q = IN_UI.auq.trim().toLowerCase()
  const L = INLOG.slice().reverse().filter((a) => !q || [a.by, a.a, a.d].some((v) => v.toLowerCase().includes(q)))
  return (
    <>
      <PageHead title="Integration audit log" sub="Who changed connections or credentials, replayed events, retried or discarded messages, and when." />
      <Card>
        <Field label="Search"><input className={inputCls} placeholder="User, action or system" value={IN_UI.auq} onChange={(e) => { IN_UI.auq = e.target.value; bump() }} /></Field>
      </Card>
      <Card title={`Log · ${L.length}`}>
        {L.length ? (
          <Table cols={['Time', 'User', 'Action', 'Detail']}>
            {L.slice(0, 100).map((a, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(a.t)}</Td><Td>{a.by}</Td><Td>{a.a}</Td><Td className="text-[13.5px]">{a.d}</Td></tr>)}
          </Table>
        ) : <Empty>No integration changes yet</Empty>}
      </Card>
    </>
  )
}
