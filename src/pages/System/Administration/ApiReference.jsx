import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Card, Chip, Empty, Grid, PageHead, Table, Td } from '@/components/ui'
import { API, samplePayloads } from './services/admin.js'

/* ---------- API reference ---------- */
export default function ApiReference() {
  const { orders } = useNetwork()
  const P = samplePayloads(orders)
  const pre = 'scroll-dark max-h-[420px] overflow-auto rounded-lg bg-shell p-3 font-mono text-[12.5px] leading-relaxed text-[#e8e8e0]'
  return (
    <>
      <PageHead title="API reference" sub="How orders flow in from the Delivez WMS and OMS and how status flows back. The payloads are built from a live sample shipment (phone masked)." />
      <Card title="Endpoints">
        <Table cols={['Method', 'Path', 'Purpose']}>
          {API.map(([m, p, d]) => <tr key={p}><Td><Chip dark={m === 'WEBHOOK'}>{m}</Chip></Td><Td className="font-mono text-[13px]">{p}</Td><Td>{d}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Live call volumes and failures: <Link className="font-semibold underline" to="/integrations/api-monitoring">Integrations › API monitoring</Link>.</p>
      </Card>
      {P ? (
        <Grid>
          <Card title={`POST /v1/orders · ${P.o.id}`}><pre className={pre}>{JSON.stringify(P.req, null, 2)}</pre></Card>
          <Card title="Webhook shipment.status_changed"><pre className={pre}>{JSON.stringify(P.cb, null, 2)}</pre></Card>
        </Grid>
      ) : <Empty>No shipment in the current scope to build a sample from</Empty>}
    </>
  )
}
