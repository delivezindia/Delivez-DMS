import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { codPaid, runCash, runDigital, runOut, runsIn } from './services/finance.js'
import { useFin } from './components/parts.jsx'

/* ---------- COD collections ---------- */
export default function CodCollections() {
  const { stations, orders } = useFin()
  const D = runsIn(stations)
  const cash = D.reduce((a, d) => a + runCash(d), 0)
  const upi = D.reduce((a, d) => a + runDigital(d), 0)
  const out = D.filter((d) => d.st === 'Open').reduce((a, d) => a + runOut(d), 0)
  const S = orders.filter((o) => o.st === 'DEL' && o.pay === 'COD' && o.pod).slice(-40).reverse()
  return (
    <>
      <PageHead title={`${inr(cash + upi)} COD collected`} sub="Cash and UPI collected at the doorstep per run sheet, plus COD still on the road." />
      <Kpis items={[{ v: inr(cash), l: 'Cash' }, { v: inr(upi), l: 'UPI / card' }, { v: inr(out), l: 'Still to collect' }]} />
      <Card title="By run sheet">
        <Table cols={['Run sheet', 'Rider', 'Cash#', 'UPI / card#', 'Still out#', 'Status']}>
          {D.map((d) => <tr key={d.id}><Td className="font-mono">{d.id}</Td><Td>{d.rider}</Td><Td num>{inr(runCash(d))}</Td><Td num>{inr(runDigital(d))}</Td><Td num>{inr(runOut(d))}</Td><Td><Badge tone={d.st === 'Open' ? 'y' : 'g'}>{d.st}</Badge></Td></tr>)}
        </Table>
      </Card>
      <Card title="By shipment">
        <Table cols={['Shipment', 'Rider', 'Expected#', 'Actual#', 'Method', 'Match']}>
          {S.map((o) => { const d = codPaid(o) - o.cod; return <tr key={o.id}><Td><AwbLink o={o} /></Td><Td>{o.rider}</Td><Td num>{inr(o.cod)}</Td><Td num>{inr(codPaid(o))}</Td><Td>{o.pod.pm}</Td><Td>{d ? <span className="font-semibold text-accent">{inr(d)}</span> : <span className="text-ok">Matched</span>}</Td></tr> })}
        </Table>
      </Card>
    </>
  )
}
