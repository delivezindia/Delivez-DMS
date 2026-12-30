import { HUBS, VCAP } from '@/data/network.js'
import { dest } from '@/data/hub.js'
import { Button, Card, Kpis, PageHead, Td, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { bhCands, bhGo } from './services/transport.js'
import { HT, Sub, UBar, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveBackhaul } from './components/LiveTransportOps.jsx'

// api mode: the live screen (components/LiveTransportOps.jsx); otherwise the reference sample
export default function Backhaul(props) {
  return USE_API ? <LiveBackhaul {...props} /> : <SampleBackhaul {...props} />
}

function SampleBackhaul({ readOnly }) {
  const { trips, bags } = useTM()
  const toast = useToast()
  const C = bhCands(trips, bags)
  const go = (c) => {
    const m = bhGo(c)
    if (m) toast(m)
  }

  return (
    <>
      <PageHead title="Backhaul management" sub="Vehicles that finished a line-haul trip and would otherwise drive back empty, matched with freight going their way." />
      <Kpis items={[
        { v: C.length, l: 'Vehicles returning' },
        { v: C.filter((c) => c.bags.length || c.rto).length, l: 'With freight available' },
        { v: trips.filter((t) => t.bh).length, l: 'Backhauls assigned' },
      ]} />
      <Card title="Returning vehicles">
        <Sub>Freight going the opposite way on the same lane: bags at the destination city bound for the origin, and returns heading back.</Sub>
        <HT cols={['Vehicle', 'Arrived on', 'Return lane', 'Freight waiting', 'Capacity left', '']}>
          {C.map((c) => {
            const w = c.bags.reduce((a, m) => a + m.wt, 0)
            return (
              <tr key={c.t.id}>
                <Td className="font-mono">{c.t.veh}<br /><small className="font-sans text-muted">{c.t.vt} · {c.t.drv}</small></Td>
                <Td className="font-mono">{c.t.id}<br /><small className="font-sans text-muted">{fT(c.t.arr)}</small></Td>
                <Td>{dest(c.t.to)} → {HUBS[c.t.from]?.name ?? c.t.from}</Td>
                <Td>
                  {c.bags.length > 0 && `${plural(c.bags.length, 'bag')} · ${w.toFixed(0)} kg`}
                  {c.rto > 0 && <>{c.bags.length > 0 && <br />}{plural(c.rto, 'RTO shipment')}</>}
                  {!c.bags.length && !c.rto && <small className="text-muted">None yet</small>}
                </Td>
                <Td className="min-w-[110px]"><UBar u={Math.round((w / (VCAP[c.t.vt] || 5000)) * 100)} /></Td>
                <Td>{!readOnly && (c.bags.length > 0 || c.rto > 0) && <Button small variant="primary" onClick={() => go(c)}>Assign backhaul</Button>}</Td>
              </tr>
            )
          })}
        </HT>
      </Card>
    </>
  )
}
