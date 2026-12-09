import { createManifests, dest, mfDest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, Grid, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { VCAP } from '@/data/network.js'
import { obBags, obLane, obNext, obVt } from './services/outbound.js'
import { OriginSelect, Pipeline, useOutbound } from './components/parts.jsx'

export default function DispatchPlanning({ readOnly }) {
  const { k, cityOK, orders } = useOutbound()
  const toast = useToast()
  const R = orders.filter((o) => o.fc === k && o.st === 'RTD')
  const B = obBags(k).filter((m) => !m.trip)
  const lanes = [...new Set([...R.map(mfDest), ...B.map((m) => m.to)])].map((to) => {
    const os = R.filter((o) => mfDest(o) === to)
    const ok = os.filter((o) => !o.blk && !o.bagO)
    const bags = B.filter((m) => m.to === to)
    const wt = +(os.reduce((a, o) => a + o.wt, 0) + bags.reduce((a, m) => a + m.wt, 0)).toFixed(1)
    const nx = obNext(to)
    const vt = obVt(to, wt)
    return { to, os, ok, held: os.length - ok.length, bags, wt, nx, cut: nx - 36e5, vt, fill: Math.round((wt / VCAP[vt]) * 100) }
  }).sort((a, b) => a.cut - b.cut)
  const bagLane = (L) => {
    const ms = createManifests(L.ok)
    ms.forEach((m) => (m.ct = Date.now()))
    bump()
    toast(ms.length ? `${plural(ms.length, 'bag')} sealed for ${dest(L.to)}` : 'Nothing could be bagged: shipments are on hold', !ms.length)
  }
  const bagAll = () => {
    const ms = createManifests(R.filter((o) => !o.blk && !o.bagO))
    ms.forEach((m) => (m.ct = Date.now()))
    bump()
    toast(`${plural(ms.length, 'bag')} sealed`)
  }

  return (
    <>
      <PageHead
        title="Dispatch planning"
        sub="Shipments ready at the origin hub, grouped by outbound lane, with the next departure, its cut-off and the vehicle the volume needs."
        actions={<><OriginSelect cityOK={cityOK} k={k} />{!readOnly && R.length > 0 && <Button variant="yellow" onClick={bagAll}>Bag all lanes</Button>}</>}
      />
      <Pipeline k={k} orders={orders} cur="dispatch-planning" />
      <Grid cols="g21">
        <Card title="Lanes">
          {lanes.length ? (
            <Table cols={['Lane', 'Destination', 'Waiting to bag#', 'Bags ready#', 'Weight#', 'Next departure', 'Cut-off', 'Vehicle needed', '']}>
              {lanes.map((L) => {
                const soon = L.cut - Date.now() < 30 * 60e3
                return (
                  <tr key={L.to} className={soon && L.os.length ? '[&>td]:bg-[#fde8ea]' : ''}>
                    <Td>{obLane(L.to)}</Td><Td><b>{dest(L.to)}</b></Td>
                    <Td num>{L.os.length}{L.held > 0 && <><br /><small className="text-accent">{L.held} on hold</small></>}</Td>
                    <Td num>{L.bags.length}</Td><Td num>{L.wt} kg</Td><Td className="whitespace-nowrap">{fT(L.nx)}</Td>
                    <Td className={`whitespace-nowrap ${soon ? 'font-semibold text-accent' : ''}`}>{fT(L.cut)}{soon && <><br /><small>closing soon</small></>}</Td>
                    <Td>{L.vt}<br /><small className="text-muted">{L.fill}% full</small></Td>
                    <Td>{!readOnly && L.ok.length > 0 && <Button small variant="primary" onClick={() => bagLane(L)}>Bag {L.ok.length}</Button>}</Td>
                  </tr>
                )
              })}
            </Table>
          ) : <Empty>Nothing waiting at this hub</Empty>}
          <p className="mt-2 text-[13.5px] text-muted">Feeders to stations leave at 10:00, 14:00 and 18:00; line-haul leaves at 21:00. Cut-off is one hour before departure.</p>
        </Card>
        <Card title="Departure schedule">
          <Table cols={['Lane type', 'Departures', 'Cut-off']}>
            <tr><Td>Feeder to delivery stations</Td><Td>10:00 · 14:00 · 18:00</Td><Td>1 hour before</Td></tr>
            <tr><Td>Line-haul to other hubs</Td><Td>21:00 nightly</Td><Td>20:00</Td></tr>
          </Table>
        </Card>
      </Grid>
    </>
  )
}
