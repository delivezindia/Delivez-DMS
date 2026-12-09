import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Card, PageHead, Table, Td } from '@/components/ui'
import { SCH, schemaFails, sysN } from './services/integrations.js'
import { IP } from './components/shared.jsx'

/* ---------- Event schema versions ---------- */
export default function SchemaVersions() {
  useNetwork()
  return (
    <>
      <PageHead title="Event schema versions" sub="Which version of each event DMS produces, which versions it still accepts, and how migration is going." />
      <Card title="Schemas">
        <Table cols={['Event', 'System', 'Current', 'Accepted versions', 'Compatibility', 'Migration status', 'Rejected (schema)#']}>
          {SCH.map((s) => <tr key={s.ev}><Td className="font-mono text-[13px]">{s.ev}</Td><Td>{sysN(s.k)}</Td><Td className="font-semibold">v{s.v}</Td><Td>{s.acc}</Td><Td><Badge tone={/Breaking/.test(s.cmp) ? 'y' : 'g'}>{s.cmp}</Badge></Td><Td><Badge tone={s.mig === 'Complete' ? 'g' : 'y'}>{s.mig}</Badge></Td><Td num>{schemaFails(s) ? <Link className="font-semibold text-accent underline" to={`${IP}failed-transactions`}>{schemaFails(s)}</Link> : 0}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Older versions are accepted until every sender has migrated. Rejected messages wait in Failed transactions.</p>
      </Card>
    </>
  )
}
