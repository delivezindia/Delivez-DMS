import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { clsOf, tyreReplace, tyres } from './services/fleet.js'
import { ClassTabs, useFleet } from './components/parts.jsx'

/* ---------- Tyre management ---------- */
export default function TyreManagement({ readOnly }) {
  const { V } = useFleet()
  const toast = useToast()
  const L = V.filter((f) => clsOf(f) !== '2W' || V.every((x) => clsOf(x) === '2W'))
  const T = L.map((f) => ({ f, t: tyres(f) }))
  const all = T.flatMap((x) => x.t)
  const show = T.filter((x) => x.t.some((y) => y.due || y.tread < 4)).slice(0, 15)
  return (
    <>
      <PageHead title="Tyre management" sub="Every tyre by position with distance run, tread depth and replacement due." />
      <ClassTabs />
      <Kpis items={[{ v: all.length, l: 'Tyres tracked' }, { v: all.filter((y) => y.due).length, l: 'Replace now', tone: 'r' }, { v: all.filter((y) => y.tread < 4).length, l: 'Below 4 mm' }]} />
      {!show.length && <Empty>Every tyre is in good condition</Empty>}
      {show.map(({ f, t }) => (
        <Card key={f.id} title={`${f.id} · ${f.t} · ${f.odo.toLocaleString('en-IN')} km`}>
          <Table cols={['Position', 'Tyre ID', 'Run#', 'Tread (mm)', 'Status', '']}>
            {t.map((y) => (
              <tr key={y.i}>
                <Td>{y.pos}</Td><Td className="font-mono">{y.id}</Td><Td num>{y.used.toLocaleString('en-IN')} km</Td><Td>{y.tread}</Td>
                <Td><Badge tone={y.due ? 'r' : y.tread < 4 ? 'y' : 'g'}>{y.due ? 'Replace' : y.tread < 4 ? 'Watch' : 'Good'}</Badge></Td>
                <Td>{!readOnly && (y.due || y.tread < 4) && <Button small onClick={() => toast(tyreReplace(f, y.i))}>Replace</Button>}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      ))}
      <p className="text-[13.5px] text-muted">Replace at 2.5 mm tread or at rated life.</p>
    </>
  )
}
