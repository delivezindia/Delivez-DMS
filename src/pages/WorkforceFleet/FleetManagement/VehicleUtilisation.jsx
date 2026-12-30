import { Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fmtN } from '@/utils/format.js'
import { util } from './services/fleet.js'
import { Bar, ClassTabs, useFleet } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveVehicleUtilisation } from './components/LiveFleet.jsx'

/* ---------- Vehicle utilisation ---------- */
function SampleVehicleUtilisation() {
  const { V } = useFleet()
  const U = V.map((f) => ({ f, u: util(f) })).sort((a, b) => a.u.u - b.u.u)
  const avg = U.length ? Math.round(U.reduce((a, x) => a + x.u.u, 0) / U.length) : 0
  return (
    <>
      <PageHead title="Vehicle utilisation" sub="Operating hours, idle time and kilometres for every vehicle, against 12 available hours a day." />
      <ClassTabs />
      <Kpis items={[{ v: `${avg}%`, l: 'Average utilisation' }, { v: U.filter((x) => x.u.u < 30).length, l: 'Under 30%', tone: 'r' }, { v: `${fmtN(U.reduce((a, x) => a + x.u.idle, 0))} h`, l: 'Idle hours a day' }]} />
      <Card title="By vehicle">
        <Table cols={['Vehicle', 'Operating h/day', 'Idle h/day', 'Km/day', 'Utilisation']} empty>
          {U.map(({ f, u }) => <tr key={f.id}><Td className="font-mono text-[13px]">{f.id}<br /><small className="font-sans text-muted">{f.t}</small></Td><Td num>{u.op}</Td><Td num className={u.idle > 2 ? 'font-semibold text-accent' : ''}>{u.idle}</Td><Td num>{fmtN(u.km)}</Td><Td><Bar p={u.u} /></Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Idle means engine on but not moving. Low-utilisation vehicles are candidates to move to busier stations or return to the lessor.</p>
      </Card>
    </>
  )
}

// api mode: the live screen (components/LiveFleet.jsx); otherwise the reference sample
export default function VehicleUtilisation(props) {
  return USE_API ? <LiveVehicleUtilisation {...props} /> : <SampleVehicleUtilisation {...props} />
}
