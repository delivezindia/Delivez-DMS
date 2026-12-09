import { VCOST } from '@/data/network.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fmtN, inr, plural } from '@/utils/format.js'
import { bhCands, bhGo, hubLabel, hubOf, tripKm } from './services/transport.js'
import { useTM } from './components/parts.jsx'

export default function EmptyKm({ readOnly }) {
  const { trips } = useTM()
  const toast = useToast()
  const A = trips.filter((t) => t.kind === 'Line-haul' && t.st === 'Arrived')
  const loaded = A.reduce((a, t) => a + tripKm(t), 0)
  const empty = A.filter((t) => !t.bh).reduce((a, t) => a + tripKm(t), 0)
  const cost = A.filter((t) => !t.bh).reduce((a, t) => a + tripKm(t) * (VCOST[t.vt] || 40) * 0.7, 0)
  const C = bhCands(trips).filter((c) => c.bags.length || c.rto)
  const matchAll = () => {
    const n = C.filter((c) => bhGo(c)).length
    toast(`${plural(n, 'return trip')} matched with freight`)
  }

  return (
    <>
      <PageHead
        title="Empty kilometre reduction"
        sub="How many return kilometres run empty, what they cost, and which can still be matched with freight."
        actions={C.length > 0 && !readOnly && <Button variant="primary" onClick={matchAll}>Match {plural(C.length, 'return trip')}</Button>}
      />
      <Kpis items={[
        { v: `${fmtN(loaded)} km`, l: 'Loaded line-haul km' },
        { v: `${fmtN(empty)} km`, l: 'Empty return km', tone: 'r' },
        { v: `${loaded + empty ? Math.round((empty / (loaded + empty)) * 100) : 0}%`, l: 'Empty share' },
        { v: inr(cost), l: 'Cost of empty running', tone: 'r' },
        { v: A.filter((t) => t.bh).length, l: 'Returns matched' },
      ]} />
      <Card title="Return legs">
        <Table cols={['Vehicle', 'Return lane', 'Km#', 'Status', 'Cost#']}>
          {A.slice(-25).reverse().map((t) => (
            <tr key={t.id} className={t.bh ? '' : '[&>td]:bg-[#fdeff0]'}>
              <Td>{t.veh}<br /><small className="text-muted">{t.vt}</small></Td>
              <Td>{hubLabel(hubOf(t.to))} → {hubLabel(t.from)}</Td>
              <Td num>{fmtN(tripKm(t))}</Td>
              <Td>{t.bh ? <Badge tone="g">Loaded · {t.bh}</Badge> : <Badge tone="r">Empty</Badge>}</Td>
              <Td num>{t.bh ? '—' : inr(tripKm(t) * (VCOST[t.vt] || 40) * 0.7)}</Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Empty running is costed at 70% of the loaded per-km rate.</p>
      </Card>
    </>
  )
}
