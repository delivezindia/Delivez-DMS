import { HUBS, VCOST } from '@/data/network.js'
import { dest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Kpis, PageHead, Td, useToast } from '@/components/ui'
import { fmtN, inr, plural } from '@/utils/format.js'
import { bhCands, createTrip, tripKm } from './services/transport.js'
import { HT, Sub, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveEmptyKm } from './components/LiveTransportOps.jsx'

// api mode: the live screen (components/LiveTransportOps.jsx); otherwise the reference sample
export default function EmptyKm(props) {
  return USE_API ? <LiveEmptyKm {...props} /> : <SampleEmptyKm {...props} />
}

const ecost = (t) => tripKm(t) * (VCOST[t.vt] || 40) * 0.7

function SampleEmptyKm({ readOnly }) {
  const { trips, bags } = useTM()
  const toast = useToast()
  const T = trips.filter((t) => t.kind === 'Line-haul' && t.st === 'Arrived')
  const km = T.reduce((a, t) => a + tripKm(t), 0)
  const E = T.filter((t) => !t.bh)
  const ekm = E.reduce((a, t) => a + tripKm(t), 0)
  const c = E.reduce((a, t) => a + ecost(t), 0)
  const M = bhCands(trips, bags).filter((x) => x.bags.length || x.rto)
  // Artifact ekmAll: every returning vehicle with freight gets its backhaul.
  const ekmAll = () => {
    let n = 0
    M.forEach((x) => {
      if (x.t.bh) return
      const free = x.bags.filter((m) => !m.trip)
      if (free.length) {
        const nt = createTrip(free, { veh: x.t.veh, vt: x.t.vt, drv: x.t.drv, bhOf: x.t.id })
        x.t.bh = nt.id
      } else x.t.bh = 'RTO load'
      n++
    })
    bump()
    toast(`${plural(n, 'return trip')} matched with freight`)
  }

  return (
    <>
      <PageHead title="Empty kilometre reduction" sub="How many return kilometres run empty, what they cost, and which can still be matched with freight." actions={!readOnly && M.length > 0 && <Button variant="yellow" onClick={ekmAll}>Match {plural(M.length, 'return trip')}</Button>} />
      <Kpis items={[
        { v: `${fmtN(km)} km`, l: 'Loaded line-haul km' },
        { v: `${fmtN(ekm)} km`, l: 'Empty return km', tone: 'r' },
        { v: km ? `${Math.round((ekm / (km + ekm)) * 100)}%` : '—', l: 'Empty share' },
        { v: inr(c), l: 'Cost of empty running', tone: 'r' },
        { v: trips.filter((t) => t.bh).length, l: 'Returns matched' },
      ]} />
      <Card title="Return legs">
        <Sub>Empty running is costed at 70% of the loaded per-km rate.</Sub>
        <HT cols={['Vehicle', 'Return lane', 'Km#', 'Status', 'Cost#']}>
          {T.slice(-25).reverse().map((t) => (
            <tr key={t.id} className={t.bh ? '' : '[&>td]:bg-[#fde8ea]'}>
              <Td className="font-mono">{t.veh}</Td>
              <Td>{dest(t.to)} → {HUBS[t.from]?.name ?? t.from}</Td>
              <Td num>{fmtN(tripKm(t))}</Td>
              <Td>{t.bh ? <Badge tone="g">Loaded · {t.bh}</Badge> : <Badge tone="r">Empty</Badge>}</Td>
              <Td num>{t.bh ? '—' : inr(ecost(t))}</Td>
            </tr>
          ))}
        </HT>
      </Card>
    </>
  )
}
