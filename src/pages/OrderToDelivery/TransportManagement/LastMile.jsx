import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { riderVehicle } from '@/data/fleet.js'
import { MAX_DROPS, nnSeq, oxy, routeKm } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { pct } from '@/utils/format.js'
import { RE_UI } from '@/pages/OrderToDelivery/RoutingEngine/services/routing.js'
import { day0, fo } from './services/transport.js'
import { Bar, useTM } from './components/parts.jsx'

export default function LastMile() {
  const { orders, drs, stations } = useTM()
  const del = orders.filter((o) => o.st === 'DEL' && o.pod?.t > day0())
  const first = (L) => {
    const D = L.filter((o) => o.st === 'DEL')
    return D.length ? Math.round((D.filter((o) => !o.ndr).length / D.length) * 100) : null
  }
  const open = drs.filter((d) => d.st === 'Open')

  return (
    <>
      <PageHead title="Last-mile operations" sub="Doorstep deliveries from each station: runs out, drops, first-attempt success." />
      <Kpis items={[
        { v: open.length, l: 'Runs out' },
        { v: orders.filter((o) => o.st === 'OFD').length, l: 'Out for delivery' },
        { v: del.length, l: 'Delivered today' },
        { v: orders.filter((o) => o.st === 'NDR').length, l: 'Undelivered', tone: 'r' },
      ]} />
      <Card title="By station">
        <Table cols={['Station', 'Runs#', 'Out#', 'Delivered#', 'First attempt', 'Drops per run#']}>
          {stations.map((k) => {
            const R = drs.filter((d) => d.stn === k)
            const O = orders.filter((o) => o.stn === k)
            return (
              <tr key={k}>
                <Td>{STATIONS[k].name}</Td><Td num>{R.length}</Td><Td num>{O.filter((o) => o.st === 'OFD').length}</Td><Td num>{O.filter((o) => o.st === 'DEL').length}</Td>
                <Td>{pct(first(O))}</Td><Td num>{R.length ? (R.reduce((a, d) => a + d.ids.length, 0) / R.length).toFixed(1) : '—'}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
      <Card title="Open runs">
        {open.length ? (
          <Table cols={['Run sheet', 'Rider', 'Station', 'Drops#', 'Done#']}>
            {open.map((d) => (
              <tr key={d.id}><Td className="font-mono">{d.id}</Td><Td>{d.rider}</Td><Td>{STATIONS[d.stn].name}</Td><Td num>{d.ids.length}</Td><Td num>{d.ids.map(fo).filter((o) => o && ['DEL', 'NDR'].includes(o.st)).length}</Td></tr>
            ))}
          </Table>
        ) : <Empty>No runs out</Empty>}
      </Card>
      <Card title="Delivery batches, routes and crew workload">
        {open.length ? (
          <Table cols={['Batch', 'Crew', 'Stops#', 'Done#', 'Route#', 'Workload', '']}>
            {open.map((d) => {
              const os = d.ids.map(fo).filter(Boolean)
              const km = routeKm(nnSeq(os.filter((o) => o.st === 'OFD')).map(oxy))
              return (
                <tr key={d.id}>
                  <Td className="font-mono">{d.id}<br /><small className="font-sans text-muted">{STATIONS[d.stn].name}</small></Td>
                  <Td>{d.rider}<br /><small className="text-muted">{riderVehicle(d.rider)?.t ?? 'Two-wheeler'}</small></Td>
                  <Td num>{os.length}</Td>
                  <Td num>{os.filter((o) => ['DEL', 'NDR'].includes(o.st)).length}</Td>
                  <Td num>{km.toFixed(1)} km</Td>
                  <Td><Bar p={(os.length / MAX_DROPS) * 100} label={`${os.length} of ${MAX_DROPS}`} /></Td>
                  <Td><Link to="/routing-engine/run-sheet-routes" onClick={() => (RE_UI.rtd = d.id)} className="font-semibold text-info">Route</Link></Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No delivery batches out</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Workload is stops against the {MAX_DROPS}-drop daily limit. Route distance is the planned stop order.</p>
      </Card>
    </>
  )
}
