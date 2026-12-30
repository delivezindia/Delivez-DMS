import { Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { fmtN } from '@/utils/format.js'
import { addVehicle, baseName, clsName, clsOf, spec } from './services/fleet.js'
import { ClassTabs, useDrawer, useFleet } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveVehicleMaster } from './components/LiveFleet.jsx'

/* ---------- Vehicle master ---------- */
function SampleVehicleMaster({ readOnly }) {
  const { V, scopeStns: stations } = useFleet()
  const toast = useToast()
  const { node, VehLink } = useDrawer()
  return (
    <>
      <PageHead title={`${V.length} vehicles`} sub="Vehicle master: ownership, registration and specifications for every vehicle." actions={!readOnly && <Button onClick={() => toast(addVehicle(stations[0]))}>Add vehicle</Button>} />
      <ClassTabs />
      <Card title="Vehicle master">
        <Table cols={['Registration', 'Make and model', 'Class', 'Fuel', 'Year', 'Payload · GVW', 'Ownership', 'Base', 'Chassis', 'Registration doc']} empty>
          {V.map((f) => {
            const s = spec(f)
            return <tr key={f.id}><Td><VehLink v={f} /></Td><Td>{s.make}</Td><Td>{clsName(clsOf(f))}</Td><Td>{s.fuel}</Td><Td>{s.yr}</Td><Td>{fmtN(f.cap)} {f.cap > 50 ? 'kg' : 'drops'} · {s.gvw}</Td><Td>{f.own}</Td><Td>{baseName(f.base)}</Td><Td className="font-mono"><small>{s.chassis}</small></Td><Td><small>{s.rc}</small></Td></tr>
          })}
        </Table>
      </Card>
      {node}
    </>
  )
}

// api mode: the live screen (components/LiveFleet.jsx); otherwise the reference sample
export default function VehicleMaster(props) {
  return USE_API ? <LiveVehicleMaster {...props} /> : <SampleVehicleMaster {...props} />
}
