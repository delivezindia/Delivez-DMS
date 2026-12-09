import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { bagOf, dest, hubName } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { BINV, assetOf, btOf, siteInv } from './services/bags.js'
import { Bar } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { useBags } from './components/parts.jsx'

export default function BagInventory({ readOnly }) {
  const { bags, stations, cityOK } = useBags()
  const toast = useToast()
  const sites = [...Object.keys(FCS).filter((k) => cityOK(FCS[k].city)), ...stations]
  const inv = sites.map((k) => [k, siteInv(k)])
  const inUse = bags.filter((m) => m.ids.length && !m.deb && !m.xd && !m.rec)
  return (
    <>
      <PageHead title="Bag inventory" sub="Reusable bags across the network: available, in use and damaged at each facility, against the stock each site needs." />
      <Kpis items={[{ v: inv.reduce((a, [, x]) => a + x.av, 0), l: 'Available' }, { v: inUse.length, l: 'In use' }, { v: inv.reduce((a, [, x]) => a + x.dmg, 0), l: 'Damaged', tone: 'r' }, { v: inv.filter(([, x]) => x.av < x.par * 0.5).length, l: 'Sites short', tone: inv.some(([, x]) => x.av < x.par * 0.5) ? 'r' : '' }]} />
      <Card title="By facility">
        <Table cols={['Facility', 'Available', 'In use#', 'Damaged#', 'Target#', '']}>
          {inv.map(([k, x]) => (
            <tr key={k}>
              <Td><b>{hubName(k)}</b></Td>
              <Td className="min-w-[140px]"><Bar pct={(x.av / x.par) * 100} tone={x.av < x.par * 0.5 ? '#D40511' : undefined} /><small>{x.av}</small></Td>
              <Td num>{inUse.filter((m) => m.fc === k || m.to === k).length}</Td>
              <Td num>{x.dmg}</Td>
              <Td num>{x.par}</Td>
              <Td>{!readOnly && x.av < x.par * 0.5 && <Button small onClick={() => { BINV[k] = (BINV[k] || 0) + 40; bump(); toast(`40 empty bags dispatched to ${hubName(k)}`) }}>Send 40 empty bags</Button>}</Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Empty bags go back on the next feeder or backhaul.</p>
      </Card>
      <Card title="Bags in use">
        <Table cols={['Asset', 'Type', 'Bag', 'Location', 'Since']}>
          {inUse.slice(-20).reverse().map((m) => <tr key={m.id}><Td className="font-mono">{assetOf(m)}</Td><Td>{btOf(m)}</Td><Td className="font-mono">{bagOf(m)}</Td><Td>{m.st === 'In transit' ? 'In transit' : m.st === 'Received' ? dest(m.to) : m.fc}</Td><Td className="whitespace-nowrap">{fT(m.ct || m.t)}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
