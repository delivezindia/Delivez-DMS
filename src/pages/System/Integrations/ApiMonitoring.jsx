import { useNetwork } from '@/hooks/useNetwork.js'
import { Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { endpoints, sysN } from './services/integrations.js'

/* ---------- API monitoring ---------- */
export default function ApiMonitoring() {
  useNetwork()
  const R = endpoints()
  return (
    <>
      <PageHead title="API monitoring" sub="Latency, error rate and availability for every endpoint." />
      <Kpis items={[{ v: `${R.filter((r) => r.av >= 99.5).length} / ${R.length}`, l: 'Endpoints at target', tone: 'g' }, { v: `${Math.max(...R.map((r) => r.p95))} ms`, l: 'Slowest p95' }, { v: R.filter((r) => r.err > 1).length, l: 'Error rate over 1%', tone: 'r' }]} />
      <Card title="Endpoints">
        <Table cols={['System', 'Endpoint', 'p50#', 'p95#', 'Error rate#', 'Availability#', 'Requests/min#']}>
          {R.map((r) => <tr key={r.p} className={r.av < 99.5 ? 'bg-accent/5' : ''}><Td>{sysN(r.k)}</Td><Td className="font-mono text-[13px]">{r.p}</Td><Td num>{r.p50} ms</Td><Td num>{r.p95} ms</Td><Td num className={r.err > 1 ? 'font-semibold text-accent' : ''}>{r.err}%</Td><Td num>{r.av}%</Td><Td num>{r.rpm}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Availability target 99.5% (rows below it are highlighted); error-rate alert above 1%.</p>
      </Card>
    </>
  )
}
