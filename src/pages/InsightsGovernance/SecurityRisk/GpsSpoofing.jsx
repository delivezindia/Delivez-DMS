import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Cap, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { devOf, gpsClr, gpsEv, gpsInc, stnN } from './services/security.js'
import { ago, say, useBy } from './components/shared.jsx'

/* ---------- GPS spoofing ---------- */
export default function GpsSpoofing({ readOnly }) {
  const { stations } = useNetwork()
  const by = useBy()
  const toast = useToast()
  const E = gpsEv(stations)
  return (
    <>
      <PageHead title="GPS spoofing detection" sub="Location events that a real phone on a real road could not produce." />
      <Kpis items={[{ v: E.length, l: 'Open flags', tone: 'r' }, { v: E.filter((e) => e.sev === 'High').length, l: 'High severity', tone: 'r' }]} />
      <Card title="Flags">
        <Table empty cols={['Rider', 'Station', 'Signal', 'Detail', 'When', 'Severity', '']}>
          {E.map((e) => (
            <tr key={e.r + e.ty} className={e.sev === 'High' ? '[&>td]:bg-[#fde8ea]' : ''}>
              <Td><b>{e.r}</b><br /><small className="font-mono">{devOf(e.r).id}</small></Td>
              <Td>{stnN(e.k)}</Td>
              <Td>{e.ty}</Td>
              <Td><small>{e.d}</small></Td>
              <Td className="whitespace-nowrap">{ago(e.t)}</Td>
              <Td><Badge tone={e.sev === 'High' ? 'r' : 'y'}>{e.sev}</Badge></Td>
              <Td>{!readOnly && <div className="flex gap-1.5"><Button small onClick={() => say(toast, gpsClr(e, by))}>Explained</Button><Button small variant="red" onClick={() => say(toast, gpsInc(e, by))}>Open incident</Button></div>}</Td>
            </tr>
          ))}
        </Table>
        <Cap>Checks speed between pings, mock-location settings and coordinates that stop changing.</Cap>
      </Card>
    </>
  )
}
