import { Link, useNavigate } from 'react-router-dom'
import { MFS, bagOf, dest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { BAG_UI, bagAge, caseOpen } from './services/bags.js'
import { useBags } from './components/parts.jsx'

export default function BagAgeing({ readOnly }) {
  useBags()
  const toast = useToast()
  const navigate = useNavigate()
  const L = MFS.map((m) => [m, bagAge(m)]).filter(([, a]) => a).sort((a, b) => b[1].h - a[1].h)
  return (
    <>
      <PageHead title={`${L.length} bags stuck`} sub="Bags that have stayed at one step longer than the limit: open 12 h, waiting to seal 2 h, sealed but not loaded 6 h, arrived but not de-bagged 4 h, or in transit past ETA." />
      <Card title="Ageing bags">
        {L.length ? (
          <Table cols={['Bag', 'Where', 'Problem', 'Stuck for', '']}>
            {L.map(([m, a]) => (
              <tr key={m.id} className={a.h > 24 ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td className="font-mono">{bagOf(m)}</Td>
                <Td>{['Received', 'In transit'].includes(m.st) ? dest(m.to) : m.fc}</Td>
                <Td>{a.why}</Td>
                <Td className={a.h > 24 ? 'font-semibold text-accent' : ''}>{a.h < 48 ? `${a.h.toFixed(1)} h` : `${(a.h / 24).toFixed(1)} d`}</Td>
                <Td>
                  {!readOnly && m.st === 'Received' && <Button small onClick={() => { BAG_UI.dbg = m.id; navigate('/courier-bags/de-bagging') }}>De-bag</Button>}
                  {m.st === 'Closed' && <Link to="/transport-management/freight-consolidation" className="font-semibold text-info">Find a vehicle</Link>}
                  {!readOnly && m.st === 'In transit' && <Button small onClick={() => { caseOpen(m, 'Lost bag', 'Reported missing by operations'); bump(); toast('Lost bag case opened'); navigate('/courier-bags/bag-investigation') }}>Open lost bag case</Button>}
                </Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No bags past their limit</Empty>}
      </Card>
    </>
  )
}
