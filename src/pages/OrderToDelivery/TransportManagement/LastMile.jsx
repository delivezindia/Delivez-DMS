import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { riderVehicle } from '@/data/fleet.js'
import { nnSeq, oxy, routeKm } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { Card, Empty, Kpis, PageHead, Td } from '@/components/ui'
import { RE_UI } from '@/pages/OrderToDelivery/RoutingEngine/services/routing.js'
import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { day0, fo } from './services/transport.js'
import { HT, Sub, UBar, lk, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveLastMileOps } from './components/LiveTransport.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function LastMile(props) {
  return USE_API ? <LiveLastMileOps /> : <SampleLastMile {...props} />
}

const stnName = (k) => `${STATIONS[k].name}, ${STATIONS[k].cn}`

function SampleLastMile() {
  const { orders, drs, stations } = useTM()
  const open = drs.filter((d) => d.st === 'Open')
  const mx = RULE.maxDrops

  return (
    <>
      <PageHead title="Last-mile operations" sub="Doorstep deliveries from each station: runs out, drops, first-attempt success." />
      <Kpis items={[
        { v: open.length, l: 'Runs out' },
        { v: orders.filter((o) => o.st === 'OFD').length, l: 'Out for delivery' },
        { v: orders.filter((o) => o.st === 'DEL' && o.pod && o.pod.t > day0()).length, l: 'Delivered today' },
        { v: orders.filter((o) => o.st === 'NDR').length, l: 'Undelivered', tone: 'r' },
      ]} />
      <Card title="By station">
        <HT cols={['Station', 'Runs#', 'Out#', 'Delivered#', 'First attempt', 'Drops per run#']}>
          {stations.map((k) => {
            const ds = drs.filter((d) => d.stn === k)
            const dl = orders.filter((o) => o.stn === k && o.st === 'DEL')
            const fa = dl.filter((o) => !o.att).length
            return (
              <tr key={k}>
                <Td>{stnName(k)}</Td><Td num>{ds.length}</Td><Td num>{orders.filter((o) => o.stn === k && o.st === 'OFD').length}</Td><Td num>{dl.length}</Td>
                <Td>{dl.length ? `${Math.round((fa / dl.length) * 100)}%` : '—'}</Td><Td num>{ds.length ? (ds.reduce((a, d) => a + d.ids.length, 0) / ds.length).toFixed(1) : '—'}</Td>
              </tr>
            )
          })}
        </HT>
      </Card>
      <Card title="Open runs">
        <HT cols={['Run sheet', 'Rider', 'Station', 'Drops#', 'Done#']}>
          {open.map((d) => (
            <tr key={d.id}><Td className="font-mono">{d.id}</Td><Td>{d.rider}</Td><Td>{STATIONS[d.stn].name}</Td><Td num>{d.ids.length}</Td><Td num>{d.ids.map(fo).filter((o) => o && o.st === 'DEL').length}</Td></tr>
          ))}
        </HT>
      </Card>
      <Card title="Delivery batches, routes and crew workload">
        <Sub>Workload is stops against the {mx}-drop daily limit. Route distance is the planned stop order.</Sub>
        {open.length ? (
          <HT cols={['Batch', 'Crew', 'Stops#', 'Done#', 'Route#', 'Workload', '']}>
            {open.map((d) => {
              const os = d.ids.map(fo).filter(Boolean)
              const pend = os.filter((o) => o.st === 'OFD' && o.drs === d.id)
              const km = routeKm(nnSeq(os).map(oxy))
              return (
                <tr key={d.id}>
                  <Td className="font-mono">{d.id}<br /><small className="font-sans text-muted">{STATIONS[d.stn].name}</small></Td>
                  <Td>{d.rider}<br /><small className="text-muted">{riderVehicle(d.rider)?.t ?? ''}</small></Td>
                  <Td num>{os.length}</Td>
                  <Td num>{os.length - pend.length}</Td>
                  <Td num>{km.toFixed(1)} km</Td>
                  <Td className="min-w-[110px]"><UBar u={Math.round((os.length / mx) * 100)} /></Td>
                  <Td><Link to="/routing-engine/run-sheet-routes" onClick={() => (RE_UI.rtd = d.id)} className={lk}>Route</Link></Td>
                </tr>
              )
            })}
          </HT>
        ) : <Empty>No delivery batches out</Empty>}
      </Card>
    </>
  )
}
