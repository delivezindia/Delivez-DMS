import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Card, Chip, Kpis, PageHead, Table, Td } from '@/components/ui'
import { docGaps, tripGaps } from './services/quality.js'

const OD = '[&>td]:bg-[#fde8ea]'
const Miss = ({ m }) => m.map((x, i) => <span key={x}>{i > 0 && ' '}<Chip tone="er">{x}</Chip></span>)

/* ---------- Documentation QC ---------- */
export default function DocumentationQc() {
  const { orders } = useNetwork()
  const all = docGaps(orders)
  const M = all.filter((x) => x[1].length)
  const TM = tripGaps(orders)
  return (
    <>
      <PageHead title="Documentation QC" sub="Every shipment and trip checked for the documents it needs." />
      <Kpis items={[{ v: `${all.length - M.length} / ${all.length}`, l: 'Shipments complete' }, { v: TM.length, l: 'Trips missing documents', tone: 'r' }]} />
      <Card title="Shipments">
        <Table cols={['Shipment', 'Missing']} empty>{M.map(([o, m]) => <tr key={o.id} className={OD}><Td><AwbLink o={o} /></Td><Td><Miss m={m} /></Td></tr>)}</Table>
      </Card>
      <Card title="Trips">
        <Table cols={['Trip', 'Missing', '']} empty>{TM.slice(0, 25).map(([t, m]) => <tr key={t.id} className={OD}><Td className="font-mono">{t.id}</Td><Td><Miss m={m} /></Td><Td><Link to="/transport-management/transport-documentation" className="font-semibold text-info">Fix</Link></Td></tr>)}</Table>
      </Card>
    </>
  )
}
