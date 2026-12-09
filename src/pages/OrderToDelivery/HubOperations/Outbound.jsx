import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { VCAP, VCOST } from '@/data/network.js'
import { MFS, bagOf, dest, loadOk, tripWt } from '@/data/hub.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, StatusBadge, Table, Td, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { inr } from '@/utils/format.js'
import { startTrip } from './services/hubOps.js'
import { Bar, useHub } from './components/parts.jsx'

export default function Outbound({ readOnly }) {
  const { orders, trips, drs, cityOK } = useHub()
  const toast = useToast()
  const planned = trips.filter((t) => t.st === 'Planned')
  const waiting = MFS.filter((m) => m.st === 'Closed' && !m.trip && cityOK(m.fc.split('-')[0]))
  const hl = orders.filter((o) => o.hl && o.st !== 'DEL')
  const dispatch = (t) => (startTrip(t) ? toast(`${t.id} scanned and departed`) : toast(`${t.id}: dispatch blocked · finish the warehouse handover first`, true))

  return (
    <>
      <PageHead title="Outbound" sub="Everything leaving: shipments to bag, bags waiting for a vehicle, trips ready to depart and riders out." />
      <Card title="Load validation before dispatch">
        {planned.length ? (
          <Table cols={['Trip', 'Vehicle', 'Bags#', 'Load', 'Handover', 'Verdict', '']}>
            {planned.map((t) => {
              const w = tripWt(t)
              const cap = VCAP[t.vt] || 5000
              const ok = loadOk(t)
              return (
                <tr key={t.id} className={ok ? '' : '[&>td]:bg-[#fde8ea]'}>
                  <Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{dest(t.to)}</small></Td>
                  <Td className="font-mono">{t.veh}<br /><small className="font-sans text-muted">{t.vt} · {cap.toLocaleString('en-IN')} kg</small></Td>
                  <Td num>{(t.mfs || []).length}</Td>
                  <Td className="min-w-[120px]"><Bar pct={(w / cap) * 100} /><small>{w} kg</small></Td>
                  <Td>{t.handover ? <Badge tone="g">Confirmed</Badge> : <Badge tone="y">Pending</Badge>}</Td>
                  <Td>{!ok ? <Badge tone="r">Overloaded · re-plan</Badge> : t.handover ? <Badge tone="g">Cleared to dispatch</Badge> : 'Waiting for handover'}</Td>
                  <Td>{!readOnly && ok && (t.handover ? <Button small variant="primary" onClick={() => dispatch(t)}>Dispatch</Button> : <Link to="/hub-operations/warehouse-handover" className="font-semibold text-info">Handover</Link>)}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No trips planned</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">A trip is dispatched only when its load fits the vehicle and the warehouse handover is confirmed.</p>
      </Card>
      {hl.length > 0 && (
        <Card title="Hyperlocal bypass">
          <Table cols={['Shipment', 'Route', 'Status', 'Saved']}>
            {hl.map((o) => <tr key={o.id}><Td><ShipLink o={o} /></Td><Td>{o.fc} → customer</Td><Td><StatusBadge st={o.st} /></Td><Td>≈3 h · {inr((VCOST['14 ft'] * 35) / 12)}</Td></tr>)}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">No feeder trip, no station inbound: shipments leave the FC with the rider.</p>
        </Card>
      )}
      <Kpis
        items={[
          { v: orders.filter((o) => o.st === 'RTD').length, l: 'To bag', to: '/hub-operations/sorting' },
          { v: waiting.length, l: 'Bags without vehicle', to: '/outbound-dispatch' },
          { v: planned.length, l: 'Trips to depart', to: '/hub-operations/warehouse-handover' },
          { v: drs.filter((d) => d.st === 'Open').length, l: 'Riders out', to: '/lastmile-dispatch/riders-on-run' },
        ]}
      />
      <Card title="Trips ready to depart">
        {planned.length ? (
          <Table cols={['Trip', 'Lane', 'Vehicle', 'Bags#', '']}>
            {planned.map((t) => <tr key={t.id}><Td className="font-mono">{t.id}</Td><Td>{t.from} → {STATIONS[t.to]?.name ?? t.to}</Td><Td className="font-mono">{t.veh}</Td><Td num>{(t.mfs || []).length}</Td><Td>{!readOnly && <Button small onClick={() => dispatch(t)}>Depart</Button>}</Td></tr>)}
          </Table>
        ) : <Empty>No trips waiting</Empty>}
      </Card>
      <Card title="Bags waiting for a vehicle">
        {waiting.length ? (
          <Table cols={['Bag / manifest', 'From', 'To', 'Shipments#']}>
            {waiting.map((m) => <tr key={m.id}><Td className="font-mono">{bagOf(m)} · {m.id}<br /><small className="text-muted">seal {m.seal}</small></Td><Td>{m.fc}</Td><Td>{dest(m.to)}</Td><Td num>{m.ids.length}</Td></tr>)}
          </Table>
        ) : <Empty>Every sealed bag has a vehicle</Empty>}
      </Card>
    </>
  )
}
