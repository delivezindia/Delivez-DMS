import { USE_API } from '@/config/env.js'
import { LiveBagTransfer } from './components/LiveBagsHub.jsx'
import { Link } from 'react-router-dom'
import { SCAN, bagOf, crewId, gm } from '@/data/hub.js'
import { Card, Empty, PageHead, Td } from '@/components/ui'
import { HT, Sub } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { fT } from '@/utils/format.js'
import { useBags } from './components/parts.jsx'

export default function BagTransfer(props) {
  return USE_API ? <LiveBagTransfer {...props} /> : <SampleBagTransfer {...props} />
}

function SampleBagTransfer() {
  const { TR } = useBags()
  const T = TR.filter((t) => t.st !== 'Arrived' || Date.now() - t.arr < 24 * 36e5).slice(-15).reverse()
  const rows = T.flatMap((t) => (t.mfs || []).map(gm).filter(Boolean).map((m) => [t, m]))
  return (
    <>
      <PageHead title="Bag transfer" sub="Dispatch scan of every bag onto the vehicle, with the vehicle, driver and the custody handover." />
      <Card title="Bags on vehicles">
        <Sub>Dispatch scans and driver custody are captured in Hub Operations › Inbound and outbound scanning.</Sub>
        {T.length ? (
          <HT cols={['Bag', 'Trip', 'Vehicle', 'Driver', 'Dispatch scan', 'Custody']}>
            {rows.map(([t, m]) => {
              const sc = (SCAN[`o${t.id}`]?.bags || []).includes(bagOf(m)) || !!t.hov?.ok
              return (
                <tr key={t.id + m.id}>
                  <Td className="font-mono">{bagOf(m)}<br /><small>seal {m.seal}</small></Td>
                  <Td className="font-mono">{t.id}<br /><small className="font-sans">{t.st}</small></Td>
                  <Td className="font-mono"><small>{t.veh}</small><br /><small>{t.vt}</small></Td>
                  <Td>{t.drv}<br /><small className="font-mono">{crewId(t)}</small></Td>
                  <Td>{sc ? <><span className="font-semibold text-ok">Scanned</span>{t.hov?.ok && <><br /><small>{fT(t.hov.ok)}</small></>}</> : <span className="font-semibold text-[#b26b00]">Not scanned</span>}</Td>
                  <Td>{t.hov?.ok ? <span className="font-semibold text-ok">Accepted by driver</span> : t.st === 'Planned' ? <Link to="/hub-operations/inbound-and-outbound-scanning" className="font-semibold text-info">Scan and hand over</Link> : t.dep ? `Departed ${fT(t.dep)}` : '—'}</Td>
                </tr>
              )
            })}
          </HT>
        ) : <Empty>No bags on vehicles</Empty>}
      </Card>
    </>
  )
}
