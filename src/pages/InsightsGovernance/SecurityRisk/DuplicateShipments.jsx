import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Cap, Card, Kpis, PageHead, StatusBadge, Table, Td, useToast } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT } from '@/utils/format.js'
import { dupHold, dupNo, dupSets, mName, privOf, revealed } from './services/security.js'
import { say, useMe } from './components/shared.jsx'

/* ---------- Duplicate shipments ---------- */
export default function DuplicateShipments({ readOnly }) {
  const { orders } = useNetwork()
  const { by, role } = useMe()
  const toast = useToast()
  const D = dupSets(orders)
  const pvN = (o) => (privOf(role).n || revealed(o, by) ? o.cust : mName(o.cust))
  return (
    <>
      <PageHead title="Duplicate shipment detection" sub="Catches the same order arriving twice from OMS or WMS, or the same customer order created twice, before both are delivered." />
      <Kpis items={[{ v: D.length, l: 'Duplicate groups', tone: D.length ? 'r' : undefined }, { v: orders.filter((o) => o.dupHold).length, l: 'Held as duplicate' }]} />
      <Card title="Possible duplicates">
        <Table empty cols={['Pattern', 'Shipments', '']}>
          {D.map(([w, g]) => (
            <tr key={w + g.map((o) => o.id).join()}>
              <Td>{w}</Td>
              <Td>
                {g.map((o) => (
                  <div key={o.id} className="flex flex-wrap items-center gap-1.5 py-0.5">
                    <AwbLink o={o} /> <StatusBadge st={o.st} /> <small>{o.ref} · {pvN(o)} · {fT(o.created)}</small>
                  </div>
                ))}
              </Td>
              <Td>{!readOnly && (
                <div className="flex gap-1.5">
                  <Button small variant="primary" onClick={() => say(toast, dupHold(g.slice(1), by))}>Hold later copies</Button>
                  <Button small onClick={() => say(toast, dupNo(g, by))}>Not a duplicate</Button>
                </div>
              )}</Td>
            </tr>
          ))}
        </Table>
        <Cap>OMS and WMS messages also carry idempotency keys, so a repeated message is never executed twice (see Integrations › Monitoring centre).</Cap>
      </Card>
    </>
  )
}
