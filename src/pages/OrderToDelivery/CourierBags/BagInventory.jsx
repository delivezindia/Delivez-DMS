import { USE_API } from '@/config/env.js'
import { LiveBagInventory } from './components/LiveBagsHub.jsx'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { MFS, bagOf } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Kpis, PageHead, Td, useToast } from '@/components/ui'
import { HT, Sub } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { fT } from '@/utils/format.js'
import { BINV, assetOf, bdest, btOf, siteInv, stnName } from './services/bags.js'
import { UBar, useBags } from './components/parts.jsx'

export default function BagInventory(props) {
  return USE_API ? <LiveBagInventory {...props} /> : <SampleBagInventory {...props} />
}

function SampleBagInventory({ readOnly }) {
  const { cityOK, scopeStns } = useBags()
  const toast = useToast()
  const F = [...Object.keys(FCS), ...Object.keys(STATIONS)].filter((k) => (STATIONS[k] ? scopeStns.includes(k) : cityOK(FCS[k].city)))
  const inUse = MFS.filter((m) => m.ids.length && !m.deb && !m.xd && !m.rec)
  const rows = F.map((k) => ({ k, ...siteInv(k), use: inUse.filter((m) => m.fc === k).length }))
  const send = (k) => {
    BINV[k] = (BINV[k] || 0) + 40
    bump()
    toast(`40 empty bags dispatched to ${STATIONS[k] ? STATIONS[k].name : FCS[k].name}`)
  }
  return (
    <>
      <PageHead title="Bag inventory" sub="Reusable bags across the network: available, in use and damaged at each facility, against the stock each site needs." />
      <Kpis items={[
        { v: rows.reduce((a, r) => a + r.av, 0), l: 'Available' },
        { v: inUse.length, l: 'In use' },
        { v: rows.reduce((a, r) => a + r.dmg, 0), l: 'Damaged', tone: 'r' },
        { v: rows.filter((r) => r.av < r.par * 0.5).length, l: 'Sites short', tone: 'r' },
      ]} />
      <Card title="By facility">
        <Sub>Empty bags go back on the next feeder or backhaul.</Sub>
        <HT cols={['Facility', 'Available', 'In use#', 'Damaged#', 'Target#', '']}>
          {rows.map((r) => {
            const short = r.av < r.par * 0.5
            return (
              <tr key={r.k} className={short ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td>{STATIONS[r.k] ? stnName(r.k) : FCS[r.k].name}</Td>
                <Td className="min-w-[130px]"><UBar u={Math.round((r.av / r.par) * 100)} /><small>{r.av}</small></Td>
                <Td num>{r.use}</Td><Td num>{r.dmg}</Td><Td num>{r.par}</Td>
                <Td>{short && !readOnly && <Button small onClick={() => send(r.k)}>Send {r.par - r.av} empty bags</Button>}</Td>
              </tr>
            )
          })}
        </HT>
      </Card>
      <Card title="Bags in use">
        <HT cols={['Asset', 'Type', 'Bag', 'Location', 'Since']}>
          {inUse.slice(-20).reverse().map((m) => <tr key={m.id}><Td className="font-mono">{assetOf(m)}</Td><Td>{btOf(m)}</Td><Td className="font-mono">{bagOf(m)}</Td><Td>{m.st === 'In transit' ? 'In transit' : m.st === 'Received' ? bdest(m.to) : FCS[m.fc].name}</Td><Td>{fT(m.t)}</Td></tr>)}
        </HT>
      </Card>
    </>
  )
}
