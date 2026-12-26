import { useState } from 'react'
import { USE_API } from '@/config/env.js'
import { LiveSorting } from './components/LiveHub.jsx'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { RIDERS } from '@/data/network.js'
import { bagOf, bayOf, createManifests, dest, fo, isHL, mfDest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, PageHead, Td, useToast } from '@/components/ui'
import { ServiceChips, ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { log } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { allocate1, autoPlan, sugR } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { nnSeq, oxy, routeKm } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { plural } from '@/utils/format.js'
import { HUB_UI } from './services/hubOps.js'
import { HT, Segment, Sub, useHub } from './components/parts.jsx'

// Artifact hlDirect: a same-city hyperlocal shipment skips the hub and waits for a rider.
function hlDirect(o) {
  o.hl = 1
  o.st = 'DS'
  log(o, FCS[o.fc].name, `Hyperlocal: hub transfer bypassed · direct rider dispatch from ${FCS[o.fc].name}`)
}
// Artifact createManifests: ready, unblocked and unbagged shipments; hyperlocal ones go direct instead of into a bag.
function bagChute(os) {
  const ok = os.filter((o) => o.st === 'RTD' && !o.blk && !o.bagO)
  ok.filter(isHL).forEach(hlDirect)
  return createManifests(ok.filter((o) => !isHL(o)))
}

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function Sorting(props) {
  return USE_API ? <LiveSorting {...props} /> : <SampleSorting {...props} />
}

function SampleSorting({ readOnly }) {
  const { orders, stns } = useHub()
  const toast = useToast()
  const [pick, setPick] = useState({})
  const mode = HUB_UI.sortSeg ?? 'pin'
  const setMode = (m) => { HUB_UI.sortSeg = m; bump() }
  const seg = <Segment value={mode} onChange={setMode} items={[['pin', 'By PIN code'], ['hub', 'By destination hub'], ['route', 'By route']]} />

  if (mode === 'pin') {
    const L = orders.filter((o) => o.st === 'DS')
    const groups = stns.filter((k) => L.some((o) => o.stn === k)).map((k) => {
      const g = {}
      L.filter((o) => o.stn === k).forEach((o) => (g[bayOf(o)] ??= []).push(o))
      return [k, g]
    })
    return (
      <>
        <PageHead title={`${L.length} shipments on sorting bays`} sub="Shipments at each station grouped by delivery bay. Send a whole bay to a rider in one step." />
        {seg}
        {groups.length ? groups.map(([k, bays]) => (
          <Card key={k} title={dest(k)}>
            <HT cols={['Bay', 'Shipments', 'PIN codes', 'Rider', '']}>
              {Object.entries(bays).map(([b, os]) => {
                const key = `${k}|${b}`
                const r = pick[key] ?? sugR(k)
                const send = () => {
                  const go = orders.filter((o) => o.st === 'DS' && o.stn === k && bayOf(o) === b)
                  go.forEach((o) => allocate1(o, r))
                  bump()
                  toast(`Bay ${b}: ${go.length} shipments to ${r}`)
                }
                return (
                  <tr key={b}>
                    <Td className="font-mono font-bold">{b}</Td>
                    <Td><span className="flex flex-wrap gap-x-1.5">{os.map((o) => <ShipLink key={o.id} o={o} />)}</span></Td>
                    <Td>{[...new Set(os.map((o) => o.pin))].join(', ')}</Td>
                    <Td><select aria-label={`Rider for bay ${b}`} className="min-h-9 rounded-md border border-line px-1.5" value={r} onChange={(e) => setPick({ ...pick, [key]: e.target.value })}>{RIDERS[k].map((x) => <option key={x}>{x}</option>)}</select></Td>
                    <Td>{!readOnly && <Button small variant="primary" onClick={send}>Send bay</Button>}</Td>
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
    const L = orders.filter((o) => o.st === 'RTD' && !o.bagO)
    const hl = L.filter(isHL)
    const chutes = {}
    L.filter((o) => !isHL(o)).forEach((o) => (chutes[`${o.fc}>${mfDest(o)}`] ??= []).push(o))
    const bagIt = (key) => {
      const [fc, to] = key.split('>')
      const ms = bagChute(orders.filter((o) => o.st === 'RTD' && !o.bagO && o.fc === fc && mfDest(o) === to && !isHL(o)))
      bump()
      toast(`Chute bagged and sealed · ${ms.map(bagOf).join(', ')}`)
    }
    return (
      <>
        <PageHead title={`${L.length} shipments to sort by destination`} sub="Outbound sorting at fulfilment centres: each destination hub or station has its own chute. Hyperlocal shipments skip the hub and go straight to a rider." />
        {seg}
        <Card title="Destination chutes">
          <HT cols={['Chute', 'From', 'Destination', 'Shipments#', 'Weight#', '']}>
            {Object.entries(chutes).map(([key, os]) => {
              const [fc, to] = key.split('>')
              return (
                <tr key={key}>
                  <Td className="font-mono font-bold">CH-{to.replace('-', '')}</Td>
                  <Td>{FCS[fc].name}</Td>
                  <Td>{dest(to)}<br /><small className="text-muted">{STATIONS[to] ? 'Direct feeder' : 'Line-haul to gateway'}</small></Td>
                  <Td num>{os.length}</Td>
                  <Td num>{os.reduce((a, o) => a + o.wt, 0).toFixed(1)} kg</Td>
                  <Td>{!readOnly && <Button small variant="primary" onClick={() => bagIt(key)}>Bag & seal chute</Button>}</Td>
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
                  <Td>{!readOnly && <Button small variant="yellow" onClick={() => { hlDirect(o); bump(); toast(`${o.awb}: hub bypassed · ready for a rider`) }}>Direct dispatch</Button>}</Td>
                </tr>
              ))}
            </HT>
          </Card>
        )}
      </>
    )
  }

  // Artifact autoPlan: shipments on station bays shared out to riders (same PIN together, least loaded first).
  const plan = autoPlan(stns, orders)
  const handOver = (p) => {
    p.ids.forEach((id) => allocate1(fo(id), p.r))
    bump()
    toast(`${plural(p.ids.length, 'shipment')} handed to ${p.r}`)
  }
  return (
    <>
      <PageHead title="Route-based sorting" sub="Shipments on station bays grouped into rider routes in stop order, ready to hand over route by route." />
      {seg}
      <Card title={plural(plan.length, 'route')}>
        <HT cols={['Route', 'Station', 'Rider', 'Stops in order', 'Distance#', '']}>
          {plan.map((p, i) => {
            const os = nnSeq(p.ids.map(fo))
            return (
              <tr key={`${p.stn}|${p.r}`}>
                <Td className="font-mono font-bold">RT-{p.stn.split('-')[1]}-{String(i + 1).padStart(2, '0')}</Td>
                <Td>{STATIONS[p.stn].name}</Td>
                <Td>{p.r}</Td>
                <Td>{os.map((o, j) => <div key={o.id} className="text-[13px] text-muted">{j + 1}. {o.awb} · {o.pin}</div>)}</Td>
                <Td num>{routeKm(os.map(oxy)).toFixed(1)} km</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => handOver(p)}>Hand over route</Button>}</Td>
              </tr>
            )
          })}
        </HT>
      </Card>
    </>
  )
}
