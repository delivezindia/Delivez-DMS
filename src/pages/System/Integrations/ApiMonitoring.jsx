import { useNetwork } from '@/hooks/useNetwork.js'
import { Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { endpoints, sysN } from './services/integrations.js'
import { Cap, Mono, od } from './components/shared.jsx'

/* ---------- API monitoring ---------- */
export default function ApiMonitoring() {
  useNetwork()
  const R = endpoints()
  return (
    <>
      <PageHead title="API monitoring" sub="Latency, error rate and availability for every endpoint, over the last 15 minutes." />
      <Kpis items={[{ v: `${R.filter((r) => r.av >= 99.5).length} / ${R.length}`, l: 'Endpoints healthy', tone: 'g' }, { v: `${Math.max(...R.map((r) => r.p95))} ms`, l: 'Slowest p95' }, { v: R.filter((r) => r.err > 1).length, l: 'Error rate over 1%', tone: 'r' }]} />
      <Card title="Endpoints">
        <Table cols={['System', 'Endpoint', 'p50#', 'p95#', 'Error rate#', 'Availability#', 'Requests/min#']}>
          {R.map((r) => <tr key={r.p} className={od(r.av < 99)}><Td>{sysN(r.k)}</Td><Td><Mono>{r.p}</Mono></Td><Td num>{r.p50} ms</Td><Td num>{r.p95} ms</Td><Td num className={r.err > 1 ? 'font-semibold text-accent' : ''}>{r.err}%</Td><Td num>{r.av}%</Td><Td num>{r.rpm}</Td></tr>)}
        </Table>
        <Cap>Availability target 99.5%; error-rate alert above 1%.</Cap>
      </Card>
    </>
  )
}
