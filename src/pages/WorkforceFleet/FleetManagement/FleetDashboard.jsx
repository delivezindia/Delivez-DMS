import { NETWORK } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD, fmtN, inr } from '@/utils/format.js'
import { FLEET_UI, VCLS, clsOf, daysTo, fInfo, inspQuick, isEV } from './services/fleet.js'
import { Bar, useDrawer, useFleet } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveFleetDashboard } from './components/LiveFleet.jsx'

/* ---------- Fleet dashboard ---------- */
function SampleFleetDashboard({ readOnly }) {
  const { V } = useFleet()
  const { V: ALL } = useFleet(false)
  const { node, VehLink } = useDrawer()
  const toast = useToast()
  const I = V.map((f) => ({ f, i: fInfo(f) }))
  const A = ALL.map((f) => ({ f, i: fInfo(f) }))
  const exp = ALL.filter((f) => daysTo(f.ins) < 30 || daysTo(f.fit) < 30).length
  return (
    <>
      <PageHead title="Fleet dashboard" sub="Every vehicle type in scope with availability, driver, location, load, energy, maintenance, documents, inspection and operating cost." />
      <Kpis items={[
        { v: ALL.length, l: 'Vehicles' }, { v: A.filter((x) => x.i.av[0] === 'Available').length, l: 'Available' }, { v: A.filter((x) => x.i.av[0] === 'In use').length, l: 'In use' },
        { v: A.filter((x) => x.i.av[0] === 'In workshop').length, l: 'In workshop', tone: 'r' }, { v: exp, l: 'Documents expiring', tone: exp ? 'r' : undefined },
        { v: inr(A.reduce((a, x) => a + x.i.cost, 0)), l: 'Operating cost · period' },
      ]} />
      <div className="mb-4 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
        {[['', 'All types', ''], ...VCLS].map(([k, l, d]) => (
          <button key={k || 'all'} onClick={() => { FLEET_UI.cls = k; bump() }} className={`rounded-lg border p-2.5 text-left ${FLEET_UI.cls === k ? 'border-ink bg-brand/15' : 'border-line bg-panel hover:border-ink'}`}>
            <b className="font-display text-2xl">{k ? ALL.filter((f) => clsOf(f) === k).length : ALL.length}</b><br /><b className="text-[13.5px]">{l}</b>{d && <><br /><small className="text-muted">{d}</small></>}
          </button>
        ))}
      </div>
      <Card title={`${V.length} vehicles`}>
        <Table cols={['Vehicle', 'Status', 'Driver', 'Current hub', 'GPS', 'Trips#', 'Payload', 'Fuel / battery', 'Maintenance', 'Insurance', 'Inspection', 'Cost#']} empty>
          {I.map(({ f, i }) => {
            const left = f.next - f.odo
            return (
              <tr key={f.id}>
                <Td><VehLink v={f} /><br /><small className="text-muted">{f.t}{f.spec ? ` · ${f.spec.split(' · ')[0]}` : ''}</small></Td>
                <Td><Badge tone={i.av[1]}>{i.av[0]}</Badge></Td><Td>{i.drv}</Td><Td className="text-[13px]">{i.hub}</Td>
                <Td className="text-[12.5px]">{i.gps}<br /><small className="text-muted">ping {i.ping} min ago</small></Td>
                <Td num>{clsOf(f) === '2W' ? `${NETWORK.drs.filter((d) => d.rider === f.who).length} runs` : i.tr.length}</Td>
                <Td><Bar p={i.pay} /></Td>
                <Td className={i.lvl < 25 ? 'font-semibold text-accent' : ''}>{i.lvl}% <small>{isEV(f) ? 'battery' : 'fuel'}</small></Td>
                <Td className={left < 500 ? 'font-semibold text-[#b06000]' : ''}>{left < 0 ? 'Overdue' : `Service in ${fmtN(left)} km`}</Td>
                <Td className={daysTo(f.ins) < 0 ? 'font-semibold text-accent' : daysTo(f.ins) < 30 ? 'font-semibold text-[#b06000]' : ''}>{daysTo(f.ins) < 0 ? 'Expired' : fD(f.ins)}</Td>
                <Td>{i.insp ? <Badge tone="g">Done today</Badge> : !readOnly && <Button small onClick={() => toast(inspQuick(f))}>Record</Button>}</Td>
                <Td num>{inr(i.cost)}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Payload is the average load of the vehicle's trips, or current drops for two-wheelers. Cost uses per-km rates by vehicle type.</p>
      </Card>
      {node}
    </>
  )
}

// api mode: the live screen (components/LiveFleet.jsx); otherwise the reference sample
export default function FleetDashboard(props) {
  return USE_API ? <LiveFleetDashboard {...props} /> : <SampleFleetDashboard {...props} />
}
