import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Chip, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { CAPA, capaNew, incidentList } from './services/quality.js'

/* ---------- Incident investigations ---------- */
export default function Incidents({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const L = incidentList(orders)
  return (
    <>
      <PageHead title="Incident investigation" sub="Damage, loss, delay and safety incidents in one place, each linked to a root cause and corrective action." />
      <Kpis items={['Damage', 'Loss', 'Delay', 'Safety'].map((t) => ({ v: L.filter((x) => x.ty === t).length, l: t }))} />
      <Card title="Incidents">
        <Table cols={['Ref', 'Type', 'Subject', 'Detail', 'Status', '']} empty>
          {L.map((x) => <tr key={x.id}><Td className="font-mono">{x.id}</Td><Td><Chip>{x.ty}</Chip></Td><Td className="font-mono"><small>{x.ref || ''}</small></Td><Td><small>{x.d}</small></Td><Td>{x.st}</Td><Td>{CAPA.some((c) => c.src === x.id) ? <Badge tone="g">CAPA open</Badge> : !readOnly && <Button small onClick={() => toast(capaNew(`${x.ty} · ${x.id}`))}>Root cause</Button>}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
