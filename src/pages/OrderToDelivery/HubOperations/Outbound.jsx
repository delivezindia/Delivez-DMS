import { Link } from 'react-router-dom'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { VCAP } from '@/data/network.js'
import { MFS, bagOf, dest, tripWt } from '@/data/hub.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, StatusBadge, Table, Td, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { obReady } from '@/pages/OrderToDelivery/OutboundDispatch/services/outbound.js'
import { startTrip } from './services/hubOps.js'
import { Bar, useHub } from './components/parts.jsx'

export default function Outbound({ readOnly }) {
  const { orders, trips, drs, cityOK } = useHub()
  const toast = useToast()
  // Trips leaving a facility in scope that carry bags (trips without bag details cannot be loaded here).
  const planned = trips.filter((t) => t.st === 'Planned' && cityOK(t.from) && (t.mfs?.length ?? 0) > 0)
  const sheetOnly = trips.filter((t) => t.st === 'Planned' && cityOK(t.from) && !(t.mfs?.length ?? 0))
  const waiting = MFS.filter((m) => m.st === 'Closed' && !m.trip && FCS[m.fc] && cityOK(FCS[m.fc].city))
  const hl = orders.filter((o) => o.hl && !['DEL', 'RTO', 'CXL'].includes(o.st))
  const dispatch = (t) => {
    const bad = obReady(t).find((c) => !c[1])
    if (bad) return toast(`${t.id}: ${bad[0]} · ${bad[2]}`, true)
    return startTrip(t) ? toast(`${t.id} departed`) : toast(`${t.id}: warehouse handover not complete`, true)
  }

  return (
    <>
      <PageHead title="Outbound" sub="Everything leaving: shipments to bag, bags waiting for a vehicle, trips ready to depart and riders out." />
      <Kpis
        items={[
          { v: orders.filter((o) => o.st === 'RTD').length, l: 'To bag', to: '/hub-operations/sorting' },
          { v: waiting.length, l: 'Bags without vehicle', to: '/outbound-dispatch/load-management' },
          { v: planned.length, l: 'Trips to depart', to: '/hub-operations/warehouse-handover' },
          { v: drs.filter((d) => d.st === 'Open').length, l: 'Riders out', to: '/lastmile-dispatch/riders-on-run' },
        ]}
      />
      <Card title="Trips ready to depart">
        {planned.length ? (
          <Table cols={['Trip', 'Vehicle', 'Bags#', 'Load', 'Readiness', '']}>
            {planned.map((t) => {
              const w = tripWt(t)
              const cap = VCAP[t.vt] || 5000
              const R = obReady(t)
              const bad = R.filter((c) => !c[1])
              const over = w > cap
              return (
                <tr key={t.id} className={over ? '[&>td]:bg-[#fde8ea]' : ''}>
                  <Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{hubCityLabel(t)} → {STATIONS[t.to]?.name ?? dest(t.to)}</small></Td>
                  <Td className="font-mono">{t.veh}<br /><small className="font-sans text-muted">{t.vt} · {cap.toLocaleString('en-IN')} kg</small></Td>
                  <Td num>{t.mfs.length}</Td>
                  <Td className="min-w-[120px]"><Bar pct={(w / cap) * 100} /><small>{w} kg{over ? ' · overloaded, re-plan' : ''}</small></Td>
                  <Td>{bad.length ? <><Badge tone={over ? 'r' : 'y'}>{bad.length} of {R.length} open</Badge><br /><small className="text-muted">{bad[0][0]}: {bad[0][2]}</small></> : <Badge tone="g">Cleared to dispatch</Badge>}</Td>
                  <Td>
                    {!readOnly && (bad.length
                      ? <Link to={bad[0][0] === 'Warehouse handover' ? '/hub-operations/warehouse-handover' : ['Outbound scan', 'Driver custody'].includes(bad[0][0]) ? '/hub-operations/inbound-and-outbound-scanning' : '/outbound-dispatch/dispatch-readiness'} className="font-semibold text-info">Fix</Link>
                      : <Button small variant="primary" onClick={() => dispatch(t)}>Dispatch</Button>)}
                  </Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No trips planned</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">A trip is dispatched only when every readiness check passes: bags sealed and scanned, load within capacity, warehouse handover, driver custody, vehicle documents, e-way bills and the vehicle seal.</p>
        {sheetOnly.length > 0 && <p className="mt-1 text-[13.5px] text-muted">{sheetOnly.length} more planned on the line-haul trip sheet without bag details ({sheetOnly.map((t) => t.id).join(', ')}); dispatch them from Transport management.</p>}
      </Card>
      {hl.length > 0 && (
        <Card title="Hyperlocal bypass">
          <Table cols={['Shipment', 'Route', 'Status']}>
            {hl.map((o) => <tr key={o.id}><Td><ShipLink o={o} /></Td><Td>{FCS[o.fc]?.name ?? o.fc} → customer</Td><Td><StatusBadge st={o.st} /></Td></tr>)}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">No feeder trip, no station inbound: shipments leave the FC with the rider.</p>
        </Card>
      )}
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

const hubCityLabel = (t) => (t.gw ? `${t.gw} gateway` : t.fc || t.from)
