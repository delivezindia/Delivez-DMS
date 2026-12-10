import { useState } from 'react'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { RIDERS } from '@/data/network.js'
import { bayOf, createManifests, dest, isHL, mfDest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { bestRider, log } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { plural } from '@/utils/format.js'
import { allocate, autoRoutes, bagBlock, bagChute } from './services/hubOps.js'
import { Segment, useHub } from './components/parts.jsx'

export default function Sorting({ readOnly }) {
  const { orders } = useHub()
  const toast = useToast()
  const [mode, setMode] = useState('pin')
  const [pick, setPick] = useState({})
  const seg = <Segment value={mode} onChange={setMode} items={[['pin', 'By PIN code'], ['hub', 'By destination hub'], ['route', 'By route']]} />

  if (mode === 'pin') {
    const ds = orders.filter((o) => o.st === 'DS' && !o.drs && !o.hl)
    const hlw = orders.filter((o) => o.hl && o.st === 'DS')
    const byStn = {}
    ds.forEach((o) => ((byStn[o.stn] ??= {})[bayOf(o)] ??= []).push(o))
    return (
      <>
        <PageHead title={`${ds.length} shipments on sorting bays`} sub="Shipments at each station grouped by delivery bay. Send a whole bay to a rider in one step." />
        {seg}
        {Object.keys(byStn).length ? Object.entries(byStn).map(([k, bays]) => (
          <Card key={k} title={STATIONS[k].name}>
            <Table cols={['Bay', 'Shipments', 'PIN codes', 'Rider', '']}>
              {Object.entries(bays).sort().map(([b, L]) => {
                const key = `${k}|${b}`
                const r = pick[key] ?? bestRider(L[0])[0]
                return (
                  <tr key={b}>
                    <Td className="font-mono font-bold">{b}</Td>
                    <Td>{L.map((o) => <div key={o.id}><ShipLink o={o} /></div>)}</Td>
                    <Td>{[...new Set(L.map((o) => o.pin))].join(', ')}</Td>
                    <Td><select aria-label="Rider" disabled={readOnly} className="min-h-9 rounded-md border border-line px-1.5" value={r} onChange={(e) => setPick({ ...pick, [key]: e.target.value })}>{RIDERS[k].map((x) => <option key={x}>{x}</option>)}</select></Td>
                    <Td>{!readOnly && <Button small variant="primary" onClick={() => { L.forEach((o) => allocate(o, r)); toast(`Bay ${b}: ${L.length} shipments to ${r}`) }}>Send bay</Button>}</Td>
                  </tr>
                )
              })}
            </Table>
          </Card>
        )) : <Empty>All bays are clear</Empty>}
        {hlw.length > 0 && (
          <Card title={`Hyperlocal · rider pickup at the FC · ${hlw.length}`}>
            <Table cols={['Shipment', 'Pickup at', 'Rider', '']}>
              {hlw.map((o) => {
                const key = `hl|${o.id}`
                const r = pick[key] ?? bestRider(o)[0]
                return (
                  <tr key={o.id}>
                    <Td><ShipLink o={o} /></Td>
                    <Td>{FCS[o.fc]?.name ?? o.fc}</Td>
                    <Td><select aria-label="Rider" disabled={readOnly} className="min-h-9 rounded-md border border-line px-1.5" value={r} onChange={(e) => setPick({ ...pick, [key]: e.target.value })}>{RIDERS[o.stn].map((x) => <option key={x}>{x}</option>)}</select></Td>
                    <Td>{!readOnly && <Button small variant="primary" onClick={() => { allocate(o, r); toast(`${o.awb} to ${r} from ${FCS[o.fc]?.name ?? o.fc}`) }}>Send</Button>}</Td>
                  </tr>
                )
              })}
            </Table>
          </Card>
        )}
      </>
    )
  }

  if (mode === 'hub') {
    const rtd = orders.filter((o) => o.st === 'RTD')
    const hl = rtd.filter(isHL)
    const chutes = {}
    rtd.filter((o) => !isHL(o)).forEach((o) => (chutes[`${o.fc}>${mfDest(o)}`] ??= []).push(o))
    return (
      <>
        <PageHead title={`${rtd.length} shipments to sort by destination`} sub="Outbound sorting at fulfilment centres: each destination hub or station has its own chute. Hyperlocal shipments skip the hub and go straight to a rider." />
        {seg}
        <Card title="Destination chutes">
          {Object.keys(chutes).length ? (
            <Table cols={['Chute', 'From', 'Destination', 'Shipments#', 'Weight#', '']}>
              {Object.entries(chutes).map(([key, L]) => {
                const [fc, to] = key.split('>')
                const held = L.filter(bagBlock)
                const ok = L.filter((o) => !bagBlock(o))
                return (
                  <tr key={key}>
                    <Td className="font-mono">CH-{fc.split('-')[0]}-{to.replace('-', '')}</Td>
                    <Td>{fc}</Td>
                    <Td>{dest(to)}<br /><small className="text-muted">{STATIONS[to] ? 'Direct feeder' : 'Line-haul to gateway'}</small></Td>
                    <Td num>{ok.length}{held.length > 0 && <small className="text-muted"> +{held.length}</small>}</Td>
                    <Td num>{ok.reduce((a, o) => a + o.wt, 0).toFixed(1)} kg</Td>
                    <Td>
                      {!readOnly && ok.length > 0 && <Button small variant="yellow" onClick={() => { const ms = bagChute(L).flatMap((g) => createManifests(g)); bump(); toast(`${plural(ms.length, 'bag')} sealed · ${ms.map((m) => `BG${m.id.slice(2)}`).join(', ')}${held.length ? ` · ${held.length} held back` : ''}`) }}>Bag & seal chute</Button>}
                      {held.length > 0 && <small className="mt-1 block text-accent">{plural(held.length, 'shipment')} held: {[...new Set(held.map(bagBlock))].join(', ')}</small>}
                    </Td>
                  </tr>
                )
              })}
            </Table>
          ) : <Empty>No shipments waiting to be sorted</Empty>}
        </Card>
        {hl.length > 0 && (
          <Card title={`Hyperlocal · ${hl.length} bypass the hub`}>
            <Table cols={['Shipment', 'Service', 'Station', '']}>
              {hl.map((o) => (
                <tr key={o.id}>
                  <Td><ShipLink o={o} /></Td><Td>{o.opt}</Td><Td>{STATIONS[o.stn].name}</Td>
                  <Td>{bagBlock(o) ? <small className="text-accent">{bagBlock(o)}</small> : !readOnly && <Button small onClick={() => { o.hl = 1; o.st = 'DS'; log(o, FCS[o.fc]?.name ?? o.fc, `Hyperlocal: hub transfer bypassed · rider picks up at ${FCS[o.fc]?.name ?? o.fc}`); bump(); toast(`${o.awb}: hub bypassed · ready for a rider`) }}>Direct dispatch</Button>}</Td>
                </tr>
              ))}
            </Table>
            <p className="mt-2 text-[13.5px] text-muted">Same-city same day, express and slot orders go from the FC to a rider without a feeder trip or station inbound.</p>
          </Card>
        )}
      </>
    )
  }

  const routes = autoRoutes(orders)
  return (
    <>
      <PageHead title="Route-based sorting" sub="Shipments on station bays grouped into rider routes in stop order, ready to hand over route by route." />
      {seg}
      <Card title={plural(routes.length, 'route')}>
        {routes.length ? (
          <Table cols={['Route', 'Station', 'Rider', 'Stops in order', 'Distance#', '']}>
            {routes.map((r) => (
              <tr key={r.id}>
                <Td className="font-mono">{r.id}</Td>
                <Td>{STATIONS[r.stn].name}</Td>
                <Td>{r.rider}</Td>
                <Td>{r.stops.map((o, i) => <div key={o.id} className="text-[13px]">{i + 1}. {o.awb} · {o.pin}</div>)}</Td>
                <Td num>{r.km} km</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => { r.stops.forEach((o) => allocate(o, r.rider)); toast(`${plural(r.stops.length, 'shipment')} handed to ${r.rider}`) }}>Hand over route</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No shipments on bays to route</Empty>}
      </Card>
    </>
  )
}
