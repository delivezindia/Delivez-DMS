import { Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { addVehicle, baseName, clsName, clsOf, spec } from './services/fleet.js'
import { ClassTabs, useDrawer, useFleet } from './components/parts.jsx'

/* ---------- Vehicle master ---------- */
export default function VehicleMaster({ readOnly }) {
  const { V, stations } = useFleet()
  const toast = useToast()
  const { node, VehLink } = useDrawer()
  return (
    <>
      <PageHead title={`${V.length} vehicles`} sub="Vehicle master: ownership, registration and specifications for every vehicle." actions={!readOnly && stations.length > 0 && <Button variant="primary" onClick={() => toast(addVehicle(stations[0]))}>Add vehicle</Button>} />
      <ClassTabs />
      <Card title="Vehicle master">
        <Table cols={['Registration', 'Make and model', 'Class', 'Fuel', 'Year', 'Payload · GVW', 'Ownership', 'Base', 'Chassis', 'Registration doc']}>
          {V.map((f) => {
            const s = spec(f)
            return <tr key={f.id}><Td><VehLink v={f} /></Td><Td>{s.make}</Td><Td>{clsName(clsOf(f))}</Td><Td>{s.fuel}</Td><Td>{s.yr}</Td><Td>{f.cap} {clsOf(f) === '2W' ? 'drops' : 'kg'} · {s.gvw}</Td><Td>{f.own}</Td><Td>{baseName(f.base)}</Td><Td className="font-mono text-[12.5px]">{s.chassis}</Td><Td className="text-[13px]">{s.rc}</Td></tr>
          })}
        </Table>
      </Card>
      {node}
    </>
  )
}
