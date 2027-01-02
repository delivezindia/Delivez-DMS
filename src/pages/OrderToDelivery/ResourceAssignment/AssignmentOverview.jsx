import { USE_API } from '@/config/env.js'
import { useNavigate } from 'react-router-dom'
import { dest, tripWt } from '@/data/hub.js'
import { Badge, Card, Empty, Kpis, LinkBtn, PageHead, Table, Td } from '@/components/ui'
import { fT, fmtN } from '@/utils/format.js'
import { CBK, RA_UI, raDrvOk, raNeedCo, raVehOk } from './services/resource.js'
import { Pipeline, hubLabel, useRA } from './components/parts.jsx'
import { LiveAssignmentOverview } from './components/LiveResource.jsx'

export default function AssignmentOverview(props) {
  return USE_API ? <LiveAssignmentOverview {...props} /> : <SampleAssignmentOverview {...props} />
}

function SampleAssignmentOverview() {
  const { T } = useRA()
  const navigate = useNavigate()
  const go = (t, p) => { RA_UI.rat = t.id; navigate(`/resource-assignment/${p}`) }
  return (
    <>
      <PageHead title="Resource assignment" sub="Match a vehicle to every planned trip, assign a qualified driver, and book third-party carriers with their AWBs and manifests." />
      <Pipeline T={T} cur="" />
      <Kpis items={[
        { v: T.filter((t) => !raVehOk(t)).length, l: 'Trips without a matched vehicle', to: '/resource-assignment/vehicle-matching' },
        { v: T.filter((t) => !raDrvOk(t)).length, l: 'Trips without a confirmed driver', to: '/resource-assignment/driver-assignment' },
        { v: T.filter(raNeedCo).length, l: 'Long trips needing two drivers' },
        { v: CBK.filter((b) => b.st === 'Booked').length, l: 'Carrier bookings awaiting handover', to: '/resource-assignment/awb-carrier-booking' },
      ]} />
      <Card title="Planned trips">
        {T.length ? (
          <Table cols={['Trip', 'Lane', 'Load', 'Departs', 'Vehicle', 'Driver']}>
            {T.map((t) => (
              <tr key={t.id}>
                <Td className="font-mono">{t.id}</Td>
                <Td>{hubLabel(t.fc)} → {dest(t.to)}<br /><small>{t.kind} · {t.hrs} h</small></Td>
                <Td>{fmtN(tripWt(t))} kg</Td>
                <Td>{fT(t.etd)}</Td>
                <Td>{raVehOk(t) ? <Badge tone="g">{t.veh}</Badge> : <LinkBtn onClick={() => go(t, 'vehicle-matching')}>Match vehicle</LinkBtn>}</Td>
                <Td>{raDrvOk(t) ? <Badge tone="g">{t.drv}{t.drv2 ? ` + ${t.drv2}` : ''}</Badge> : <LinkBtn onClick={() => go(t, 'driver-assignment')}>Assign driver</LinkBtn>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No planned trips in this scope. Plan trips in Outbound dispatch.</Empty>}
      </Card>
    </>
  )
}
