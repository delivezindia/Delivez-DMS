import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Card, PageHead, Table, Td } from '@/components/ui'
import { health } from './services/admin.js'
import { AdTabs } from './components/shared.jsx'

/* ---------- System health (artifact ad-health) ---------- */
export default function SystemHealth() {
  useNetwork()
  return (
    <>
      <AdTabs />
      <PageHead title="System health" sub="Application, database, queue and storage status." />
      <Card title="Components">
        <Table cols={['Component', 'Status', 'Detail']}>
          {health().map(([n, s, d]) => <tr key={n}><Td><b>{n}</b></Td><Td><Badge tone={s === 'Healthy' ? 'g' : 'y'}>{s}</Badge></Td><Td><small>{d}</small></Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
