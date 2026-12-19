import { useNetwork } from '@/hooks/useNetwork.js'
import { INLOG } from '@/data/integrations.js'
import { Card, PageHead, Table, Td } from '@/components/ui'
import { fT } from '@/utils/format.js'

/* ---------- Integration audit log ---------- */
export default function IntegrationAudit() {
  useNetwork()
  const L = INLOG.slice(-60).reverse()
  return (
    <>
      <PageHead title="Integration audit log" sub="Who changed integration settings, replayed events, retried or discarded messages, and when." />
      <Card title="Log">
        <Table empty cols={['Time', 'Role', 'Action', 'Detail']}>
          {L.map((a, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(a.t)}</Td><Td>{a.by}</Td><Td>{a.a}</Td><Td className="text-[13.5px]">{a.d}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
