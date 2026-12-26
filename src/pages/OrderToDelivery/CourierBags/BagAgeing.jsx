import { Link, useNavigate } from 'react-router-dom'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { MFS, bagOf } from '@/data/hub.js'
import { Button, Card, PageHead, Td } from '@/components/ui'
import { HT } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { BAG_UI, bagAge, bdest, caseOpen } from './services/bags.js'
import { P, useBags } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveBagAgeing } from './components/LiveBags.jsx'

function SampleBagAgeing({ readOnly }) {
  useBags()
  const navigate = useNavigate()
  const A = MFS.map((m) => [m, bagAge(m)]).filter(([, a]) => a).sort((a, b) => b[1].h - a[1].h)
  return (
    <>
      <PageHead title={`${A.length} bags stuck`} sub="Bags that have stayed at one step longer than the limit: open 12 h, waiting to seal 2 h, sealed but not loaded 6 h, arrived but not de-bagged 4 h, or in transit past ETA." />
      <Card title="Ageing bags">
        <HT cols={['Bag', 'Where', 'Problem', 'Stuck for', '']}>
          {A.map(([m, a]) => (
            <tr key={m.id} className={a.h > 24 ? '[&>td]:bg-[#fde8ea]' : ''}>
              <Td className="font-mono">{bagOf(m)}</Td>
              <Td>{m.st === 'Received' || m.st === 'In transit' ? bdest(m.to) : FCS[m.fc].name}</Td>
              <Td>{a.why}</Td>
              <Td className={a.h > 24 ? 'font-semibold text-accent' : ''}>{a.h < 48 ? `${Math.round(a.h)} h` : `${Math.round(a.h / 24)} d`}</Td>
              <Td>
                {m.st === 'Received' ? !readOnly && <Button small onClick={() => { Object.assign(BAG_UI, { dbg: m.id, dbs: new Set(), dbx: [], dbseal: '' }); navigate(`${P}de-bagging`) }}>De-bag</Button>
                  : m.st === 'Closed' ? <Link to="/transport-management/freight-consolidation" className="font-semibold text-info">Find a vehicle</Link>
                    : m.st === 'In transit' && !readOnly ? <Button small onClick={() => { caseOpen(m, 'Lost bag', 'Reported missing by operations'); navigate(`${P}bag-investigation`) }}>Open lost bag case</Button> : null}
              </Td>
            </tr>
          ))}
        </HT>
      </Card>
    </>
  )
}

// api mode: the same screen on the WMS bags (through the DMS server)
export default function BagAgeing(props) {
  return USE_API ? <LiveBagAgeing {...props} /> : <SampleBagAgeing {...props} />
}
