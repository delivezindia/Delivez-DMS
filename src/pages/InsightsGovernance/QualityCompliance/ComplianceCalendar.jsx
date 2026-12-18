import { useNetwork } from '@/hooks/useNetwork.js'
import { Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { expList } from './services/quality.js'
import { P } from './components/shared.jsx'

/* ---------- Compliance calendar ---------- */
export default function ComplianceCalendar() {
  const { cityOK, stations } = useNetwork()
  const L = expList(cityOK, stations).filter((x) => x.dd <= 90)
  const G = {}
  L.forEach((x) => { const k = x.dd < 0 ? 'Overdue' : new Date(`${x.d}T00:00:00`).toLocaleString('en-IN', { month: 'long', year: 'numeric' }); (G[k] ??= []).push(x) })
  return (
    <>
      <PageHead title="Compliance calendar" sub="Licence, insurance, fitness, certificate and facility renewals due in the next 90 days. Record renewals in Document expiry tracking." />
      <Kpis items={[{ v: L.filter((x) => x.dd < 0).length, l: 'Overdue', tone: 'r', to: `${P}document-expiry-tracking` }, { v: L.filter((x) => x.dd >= 0 && x.dd <= 30).length, l: 'Due in 30 days' }, { v: L.filter((x) => x.dd >= 0).length, l: 'Due in 90 days' }]} />
      {Object.keys(G).length ? Object.entries(G).map(([m, X]) => (
        <Card key={m} title={`${m} · ${X.length}`}>
          <Table cols={['Due', 'Item', 'For', 'Type']}>{X.map((x, i) => <tr key={`${x.n}|${x.w}|${x.k}|${i}`} className={x.dd < 0 ? '[&>td]:bg-[#fde8ea]' : ''}><Td className="whitespace-nowrap">{fD(new Date(`${x.d}T00:00:00`))}</Td><Td>{x.n}</Td><Td>{x.w}</Td><Td>{x.k}</Td></tr>)}</Table>
        </Card>
      )) : <Empty>Nothing due in the next 90 days</Empty>}
    </>
  )
}
