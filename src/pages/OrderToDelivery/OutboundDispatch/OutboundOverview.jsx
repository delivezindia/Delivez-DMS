import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { NETWORK, VCAP } from '@/data/network.js'
import { dest, tripWt } from '@/data/hub.js'
import { Badge, Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { departedToday, obBags, obOk, obReady, obTrips } from './services/outbound.js'
import { OriginSelect, Pipeline, UBar, useOutbound } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveOutboundOverview } from './components/LiveOutbound.jsx'

function SampleOutboundOverview() {
  const { k, cityOK } = useOutbound()
  // Chennai, Kolkata and Nagpur have no fulfilment centre, so nothing leaves from them (the artifact page errors here).
  if (!k) return <><PageHead title="Outbound dispatch" sub="Plan by lane and cut-off, bag, load, check readiness and dispatch." /><Card><Empty>No fulfilment centre in this scope. Choose a city with a fulfilment centre to see outbound dispatch.</Empty></Card></>
  const T = obTrips(k)
  const D = departedToday(k)
  const late = T.filter((t) => t.etd < Date.now())
  const board = [...T, ...D].sort((a, b) => a.etd - b.etd)
  return (
    <>
      <PageHead title="Outbound dispatch" sub={`Everything leaving ${FCS[k].name}: plan by lane and cut-off, bag, load, check readiness and dispatch.`} actions={<OriginSelect cityOK={cityOK} k={k} />} />
      <Pipeline k={k} cur="" />
      <Kpis items={[
        { v: NETWORK.orders.filter((o) => o.fc === k && o.st === 'RTD').length, l: 'Shipments waiting to be bagged', to: '/outbound-dispatch/dispatch-planning' },
        { v: obBags(k).filter((m) => !m.trip).length, l: 'Sealed bags without a vehicle', to: '/outbound-dispatch/load-management' },
        { v: T.filter((t) => !obOk(t)).length, l: 'Trips blocked', tone: 'r', to: '/outbound-dispatch/dispatch-readiness' },
        { v: late.length, l: 'Past scheduled departure', tone: 'r', to: '/outbound-dispatch/dispatch-execution' },
        { v: D.length, l: 'Departed today', to: '/outbound-dispatch/dispatch-execution' },
      ]} />
      <Card title="Departure board">
        {board.length ? (
          <Table cols={['Trip', 'Lane', 'Destination', 'Vehicle', 'Bags#', 'Load', 'Scheduled', 'Status']}>
            {board.map((t) => (
              <tr key={t.id}>
                <Td className="font-mono">{t.id}</Td><Td>{t.kind}</Td><Td>{dest(t.to)}</Td>
                <Td>{t.veh}<br /><small>{t.vt}</small></Td><Td num>{(t.mfs || []).length}</Td>
                <Td className="min-w-[80px]"><UBar u={Math.round((tripWt(t) / (VCAP[t.vt] || 5000)) * 100)} /></Td><Td>{fT(t.etd)}</Td>
                <Td>{t.dep ? <Badge tone="g">Departed {fT(t.dep)}</Badge> : obOk(t) ? <Badge tone="g">Ready</Badge> : <Badge tone={t.etd < Date.now() ? 'r' : 'y'}>{obReady(t).filter((c) => !c[1]).length} checks open</Badge>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>Nothing scheduled to leave this hub</Empty>}
      </Card>
    </>
  )
}

export default function OutboundOverview(props) {
  return USE_API ? <LiveOutboundOverview {...props} /> : <SampleOutboundOverview {...props} />
}
