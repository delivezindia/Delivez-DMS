import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { health } from './services/admin.js'

/* ---------- System health ---------- */
const HT = { Healthy: 'g', Degraded: 'y', Attention: 'y', Down: 'r' }

export default function SystemHealth() {
  useNetwork()
  const H = health()
  return (
    <>
      <PageHead title="System health" sub="Connected systems, failed transactions, offline mode and the audit trail, from the same status the header shows." />
      <Kpis items={['Healthy', 'Degraded', 'Attention', 'Down'].map((s) => ({ v: H.filter((h) => h[1] === s).length, l: s, tone: HT[s] }))} />
      <Card title="Components">
        <Table cols={['Component', 'Status', 'Detail', '']}>
          {H.map(([n, s, d, to]) => <tr key={n}><Td><b>{n}</b></Td><Td><Badge tone={HT[s]}>{s}</Badge></Td><Td className="text-[13.5px]">{d}</Td><Td><Link className="text-[13.5px] font-semibold underline" to={`/${to}`}>Open</Link></Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
