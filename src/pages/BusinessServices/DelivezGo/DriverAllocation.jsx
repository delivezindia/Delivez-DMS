import { STATIONS } from '@/config/scope.js'
import { Badge, Button, Card, Table, Td, useToast } from '@/components/ui'
import { drivers, go } from './services/go.js'
import { GoHead, GoSum, useGo } from './components/parts.jsx'
import { say } from './components/shared.jsx'

/* ---------- Driver allocation ---------- */
export default function DriverAllocation({ readOnly }) {
  const { b } = useGo()
  const toast = useToast()
  const L = drivers(b)
  return (
    <>
      <GoHead title="Driver allocation" sub="Eligible Delivez employees for the vehicle category, with availability and distance from pickup." b={b} />
      <GoSum b={b} />
      <Card title="Eligible employees">
        <p className="-mt-1.5 mb-2.5 text-[13.5px] text-muted">{b.st === 'Requested' ? 'Nearest available employee first.' : `Allocated to ${b.drv}.`}</p>
        <Table cols={['Employee', 'Licence', 'Availability', 'Distance to pickup#', '']}>
          {L.map((d) => (
            <tr key={d.n}>
              <Td><b>{d.n}</b>{d.stn && <><br /><small className="text-muted">{STATIONS[d.stn].name}</small></>}</Td>
              <Td>{d.lic}</Td>
              <Td><Badge tone={d.off ? 'r' : d.busy ? 'y' : 'g'}>{d.off ? 'Off duty' : d.busy ? 'On a trip' : 'Available'}</Badge></Td>
              <Td num>{d.km} km</Td>
              <Td>{d.ok && b.st === 'Requested' && !readOnly && <Button small variant="primary" onClick={() => say(toast, go.alloc(b, d.n))}>Allocate</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
