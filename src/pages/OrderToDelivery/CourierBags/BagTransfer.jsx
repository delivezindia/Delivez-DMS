import { Link } from 'react-router-dom'
import { NETWORK } from '@/data/network.js'
import { SCAN, bagOf, crewId, gm } from '@/data/hub.js'
import { Card, Empty, PageHead, Table, Td } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { useBags } from './components/parts.jsx'

export default function BagTransfer() {
  const { cityOK } = useBags()
  const T = NETWORK.trips.filter((t) => t.mfs?.length && cityOK(t.from) && (t.st !== 'Arrived' || Date.now() - (t.arr || 0) < 864e5)).slice(-15)
  const rows = T.flatMap((t) => t.mfs.map(gm).filter(Boolean).map((m) => [m, t]))
  return (
    <>
      <PageHead title="Bag transfer" sub="Dispatch scan of every bag onto the vehicle, with the vehicle, driver and the custody handover." />
      <Card title="Bags on vehicles">
        {rows.length ? (
          <Table cols={['Bag', 'Trip', 'Vehicle', 'Driver', 'Dispatch scan', 'Custody']}>
            {rows.map(([m, t]) => {
              const scanned = t.hov?.ok || t.dep || SCAN[`o${t.id}`]?.bags.includes(bagOf(m))
              return (
                <tr key={m.id}>
                  <Td className="font-mono">{bagOf(m)}<br /><small className="text-muted">{m.seal}</small></Td>
                  <Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{t.st}</small></Td>
                  <Td className="font-mono">{t.veh}<br /><small className="font-sans text-muted">{t.vt}</small></Td>
                  <Td>{t.drv}<br /><small className="text-muted">{crewId(t)}</small></Td>
                  <Td>{scanned ? <>Scanned{t.hov?.ok && <><br /><small className="text-muted">{fT(t.hov.ok)}</small></>}</> : <span className="text-[#b35c00]">Not scanned</span>}</Td>
                  <Td>{t.hov?.ok && t.st === 'Planned' ? 'Accepted by driver' : t.st === 'Planned' ? <Link to="/hub-operations/inbound-and-outbound-scanning" className="font-semibold text-info">Scan and hand over</Link> : t.dep ? `Departed ${fT(t.dep)}` : '—'}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No bags on vehicles</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Dispatch scans and driver custody are captured in Hub Operations › Inbound and outbound scanning.</p>
      </Card>
    </>
  )
}
