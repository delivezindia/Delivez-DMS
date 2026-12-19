import { useNetwork } from '@/hooks/useNetwork.js'
import { NETWORK } from '@/data/network.js'
import { crewId, gm } from '@/data/hub.js'
import { Badge, Cap, Card, Kpis, PageHead, StatusBadge, Table, Td } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { inr } from '@/utils/format.js'
import { CASES, caseSync } from '@/pages/OrderToDelivery/CourierBags/services/bags.js'
import { hiVal, mName, privOf, revealed, tripOf } from './services/security.js'
import { useMe } from './components/shared.jsx'

/* ---------- Shipment security ---------- */
export default function ShipmentSecurity() {
  const { orders } = useNetwork()
  const { by, role } = useMe()
  caseSync()
  const L = orders.filter((o) => hiVal(o) && !['CXL', 'SPL', 'CON'].includes(o.st))
  const T = NETWORK.trips.filter((t) => t.sealOk === false)
  const B = CASES.filter((c) => c.type === 'Tamper')
  const pvN = (o) => (privOf(role).n || revealed(o, by) ? o.cust : mName(o.cust))
  return (
    <>
      <PageHead title="Shipment security" sub="High-value shipments with their seals and custody, and every tamper exception." />
      <Kpis items={[{ v: L.length, l: 'High-value shipments' }, { v: T.length, l: 'Trip seal exceptions', tone: 'r' }, { v: B.filter((c) => c.st !== 'Closed').length, l: 'Bag tamper cases', tone: 'r' }]} />
      <Card title="High-value shipments">
        <Table empty cols={['Shipment', 'Value#', 'Status', 'Seals', 'Custody now', 'Check']}>
          {L.map((o) => {
            const m = o.mf && gm(o.mf)
            const t = tripOf(o)
            const bad = (t && t.sealOk === false) || (m && m.deb && !m.deb.seal)
            const who = o.st === 'OFD' ? o.rider : o.st === 'LH' && t ? `${t.drv} · ${crewId(t)}` : o.st === 'DEL' ? `Customer: ${pvN(o)}` : o.ev.at(-1)?.loc
            return (
              <tr key={o.id} className={bad ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td><AwbLink o={o} /></Td>
                <Td num>{inr(o.val)}</Td>
                <Td><StatusBadge st={o.st} /></Td>
                <Td className="font-mono"><small>{m && m.seal ? `Bag ${m.seal}` : ''}{t && <><br />Trip {t.seal}</>}</small></Td>
                <Td><small>{who}</small></Td>
                <Td>{bad ? <Badge tone="r">Tamper exception</Badge> : <Badge tone="g">Intact</Badge>}</Td>
              </tr>
            )
          })}
        </Table>
        <Cap>Custody is the last confirmed holder. Full chain is on the bag custody screen.</Cap>
      </Card>
    </>
  )
}
