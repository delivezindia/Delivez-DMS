import { Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { util } from './services/fleet.js'
import { Bar, ClassTabs, useFleet } from './components/parts.jsx'

/* ---------- Vehicle utilisation ---------- */
export default function VehicleUtilisation() {
  const { V } = useFleet()
  const U = V.map((f) => ({ f, u: util(f) })).sort((a, b) => a.u.u - b.u.u)
  const avg = U.length ? Math.round(U.reduce((a, x) => a + x.u.u, 0) / U.length) : 0
  return (
    <>
      <PageHead title="Vehicle utilisation" sub="Operating hours, idle time and kilometres for every vehicle, against 12 available hours a day." />
      <ClassTabs />
      <Kpis items={[{ v: `${avg}%`, l: 'Average utilisation' }, { v: U.filter((x) => x.u.u < 30).length, l: 'Under 30%', tone: 'r' }, { v: `${U.length ? (U.reduce((a, x) => a + x.u.idle, 0) / U.length).toFixed(1) : 0} h`, l: 'Idle hours a day' }]} />
      <Card title="By vehicle">
        <Table cols={['Vehicle', 'Operating h/day#', 'Idle h/day#', 'Km/day#', 'Utilisation']}>
          {U.map(({ f, u }) => <tr key={f.id}><Td className="font-mono text-[13px]">{f.id}<br /><small className="font-sans text-muted">{f.t}</small></Td><Td num>{u.op}</Td><Td num className={u.idle > 2 ? 'font-semibold text-accent' : ''}>{u.idle}</Td><Td num>{u.km}</Td><Td><Bar p={u.u} warn={u.u < 30} /></Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
