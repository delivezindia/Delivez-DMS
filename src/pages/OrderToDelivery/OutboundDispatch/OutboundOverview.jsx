import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { VCAP } from '@/data/network.js'
import { dest, tripWt } from '@/data/hub.js'
import { Badge, Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { departedToday, obBags, obOk, obReady, obTrips } from './services/outbound.js'
import { LoadBar, OriginSelect, Pipeline, useOutbound } from './components/parts.jsx'

export default function OutboundOverview() {
  const { k, cityOK, orders } = useOutbound()
  const T = obTrips(k)
  const D = departedToday(k)
  const board = [...T, ...D].sort((a, b) => (a.etd || 0) - (b.etd || 0))
  return (
    <>
      <PageHead title="Outbound dispatch" sub={`Everything leaving ${FCS[k].name}: plan by lane and cut-off, bag, load, check readiness and dispatch.`} actions={<OriginSelect cityOK={cityOK} k={k} />} />
      <Pipeline k={k} orders={orders} cur="" />
      <Kpis items={[
        { v: orders.filter((o) => o.fc === k && o.st === 'RTD').length, l: 'Shipments waiting to be bagged', to: '/outbound-dispatch/dispatch-planning' },
        { v: obBags(k).filter((m) => !m.trip && m.st === 'Closed').length, l: 'Sealed bags without a vehicle', to: '/outbound-dispatch/load-management' },
        { v: T.filter((t) => !obOk(t)).length, l: 'Trips blocked', tone: 'r', to: '/outbound-dispatch/dispatch-readiness' },
        { v: T.filter((t) => t.etd < Date.now()).length, l: 'Past scheduled departure', tone: T.some((t) => t.etd < Date.now()) ? 'r' : '', to: '/outbound-dispatch/dispatch-execution' },
        { v: D.length, l: 'Departed today', to: '/outbound-dispatch/dispatch-execution' },
      ]} />
      <Card title="Departure board">
        {board.length ? (
          <Table cols={['Trip', 'Lane', 'Destination', 'Vehicle', 'Bags#', 'Load', 'Scheduled', 'Status']}>
            {board.map((t) => {
              const open = obReady(t).filter((c) => !c[1]).length
              return (
                <tr key={t.id}>
                  <Td className="font-mono">{t.id}</Td><Td>{t.kind}</Td><Td><b>{STATIONS[t.to]?.name ?? dest(t.to)}</b></Td>
                  <Td className="font-mono">{t.veh}<br /><small className="font-sans text-muted">{t.vt}</small></Td><Td num>{(t.mfs || []).length}</Td>
                  <Td><LoadBar w={tripWt(t)} cap={VCAP[t.vt] || 5000} /></Td><Td className="whitespace-nowrap">{fT(t.etd)}</Td>
                  <Td>{t.dep ? <Badge tone="g">Departed {fT(t.dep).split(', ')[1]}</Badge> : !open ? <Badge tone="g">Ready</Badge> : <Badge tone={t.etd < Date.now() ? 'r' : 'y'}>{open} checks open</Badge>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>Nothing scheduled to leave this hub</Empty>}
      </Card>
    </>
  )
}
