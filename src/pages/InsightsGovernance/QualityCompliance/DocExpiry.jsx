import { useNetwork } from '@/hooks/useNetwork.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { QA_UI, expList, renew } from './services/quality.js'

/* ---------- Document expiry tracking ---------- */
export default function DocExpiry({ readOnly }) {
  const { cityOK, stations } = useNetwork()
  const toast = useToast()
  const all = expList(cityOK, stations)
  const f = QA_UI.docF
  const L = all.filter((x) => f === 'all' || x.dd <= +f)
  return (
    <>
      <PageHead title="Document expiry tracking" sub="Vehicle, crew, training and facility documents by expiry date. Recording a renewal updates the vehicle, licence or training record." />
      <Kpis items={[{ v: all.filter((x) => x.dd < 0).length, l: 'Expired', tone: 'r' }, { v: all.filter((x) => x.dd >= 0 && x.dd <= 30).length, l: 'Due in 30 days' }, { v: all.filter((x) => x.dd > 30 && x.dd <= 90).length, l: 'Due in 31–90 days' }]} />
      <Segment value={f} onChange={(k) => { QA_UI.docF = k; bump() }} items={[['30', 'Expired or due in 30 days'], ['90', 'Next 90 days'], ['all', 'All']]} />
      <Card title={`Documents · ${L.length}`}>
        {L.length ? (
          <Table cols={['Document', 'For', 'Type', 'Expires', 'Status', '']}>
            {L.slice(0, 80).map((x, i) => <tr key={`${x.n}|${x.w}|${x.k}|${i}`}><Td>{x.n}</Td><Td>{x.w}</Td><Td>{x.k}</Td><Td>{fD(new Date(`${x.d}T00:00:00`))}</Td><Td><Badge tone={x.dd < 0 ? 'r' : x.dd <= 30 ? 'y' : 'g'}>{x.dd < 0 ? `Expired ${-x.dd} d ago` : x.dd <= 30 ? `Due in ${x.dd} d` : 'Valid'}</Badge></Td><Td>{x.dd <= 30 && !readOnly && <Button small onClick={() => toast(renew(x))}>Record renewal</Button>}</Td></tr>)}
          </Table>
        ) : <Empty>Nothing due</Empty>}
        {L.length > 80 && <p className="mt-2 text-[13.5px] text-muted">Showing the first 80 of {L.length}.</p>}
      </Card>
    </>
  )
}
