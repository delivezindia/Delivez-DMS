import { VCAP } from '@/data/network.js'
import { Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, fmtN, plural } from '@/utils/format.js'
import { bagWt, bhCands, bhGo, hubLabel, hubOf } from './services/transport.js'
import { Bar, useTM } from './components/parts.jsx'

export default function Backhaul({ readOnly }) {
  const { trips } = useTM()
  const toast = useToast()
  const C = bhCands(trips)
  const withF = C.filter((c) => c.bags.length || c.rto)

  return (
    <>
      <PageHead title="Backhaul management" sub="Vehicles that finished a line-haul trip and would otherwise drive back empty, matched with freight going their way." />
      <Kpis items={[
        { v: C.length, l: 'Vehicles returning' },
        { v: withF.length, l: 'With freight available' },
        { v: trips.filter((t) => t.bh).length, l: 'Backhauls assigned' },
      ]} />
      <Card title="Returning vehicles">
        {C.length ? (
          <Table cols={['Vehicle', 'Arrived on', 'Return lane', 'Freight waiting', 'Capacity left', '']}>
            {C.map((c) => {
              const { t, bags, rto } = c
              const w = bagWt(bags)
              const cap = VCAP[t.vt] || 5000
              const fr = [bags.length && `${plural(bags.length, 'bag')} · ${fmtN(w)} kg`, rto && plural(rto, 'RTO shipment')].filter(Boolean)
              return (
                <tr key={t.id}>
                  <Td>{t.veh}<br /><small className="text-muted">{t.vt} · {t.drv}</small></Td>
                  <Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{fT(t.arr)}</small></Td>
                  <Td>{hubLabel(hubOf(t.to))} → {hubLabel(t.from)}</Td>
                  <Td>{fr.length ? fr.join(' · ') : <span className="text-muted">None yet</span>}</Td>
                  <Td><Bar p={(w / cap) * 100} label={`${fmtN(cap - w)} kg free`} /></Td>
                  <Td>{fr.length > 0 && !readOnly && <Button small variant="primary" onClick={() => toast(bhGo(c))}>Assign backhaul</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No line-haul vehicles returning in the last 72 hours</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Freight going the opposite way on the same lane: bags at the destination city bound for the origin, and returns heading back.</p>
      </Card>
    </>
  )
}
