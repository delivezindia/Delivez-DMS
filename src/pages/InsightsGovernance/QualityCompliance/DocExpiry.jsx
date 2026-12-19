import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD, fT } from '@/utils/format.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { QA_UI, expDocs, renReq, renRequest } from './services/quality.js'

/* ---------- Document expiry tracking ---------- */
export default function DocExpiry({ readOnly }) {
  const { cityOK, stations } = useNetwork()
  const toast = useToast()
  const L = expDocs(cityOK, stations)
  const f = QA_UI.docF
  const V = L.filter((x) => f === 'all' || x.dd <= +f)
  return (
    <>
      <PageHead title="Document expiry tracking" sub="Vehicle, crew, training and facility documents by expiry date." />
      <Kpis items={[{ v: L.filter((x) => x.dd < 0).length, l: 'Expired', tone: 'r' }, { v: L.filter((x) => x.dd >= 0 && x.dd <= 30).length, l: 'Within 30 days' }, { v: L.filter((x) => x.dd > 30 && x.dd <= 90).length, l: 'Within 90 days' }]} />
      <Segment value={f} onChange={(k) => { QA_UI.docF = k; bump() }} items={[['30', 'Expired or due in 30 days'], ['90', 'Next 90 days'], ['all', 'All']]} />
      <Card title="Documents">
        {V.length ? (
          <Table cols={['Document', 'For', 'Type', 'Expires', 'Status', '']}>
            {V.slice(0, 60).map((x, i) => { const r = renReq(x); return <tr key={`${x.n}|${x.w}|${i}`}><Td>{x.n}</Td><Td>{x.w}</Td><Td>{x.k}</Td><Td>{fD(new Date(`${x.d}T00:00:00`))}</Td><Td>{x.dd < 0 ? <Badge tone="r">Expired</Badge> : x.dd <= 30 ? <Badge tone="y">Due soon</Badge> : <Badge tone="g">Valid</Badge>}</Td><Td>{r ? <small className="text-muted">Renewal requested {fT(r)}</small> : x.dd <= 30 && !readOnly && <Button small onClick={() => toast(renRequest(x))}>Request renewal</Button>}</Td></tr> })}
          </Table>
        ) : <Empty>Nothing in this window</Empty>}
      </Card>
    </>
  )
}
