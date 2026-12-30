import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fmtN } from '@/utils/format.js'
import { FLEET_UI, clsOf, tyreReplace, tyres } from './services/fleet.js'
import { ClassTabs, useFleet } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveTyreManagement } from './components/LiveFleetRecords.jsx'

/* ---------- Tyre management ---------- */
function SampleTyreManagement({ readOnly }) {
  const { V } = useFleet()
  const toast = useToast()
  const L = V.filter((f) => clsOf(f) !== '2W' || FLEET_UI.cls === '2W')
  const T = L.map((f) => ({ f, t: tyres(f) }))
  const all = T.flatMap((x) => x.t)
  const show = T.filter((x) => x.t.some((y) => y.due || y.tread < 4)).slice(0, 15)
  return (
    <>
      <PageHead title="Tyre management" sub="Every tyre by position with distance run, tread depth and replacement due." />
      <ClassTabs />
      <Kpis items={[{ v: all.length, l: 'Tyres tracked' }, { v: all.filter((y) => y.due).length, l: 'Replace now', tone: 'r' }, { v: all.filter((y) => !y.due && y.tread < 4).length, l: 'Below 4 mm' }]} />
      {show.map(({ f, t }) => (
        <Card key={f.id} title={`${f.id} · ${f.t} · ${fmtN(f.odo)} km`}>
          <Table cols={['Position', 'Tyre ID', 'Run#', 'Tread', 'Status', '']}>
            {t.map((y) => (
              <tr key={y.i} className={y.due ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td>{y.pos}</Td><Td className="font-mono">{y.id}</Td><Td num>{fmtN(y.used)} km</Td><Td>{y.tread} mm</Td>
                <Td><Badge tone={y.due ? 'r' : y.tread < 4 ? 'y' : 'g'}>{y.due ? 'Replace' : y.tread < 4 ? 'Watch' : 'Good'}</Badge></Td>
                <Td>{!readOnly && (y.due || y.tread < 4) && <Button small onClick={() => toast(tyreReplace(f, y.i))}>Replace</Button>}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      ))}
      <p className="text-[13.5px] text-muted">Showing vehicles with tyres to replace or watch. Replace at 2.5 mm tread or at rated life.</p>
    </>
  )
}

// api mode: the live screen (components/LiveFleetRecords.jsx); otherwise the reference sample
export default function TyreManagement(props) {
  return USE_API ? <LiveTyreManagement {...props} /> : <SampleTyreManagement {...props} />
}
