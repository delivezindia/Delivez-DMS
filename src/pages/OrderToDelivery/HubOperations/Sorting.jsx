import { useState } from 'react'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { RIDERS } from '@/data/network.js'
import { bayOf, createManifests, dest, isHL, mfDest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, PageHead, Td, useToast } from '@/components/ui'
import { ServiceChips, ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { bestRider, log } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { plural } from '@/utils/format.js'
import { allocate, autoRoutes } from './services/hubOps.js'
import { HT, Segment, Sub, useHub } from './components/parts.jsx'

export default function Sorting({ readOnly }) {
  const { orders } = useHub()
  const toast = useToast()
  const [mode, setMode] = useState('pin')
  const [pick, setPick] = useState({})
  const seg = <Segment value={mode} onChange={setMode} items={[['pin', 'By PIN code'], ['hub', 'By destination hub'], ['route', 'By route']]} />

  if (mode === 'pin') {
    const ds = orders.filter((o) => o.st === 'DS' && !o.drs)
    const byStn = {}
    ds.forEach((o) => ((byStn[o.stn] ??= {})[bayOf(o)] ??= []).push(o))
    return (
      <>
        <PageHead title={`${ds.length} shipments on sorting bays`} sub="Shipments at each station grouped by delivery bay. Send a whole bay to a rider in one step." />
        {seg}
        {Object.keys(byStn).length ? Object.entries(byStn).map(([k, bays]) => (
          <Card key={k} title={STATIONS[k].name}>
            <HT cols={['Bay', 'Shipments', 'PIN codes', 'Rider', '']}>
              {Object.entries(bays).sort().map(([b, L]) => {
                const key = `${k}|${b}`
                const r = pick[key] ?? bestRider(L[0])[0]
                return (
                  <tr key={b}>
                    <Td className="font-mono font-bold">{b}</Td>
                    <Td><span className="flex flex-wrap gap-x-1.5">{L.map((o) => <ShipLink key={o.id} o={o} />)}</span></Td>
                    <Td>{[...new Set(L.map((o) => o.pin))].join(', ')}</Td>
                    <Td><select aria-label={`Rider for bay ${b}`} className="min-h-9 rounded-md border border-line px-1.5" value={r} onChange={(e) => setPick({ ...pick, [key]: e.target.value })}>{RIDERS[k].map((x) => <option key={x}>{x}</option>)}</select></Td>
                    <Td>{!readOnly && <Button small variant="primary" onClick={() => { L.forEach((o) => allocate(o, r)); toast(`Bay ${b}: ${L.length} shipments to ${r}`) }}>Send bay</Button>}</Td>
                  </tr>
                )
              })}
            </HT>
          </Card>
        )) : <Empty>All bays are clear</Empty>}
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
          <HT cols={['Chute', 'From', 'Destination', 'Shipments#', 'Weight#', '']}>
              {Object.entries(chutes).map(([key, L]) => {
                const [fc, to] = key.split('>')
                return (
                  <tr key={key}>
                    <Td className="font-mono font-bold">CH-{to.replace('-', '')}</Td>
                    <Td>{FCS[fc]?.name ?? fc}</Td>
                    <Td>{dest(to)}<br /><small className="text-muted">{STATIONS[to] ? 'Direct feeder' : 'Line-haul to gateway'}</small></Td>
                    <Td num>{L.length}</Td>
                    <Td num>{L.reduce((a, o) => a + o.wt, 0).toFixed(1)} kg</Td>
                    <Td>{!readOnly && <Button small variant="primary" onClick={() => { const ms = createManifests(L); bump(); toast(`Chute bagged and sealed · ${ms.map((m) => `BG${m.id.slice(2)}`).join(', ')}`) }}>Bag & seal chute</Button>}</Td>
                  </tr>
                )
              })}
          </HT>
        </Card>
        {hl.length > 0 && (
          <Card title={`Hyperlocal · ${hl.length} bypass the hub`}>
            <Sub>Same-city same day, express and slot orders go from the FC to a rider without a feeder trip or station inbound.</Sub>
            <HT cols={['Shipment', 'Service', 'Station', '']}>
              {hl.map((o) => (
                <tr key={o.id}>
                  <Td><ShipLink o={o} /></Td><Td><ServiceChips o={o} /></Td><Td>{STATIONS[o.stn].name}</Td>
                  <Td>{!readOnly && <Button small variant="yellow" onClick={() => { o.hl = 1; o.st = 'DS'; log(o, o.fc, `Hyperlocal: hub transfer bypassed · direct rider dispatch from ${o.fc}`); bump(); toast(`${o.awb}: hub bypassed · ready for a rider`) }}>Direct dispatch</Button>}</Td>
                </tr>
              ))}
            </HT>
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
        <HT cols={['Route', 'Station', 'Rider', 'Stops in order', 'Distance#', '']}>
            {routes.map((r) => (
              <tr key={r.id}>
                <Td className="font-mono font-bold">{r.id}</Td>
                <Td>{STATIONS[r.stn].name}</Td>
                <Td>{r.rider}</Td>
                <Td>{r.stops.map((o, i) => <div key={o.id} className="text-[13px] text-muted">{i + 1}. {o.awb} · {o.pin}</div>)}</Td>
                <Td num>{r.km} km</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => { r.stops.forEach((o) => allocate(o, r.rider)); toast(`${plural(r.stops.length, 'shipment')} handed to ${r.rider}`) }}>Hand over route</Button>}</Td>
              </tr>
            ))}
        </HT>
      </Card>
    </>
  )
}
