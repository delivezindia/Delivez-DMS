import { Link } from 'react-router-dom'
import { ST } from '@/data/network.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { lrGen, ewbB } from '@/pages/OrderToDelivery/TransportManagement/services/transport.js'
import { docGaps, tripGaps } from './services/quality.js'

/* ---------- Documentation QC ---------- */
export default function DocumentationQc({ readOnly }) {
  const { orders, trips } = useNetwork()
  const toast = useToast()
  const all = docGaps(orders)
  const M = all.filter((x) => x[1].length)
  const TM = tripGaps(trips)
  return (
    <>
      <PageHead title="Documentation QC" sub="Every shipment and trip checked for the documents it needs: AWB, invoice, e-way bill over ₹50,000, POD, lorry receipt and e-way bill Part-B." />
      <Kpis items={[{ v: `${all.length - M.length} / ${all.length}`, l: 'Shipments complete', tone: M.length ? 'r' : undefined }, { v: TM.length, l: 'Trips missing documents', tone: 'r' }]} />
      <Card title={`Shipments missing documents · ${M.length}`}>
        {M.length ? <Table cols={['Shipment', 'Status', 'Missing']}>{M.slice(0, 60).map(([o, m]) => <tr key={o.id}><Td><AwbLink o={o} /></Td><Td>{ST[o.st][0]}</Td><Td>{m.map((x) => <Badge key={x} tone="r">{x}</Badge>)}</Td></tr>)}</Table> : <Empty>Every shipment has its documents</Empty>}
      </Card>
      <Card title={`Trips missing documents · ${TM.length}`}>
        {TM.length ? <Table cols={['Trip', 'Route', 'Missing', '']}>{TM.slice(0, 40).map(([t, m]) => <tr key={t.id}><Td className="font-mono">{t.id}</Td><Td>{t.from} → {t.to}</Td><Td>{m.map((x) => <Badge key={x} tone="r">{x}</Badge>)}</Td><Td className="whitespace-nowrap">{!readOnly && <>{m.includes('Lorry receipt') && <Button small onClick={() => toast(`${lrGen(t)} generated`)}>Generate LR</Button>} {m.includes('E-way bill Part-B') && <Button small onClick={() => { ewbB(t); toast('Part-B updated') }}>Update Part-B</Button>}</>}</Td></tr>)}</Table> : <Empty>Every trip has its documents</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Same actions as <Link to="/transport-management/transport-documentation" className="font-semibold text-info">Transport › Transport documentation</Link>.</p>
      </Card>
    </>
  )
}
