import { NETWORK, VCAP } from '@/data/network.js'
import { dest, mfDest } from '@/data/hub.js'
import { Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, fmtN, plural } from '@/utils/format.js'
import { Sub } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { obBags, obLane, obManifests, obNext, obVt } from './services/outbound.js'
import { OD, OriginSelect, Pipeline, useOutbound } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveDispatchPlanning } from './components/LiveOutbound.jsx'

function SampleDispatchPlanning({ readOnly }) {
  const { k, cityOK } = useOutbound()
  const toast = useToast()
  const R = NETWORK.orders.filter((o) => o.fc === k && o.st === 'RTD')
  const G = {}
  R.forEach((o) => (G[mfDest(o)] ??= []).push(o))
  const B = obBags(k).filter((m) => !m.trip)
  const soonAt = Date.now() + 30 * 60e3
  const lanes = [...new Set([...Object.keys(G), ...B.map((m) => m.to)])].map((to) => {
    const os = G[to] || []
    const bg = B.filter((m) => m.to === to)
    const wt = os.reduce((a, o) => a + o.wt, 0) + bg.reduce((a, m) => a + m.wt, 0)
    const nx = obNext(to)
    return { to, os, bg, wt: +wt.toFixed(1), nx, cut: nx - 36e5, vt: obVt(to, wt), hold: os.filter((o) => o.blk || o.bagO) }
  }).sort((a, b) => a.cut - b.cut)
  const bagLane = (to) => {
    const ms = obManifests(R.filter((o) => mfDest(o) === to))
    toast(ms.length ? `${plural(ms.length, 'bag')} sealed for ${dest(to)}` : 'Nothing could be bagged: shipments are on hold', !ms.length)
  }
  const bagAll = () => toast(`${plural(obManifests(R).length, 'bag')} sealed`)

  return (
    <>
      <PageHead
        title="Dispatch planning"
        sub="Shipments ready at the origin hub, grouped by outbound lane, with the next departure, its cut-off and the vehicle the volume needs."
        actions={<><OriginSelect cityOK={cityOK} k={k} />{!readOnly && R.length > 0 && <Button variant="yellow" onClick={bagAll}>Bag all lanes</Button>}</>}
      />
      <Pipeline k={k} cur="dispatch-planning" />
      <Card title="Lanes">
        <Sub>Feeders to stations leave at 10:00, 14:00 and 18:00; line-haul leaves at 21:00. Cut-off is one hour before departure.</Sub>
        {lanes.length ? (
          <Table cols={['Lane', 'Destination', 'Waiting to bag#', 'Bags ready#', 'Weight#', 'Next departure', 'Cut-off', 'Vehicle needed', '']}>
            {lanes.map((l) => {
              const soon = l.cut < soonAt
              return (
                <tr key={l.to} className={soon && l.os.length ? OD : ''}>
                  <Td>{obLane(l.to)}</Td><Td><b>{dest(l.to)}</b></Td>
                  <Td num>{l.os.length}{l.hold.length > 0 && <><br /><small className="text-accent">{l.hold.length} on hold</small></>}</Td>
                  <Td num>{l.bg.length}</Td><Td num>{fmtN(l.wt)} kg</Td><Td>{fT(l.nx)}</Td>
                  <Td className={soon ? 'text-accent' : ''}>{fT(l.cut)}{soon && <><br /><small>closing soon</small></>}</Td>
                  <Td>{l.vt}<br /><small>{Math.round((l.wt / VCAP[l.vt]) * 100)}% full</small></Td>
                  <Td>{!readOnly && l.os.length > l.hold.length && <Button small onClick={() => bagLane(l.to)}>Bag {l.os.length - l.hold.length}</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>Nothing waiting at this hub</Empty>}
      </Card>
      <Card title="Departure schedule">
        <Table cols={['Lane type', 'Departures', 'Cut-off']}>
          <tr><Td>Feeder to delivery stations</Td><Td>10:00 · 14:00 · 18:00</Td><Td>1 hour before</Td></tr>
          <tr><Td>Line-haul to other hubs</Td><Td>21:00 nightly</Td><Td>20:00</Td></tr>
        </Table>
      </Card>
    </>
  )
}

export default function DispatchPlanning(props) {
  return USE_API ? <LiveDispatchPlanning {...props} /> : <SampleDispatchPlanning {...props} />
}
