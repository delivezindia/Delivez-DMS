import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, StatusBadge, Table, Td, useToast } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT } from '@/utils/format.js'
import { dupHold, dupNo, dupSets, mName } from './services/security.js'
import { say, useBy } from './components/shared.jsx'

/* ---------- Duplicate shipments ---------- */
export default function DuplicateShipments({ readOnly }) {
  const { orders } = useNetwork()
  const by = useBy()
  const toast = useToast()
  const G = dupSets(orders)
  const open = G.filter((g) => g.open)
  return (
    <>
      <PageHead title="Duplicate shipment detection" sub="Catches the same order arriving twice from OMS or WMS, or the same customer order created twice, before both are delivered." />
      <Kpis items={[{ v: open.length, l: 'Duplicate groups to review', tone: open.length ? 'r' : undefined }, { v: orders.filter((o) => o.dupHold && o.hold).length, l: 'Held as duplicate', to: '/exceptions-ndr/shipment-interception' }]} />
      <Card title="Possible duplicates">
        {G.length ? (
          <Table cols={['Pattern', 'Shipments', '']}>
            {G.map((g) => (
              <tr key={g.L.map((o) => o.id).join()}>
                <Td>{g.pat}</Td>
                <Td>
                  {g.L.map((o, i) => (
                    <div key={o.id} className="flex flex-wrap items-center gap-1.5 py-0.5 text-[13.5px]">
                      {o.awb ? <AwbLink o={o} /> : <span className="font-mono">{o.id}</span>} <StatusBadge st={o.st} /> {o.ref} · {mName(o.cust)} · {fT(o.created)}
                      {i === 0 ? <Badge tone="g">First</Badge> : o.dupHold && o.hold ? <Badge tone="y">Held</Badge> : null}
                    </div>
                  ))}
                </Td>
                <Td>{!readOnly && g.open && (
                  <div className="flex flex-col items-start gap-1">
                    <Button small variant="red" onClick={() => say(toast, dupHold(g, by))}>Hold later copies</Button>
                    <Button small onClick={() => say(toast, dupNo(g, by))}>Not a duplicate</Button>
                  </div>
                )}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No duplicates found</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Held copies are kept out of dispatch and are listed in Exceptions › Shipment interception, where they can be released.</p>
      </Card>
    </>
  )
}
