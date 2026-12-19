import { useNetwork } from '@/hooks/useNetwork.js'
import { Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { day0 } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { calItems } from './services/quality.js'

/* ---------- Compliance calendar ---------- */
export default function ComplianceCalendar() {
  const { cityOK, stations } = useNetwork()
  const L = calItems(cityOK, stations)
  const d0 = day0()
  const G = {}
  L.forEach((x) => { const k = x.d < d0 ? 'Overdue' : new Date(x.d).toLocaleString('en-IN', { month: 'long', year: 'numeric' }); (G[k] ??= []).push(x) })
  return (
    <>
      <PageHead title="Compliance calendar" sub="Licence, insurance, fitness, certificate and facility renewals due in the next 90 days." />
      <Kpis items={[{ v: L.filter((x) => x.d < d0).length, l: 'Overdue', tone: 'r' }, { v: L.filter((x) => x.d >= d0 && x.d < d0 + 30 * 864e5).length, l: 'Due in 30 days' }, { v: L.length, l: 'Due in 90 days' }]} />
      {Object.entries(G).map(([m, X]) => (
        <Card key={m} title={`${m} · ${X.length}`}>
          <Table cols={['Due', 'Item', 'For']}>{X.map((x, i) => <tr key={`${x.t}|${x.w}|${i}`} className={x.d < d0 ? '[&>td]:bg-[#fde8ea]' : ''}><Td className="whitespace-nowrap">{fD(x.d)}</Td><Td>{x.t}</Td><Td>{x.w}</Td></tr>)}</Table>
        </Card>
      ))}
    </>
  )
}
