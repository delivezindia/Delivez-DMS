import { Link } from 'react-router-dom'
import { useScope } from '@/context/ScopeContext.jsx'
import { DATE_RANGES } from '@/config/scope.js'
import { STATIONS, FULFILMENT_CENTRES } from '@/config/scope.js'
import { CHANNELS, HOUR, HUBS, NETWORK, PIPELINE, SKUS, ST, stationCity } from '@/data/network.js'
import { createOrder } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { Bars, Button, Card, Empty, Grid, Kpis, Note, PageHead, StatusBadge, Table, Td, useToast } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT } from '@/utils/format.js'
import NetworkMap from './components/NetworkMap.jsx'
import { countBy, useScopeLabel, useTower } from './components/shared.jsx'

const KPI = [
  ['NEW', 'New from WMS/OMS', '/delivery-management/all-deliveries'],
  ['RTD', 'Ready to dispatch', '/outbound-dispatch/dispatch-planning'],
  ['LH', 'On line-haul', '/transport-management/line-haul-and-feeder-trips'],
  ['INB', 'Inbound due', '/hub-operations/inbound-receiving'],
  ['DS', 'At stations', '/lastmile-dispatch/manual-dispatch'],
  ['OFD', 'Out for delivery', '/lastmile-dispatch/riders-on-run'],
  ['DEL', 'Delivered', '/lastmile-dispatch/riders-on-run', 'k'],
  ['NDR', 'Undelivered', '/exceptions-ndr/failed-deliveries', 'r'],
]

const Row = ({ label, children }) => (
  <div className="flex justify-between gap-2.5 border-b border-line py-2 text-[14.5px]">
    <span>{label}</span>
    {children}
  </div>
)

// "Pull 5 new orders from WMS/OMS": five sample orders arrive at order intake, for stations in the current scope.
function pullOrders(stations) {
  const pool = NETWORK.orders.filter((o) => stations.includes(o.stn) && o.cust && o.pin)
  const src = pool.length ? pool : NETWORK.orders.filter((o) => o.cust && o.pin)
  for (let i = 0; i < 5; i++) {
    const b = src[Math.floor(Math.random() * src.length)]
    const sku = SKUS[Math.floor(Math.random() * SKUS.length)]
    const ch = CHANNELS[Math.floor(Math.random() * CHANNELS.length)]
    createOrder({
      src: ch === 'E-commerce' ? 'OMS' : 'WMS', name: b.cust, phone: b.phone, addr: b.addr, pin: b.pin, stn: b.stn, sku: sku.sku, qty: 1,
      ch, opt: ch === 'B2B' ? 'Standard' : b.opt === 'Appointment' || b.opt === 'Dock delivery' ? 'Standard' : b.opt, pay: b.pay, ob: b.opt === 'Open box', via: 'WMS / OMS feed',
    })
  }
}

