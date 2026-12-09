import { useAuth } from '@/context/AuthContext.jsx'
import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Empty, Kpis, PageHead, StatusBadge, Table, Td, useToast } from '@/components/ui'
import { slaAct, slaRisk } from './services/ai.js'
import { Meter } from './components/shared.jsx'

/* ---------- SLA risk prediction ---------- */
export default function SlaRisk({ readOnly }) {
  const { orders } = useNetwork()
  const { user } = useAuth()
  const toast = useToast()
  const all = slaRisk(orders)
  const L = all.slice(0, 40)
  return (
    <>
      <PageHead title="SLA risk prediction" sub="Shipments likely to miss their promised time: how long is left, how long the current stage usually takes, and the recommended action." />
      <Kpis items={[{ v: all.filter((x) => x.left < 0).length, l: 'Already late', tone: 'r' }, { v: all.filter((x) => x.left >= 0 && x.risk >= 75).length, l: 'High risk' }, { v: all.length, l: 'At risk in total' }]} />
      <Card title={`At-risk shipments${all.length > 40 ? ` · top 40 of ${all.length}` : ''}`}>
        {L.length ? (
          <Table cols={['Shipment', 'Stage', 'Time remaining', 'Time needed', 'Risk', 'Recommended action', '']}>
            {L.map(({ o, left, need, risk, act }) => <tr key={o.id}><Td><AwbLink o={o} /></Td><Td><StatusBadge st={o.st} /></Td><Td className={left < 0 ? 'font-semibold text-accent' : ''}>{left < 0 ? `${Math.round(-left)} h late` : `${Math.round(left)} h`}</Td><Td>{Math.round(need)} h</Td><Td><Meter v={risk} /></Td><Td className="text-[13.5px]">{act}</Td><Td>{o.slaAct ? <Badge tone="g">Priority set</Badge> : !readOnly && <Button small onClick={() => toast(slaAct(o, user?.name ?? 'Unknown'))}>Apply</Button>}</Td></tr>)}
          </Table>
        ) : <Empty>No shipments at risk</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Time needed is the typical remaining time from the shipment's current stage. Applying marks the shipment critical, so it goes to the top of the dispatch queue.</p>
      </Card>
    </>
  )
}
