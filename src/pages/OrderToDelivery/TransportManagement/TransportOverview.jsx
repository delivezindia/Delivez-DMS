import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { ST } from '@/data/network.js'
import { dest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Card, Grid, PageHead, Table, Td, Badge } from '@/components/ui'
import { fT, inr, pct } from '@/utils/format.js'
import { TM_UI, chStep, chainLive, hubLabel, isHL, onTime, pkScope, tCost } from './services/transport.js'
import { Chain, Sel, TripSt, useTM } from './components/parts.jsx'

export default function TransportOverview() {
  const net = useTM()
  const { orders, trips, drs, stations } = net
  const live = chainLive(net)
  const hl = orders.filter(isHL).length
  const L = orders.filter((o) => o.st !== 'DEL').slice(-60).reverse()
  const o = L.find((x) => x.id === TM_UI.chO) ?? L[0]
  const step = o ? chStep(o) : -1
  const cells = o
    ? Array.from({ length: 6 }, (_, i) =>
        isHL(o) && (i === 2 || i === 3) ? { cls: 'skip', sub: 'Bypassed: direct local delivery' } : i < step ? { cls: 'done', sub: 'Done' } : i === step ? { cls: 'cur', sub: ST[o.st][0] } : { cls: 'todo', sub: 'Not yet' },
      )
    : []

  const P = pkScope(stations)
  const fd = trips.filter((t) => t.kind === 'Feeder')
  const lh = trips.filter((t) => t.kind === 'Line-haul')
  const act = (T) => T.filter((t) => t.st !== 'Arrived')
  const openDrs = drs.filter((d) => d.st === 'Open')
  const legs = [
    ['First mile', 'Merchant pickups to FC', P.filter((p) => ['Requested', 'Assigned'].includes(p.st)).length, P.filter((p) => p.st === 'Picked').length, null, P.length * 180],
    ['Middle mile', 'FC to station feeders and shuttles', act(fd).length, fd.filter((t) => t.st === 'Arrived').length, onTime(fd), fd.reduce((a, t) => a + tCost(t), 0)],
    ['Line-haul', 'Gateway to gateway', act(lh).length, lh.filter((t) => t.st === 'Arrived').length, onTime(lh), lh.reduce((a, t) => a + tCost(t), 0)],
    ['Last mile', 'Station to customer', openDrs.length, drs.length - openDrs.length, null, drs.reduce((a, d) => a + d.ids.length, 0) * 28],
  ]

  return (
    <>
      <PageHead title="Transport management" sub="The full shipment movement chain, from pickup to final delivery, not just the last mile." />
      <Card title="Shipment movement chain">
        <Chain cells={live} note={`Live counts across your scope. Example multi-leg shipment shown in order; direct local deliveries (${hl} so far) bypass the intermediate hubs.`} />
      </Card>
      <Card title="Trace a shipment">
        {o ? (
          <>
            <Sel label="Shipment" value={o.id} onChange={(v) => { TM_UI.chO = v; bump() }} className="mb-3 max-w-md">
              {L.map((x) => <option key={x.id} value={x.id}>{x.awb || x.id} · {ST[x.st][0]} · {STATIONS[x.stn].city}</option>)}
            </Sel>
            <Chain cells={cells} />
            <p className="mt-2 text-[13.5px] text-muted">
              {FCS[o.fc].name} → {STATIONS[o.stn].name}{isHL(o) ? ' · same-city express, hubs bypassed' : ''} · Full details <AwbLink o={o} />
            </p>
          </>
        ) : <p className="text-muted">No open shipments in this scope.</p>}
      </Card>
      <Card title="Legs">
        <Table cols={['Leg', 'Covers', 'Active#', 'Completed#', 'On time', 'Cost#']}>
          {legs.map(([l, c, a, d, ot, cost]) => (
            <tr key={l}><Td><b>{l}</b></Td><Td>{c}</Td><Td num>{a}</Td><Td num>{d}</Td><Td>{ot == null ? '—' : pct(ot)}</Td><Td num>{inr(cost)}</Td></tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Pickup cost ₹180 per request and last-mile ₹28 per drop are planning rates.</p>
      </Card>
      <Grid>
        <Card title="First mile · active">
          <Table cols={['Pickup', 'Merchant', 'Status']}>
            {P.filter((p) => ['Requested', 'Assigned'].includes(p.st)).slice(0, 8).map((p) => (
              <tr key={p.id}><Td className="font-mono">{p.id}</Td><Td>{p.mer}</Td><Td><Badge tone={p.st === 'Assigned' ? 'b' : 'y'}>{p.st}</Badge></Td></tr>
            ))}
          </Table>
        </Card>
        <Card title="Middle mile · active">
          <Table cols={['Trip', 'Lane', 'Status']}>
            {act(fd).slice(0, 8).map((t) => (
              <tr key={t.id}><Td className="font-mono">{t.id}</Td><Td>{hubLabel(t.fc || t.from)} → {dest(t.to)}</Td><Td><TripSt t={t} /></Td></tr>
            ))}
          </Table>
          {!act(fd).length && <p className="text-muted">No feeders on the road.</p>}
        </Card>
        <Card title="Line-haul · active">
          <Table cols={['Trip', 'Lane', 'ETA']}>
            {act(lh).slice(0, 8).map((t) => (
              <tr key={t.id}><Td className="font-mono">{t.id}</Td><Td>{hubLabel(t.from)} → {hubLabel(t.to)}</Td><Td className="whitespace-nowrap">{t.eta ? fT(t.eta) : '—'}</Td></tr>
            ))}
          </Table>
        </Card>
        <Card title="Last mile · active">
          <Table cols={['Run sheet', 'Rider', 'Drops#']}>
            {openDrs.slice(0, 8).map((d) => (
              <tr key={d.id}><Td className="font-mono">{d.id}</Td><Td>{d.rider}</Td><Td num>{d.ids.length}</Td></tr>
            ))}
          </Table>
          {!openDrs.length && <p className="text-muted">No open run sheets.</p>}
        </Card>
      </Grid>
    </>
  )
}