export default function NetworkOverview({ readOnly }) {
  const { orders: O, T: trips, returns, STO: transfers, stations } = useTower()
  const { scope } = useScope()
  const label = useScopeLabel()
  const range = (DATE_RANGES.find(([k]) => k === scope.rng)?.[1] ?? 'All time').toLowerCase()
  const toast = useToast()
  const now = Date.now()
  const c = countBy(O)
  const exc = (c.NDR || 0) + (c.RTO || 0)
  const risk = O.filter((o) => !['DEL', 'RTO'].includes(o.st) && o.sla < now + 6 * HOUR)
  const openReturns = returns.filter((r) => !['Received at FC', 'QC failed'].includes(r.st)).length
  const load = Object.fromEntries(Object.keys(HUBS).map((h) => [h, O.filter((o) => stationCity(o.stn) === h && ['INB', 'DS', 'OFD', 'HOLD', 'NDR'].includes(o.st)).length]))
  const byBiz = [...['D2C', 'E-commerce', 'B2B'].map((ch) => [ch, O.filter((o) => o.ch === ch).length]), ['Transfers (STO)', transfers.length]]
  const pull = () => {
    pullOrders(stations)
    toast('5 orders received from WMS / OMS')
  }

  return (
    <>
      <PageHead
        title={`${c.DEL || 0} delivered, ${exc} exceptions on the network`}
        sub={`Live control tower across ${Object.keys(FULFILMENT_CENTRES).length} fulfilment centres, ${Object.keys(HUBS).length} gateways and ${Object.keys(STATIONS).length} delivery stations · ${O.length} shipments in scope: ${label}, ${range}.`}
        actions={!readOnly && <Button variant="yellow" onClick={pull}>Pull 5 new orders from WMS/OMS</Button>}
      />
      {/* eight stage tiles: one row of eight on wide screens, two rows of four below */}
      <div className="lg:[&>div]:grid-cols-4 min-[1400px]:[&>div]:grid-cols-8">
        <Kpis items={KPI.map(([s, l, to, tone]) => ({ v: c[s] || 0, l, to, tone }))} />
      </div>

      <Grid>
        <Card title="Network now">
          <NetworkMap load={load} activeTrips={trips.filter((t) => t.st === 'Departed' && t.kind === 'Line-haul')} />
          <p className="mt-2 text-[13.5px] text-muted">Yellow lanes have trucks on the road. Circle size shows shipments sitting at each gateway's stations.</p>
        </Card>
        <Card title="Shipment pipeline">
          <Bars rows={PIPELINE.map((s) => [ST[s][0], c[s] || 0, null, s === 'NDR' || s === 'RTO' ? '#D40511' : s === 'DEL' ? '#111' : undefined])} />
          <h2 className="mb-2 mt-[18px] font-display text-[19px] font-bold">Needs attention</h2>
          <Row label="Undelivered, waiting on customer or ops action">
            <Link to="/exceptions-ndr/failed-deliveries" className="font-semibold text-info">{c.NDR || 0}</Link>
          </Row>
          <Row label="SLA due within 6 hours and not delivered">
            <b className="text-accent">{risk.length}</b>
          </Row>
          <Row label="Line-haul seal exceptions">
            <Link to="/transport-management/line-haul-and-feeder-trips" className="font-semibold text-info">{trips.filter((t) => t.sealOk === false).length}</Link>
          </Row>
          <Row label="Open returns, exchanges and replacements">
            <Link to="/returns-rto/returns-and-exchanges" className="font-semibold text-info">{openReturns}</Link>
          </Row>
          <Row label="Transfers received with variance">
            <Link to="/hub-operations/stock-transfers" className="font-semibold text-info">{transfers.filter((x) => x.st === 'Received with variance').length}</Link>
          </Row>
        </Card>
      </Grid>

      <Grid cols="g3">
        <Card title="Volume by business">
          <Bars rows={byBiz} labelW={120} />
        </Card>
        <Card title="SLA at risk">
          {risk.length ? (
            <Table cols={['Shipment', 'Status', 'Due#']}>
              {risk.slice(0, 6).map((o) => (
                <tr key={o.id}>
                  <Td><AwbLink o={o} /></Td>
                  <Td><StatusBadge st={o.st} /></Td>
                  <Td className="text-right">{fT(o.sla)}</Td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>No shipments at risk</Empty>
          )}
        </Card>
        <Card title="Station load">
          <Table cols={['Station', 'Inbound#', 'On hand#', 'OFD#']}>
            {Object.keys(STATIONS).map((k) => {
              const f = (ss) => O.filter((o) => o.stn === k && ss.includes(o.st)).length
              return (
                <tr key={k}>
                  <Td>{STATIONS[k].name}</Td>
                  <Td num>{f(['INB'])}</Td>
                  <Td num>{f(['DS', 'HOLD', 'NDR'])}</Td>
                  <Td num>{f(['OFD'])}</Td>
                </tr>
              )
            })}
          </Table>
        </Card>
      </Grid>
      <Note>Sample data generated for this demo. Connect the WMS and OMS order feeds (see WMS / OMS integration) to run on live orders.</Note>
    </>
  )
}
