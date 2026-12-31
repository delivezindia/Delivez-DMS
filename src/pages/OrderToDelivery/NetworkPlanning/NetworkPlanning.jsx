import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, LANES, NETWORK, VCOST, hubDist } from '@/data/network.js'
import { Button, Card, Field, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fmtN, inr } from '@/utils/format.js'
import { addLane, lh, simNet } from './services/networkPlan.js'
import { Sub } from '@/pages/OrderToDelivery/Planning/components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveNetwork } from './components/LiveNetwork.jsx'

function SampleNetworkPlanning({ readOnly }) {
  const { cityOK } = useNetwork()
  const toast = useToast()
  const H = Object.keys(HUBS)
  const [f, setF] = useState({ sc: 'add', a: H[0], b: H[5] })
  const [sim, setSim] = useState(null)
  const now = simNet(LANES, '')
  const run = () => {
    if (f.sc === 'add' && f.a === f.b) return toast('Pick two different hubs', true)
    // An existing corridor is not simulated as a new one (Add corridor refuses it too).
    if (f.sc === 'add' && LANES.some(([x, y]) => (x === f.a && y === f.b) || (x === f.b && y === f.a))) { setSim(null); return toast('That corridor already exists', true) }
    setSim({ ...f, r: f.sc === 'add' ? simNet([...LANES, [f.a, f.b]], '') : simNet(LANES, f.a), lanes: f.sc === 'add' ? LANES.length + 1 : LANES.filter(([x, y]) => x !== f.a && y !== f.a).length })
  }
  const add = () => {
    const err = addLane(f.a, f.b)
    if (err) return toast(err, true)
    setSim(null)
    toast(`Corridor ${HUBS[f.a].name} ⇄ ${HUBS[f.b].name} added`)
  }
  const stationsOf = (h) => Object.keys(STATIONS).filter((k) => STATIONS[k].city === h)
  // Every trip on the lane (artifact S.trips), not only those in the header scope.
  const tripsBetween = (a, b) => NETWORK.trips.filter((t) => (t.from === a && t.to === b) || (t.from === b && t.to === a)).length

  return (
    <>
      <PageHead title="Network planning" sub="How gateways connect, which stations and PIN codes each covers, and the route hierarchy shipments follow." />
      <Card title="Corridor operating cost">
        <Table cols={['Corridor', 'Transit', 'Trip cost (32 ft)#', 'Trips a month#', 'Monthly cost#']}>
          {LANES.map(([a, b]) => {
            const d = hubDist(a, b)
            const cost = d * 7 * VCOST['32 ft MXL']
            const n = d < 120 ? 90 : 30
            return <tr key={a + b}><Td>{HUBS[a].name} ⇄ {HUBS[b].name}</Td><Td>{lh(a, b)} h</Td><Td num>{inr(cost)}</Td><Td num>{n}</Td><Td num>{inr(cost * n)}</Td></tr>
          })}
        </Table>
      </Card>
      <Card title="Add corridor and simulate network">
        <Sub>{sim ? (sim.sc === 'add' ? `Scenario: new corridor ${HUBS[sim.a].name} ⇄ ${HUBS[sim.b].name}.` : `Scenario: ${HUBS[sim.a].name} closed.`) : 'Times include 2 h handling at each hub.'}</Sub>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-x-3">
          <Field label="Scenario"><select className={inputCls} value={f.sc} onChange={(e) => setF((q) => ({ ...q, sc: e.target.value }))}><option value="add">Add a corridor</option><option value="close">Close a hub</option></select></Field>
          <Field label="From / hub"><select className={inputCls} value={f.a} onChange={(e) => setF((q) => ({ ...q, a: e.target.value }))}>{H.map((h) => <option key={h} value={h}>{HUBS[h].name}</option>)}</select></Field>
          <Field label="To"><select className={inputCls} value={f.b} onChange={(e) => setF((q) => ({ ...q, b: e.target.value }))}>{H.map((h) => <option key={h} value={h}>{HUBS[h].name}</option>)}</select></Field>
        </div>
        <div className="mt-2 mb-3 flex gap-2">
          <Button onClick={run}>Simulate</Button>
          {!readOnly && <Button variant="primary" onClick={add}>Add corridor</Button>}
        </div>
        <Table cols={['Measure', 'Today', sim ? 'Scenario' : '']}>
          <tr><Td>Average hub-to-hub time</Td><Td>{now.avg.toFixed(1)} h</Td><Td>{sim ? `${sim.r.avg.toFixed(1)} h` : ''}</Td></tr>
          <tr><Td>Hub pairs unreachable</Td><Td>{now.un}</Td><Td>{sim ? sim.r.un : ''}</Td></tr>
          <tr><Td>Corridors</Td><Td>{LANES.length}</Td><Td>{sim ? sim.lanes : ''}</Td></tr>
        </Table>
      </Card>
      <Kpis items={[{ v: H.length, l: 'Gateways' }, { v: LANES.length, l: 'Line-haul lanes' }, { v: Object.keys(STATIONS).length, l: 'Delivery stations' }, { v: Object.values(STATIONS).reduce((a, s) => a + s.pins.length, 0), l: 'PIN codes' }]} />
      <Card title="Route hierarchy">
        <Sub>Gateway → fulfilment centres and delivery stations → PIN codes.</Sub>
        {H.filter(cityOK).map((h) => {
          const fcs = Object.entries(FCS).filter(([, v]) => v.city === h)
          const sts = stationsOf(h)
          return (
            <div key={h} className="border-b border-line py-2">
              <b>{HUBS[h].name}</b> <small className="font-mono text-muted">{h}</small>
              {fcs.map(([k, v]) => <div key={k} className="pl-4 text-sm">↳ FC · {v.name}</div>)}
              {sts.map((k) => <div key={k} className="pl-4 text-sm">↳ Station · {STATIONS[k].name} <small className="font-mono text-muted">{STATIONS[k].pins.join(', ')}</small></div>)}
              {!sts.length && <div className="pl-4 text-sm"><small className="text-muted">Transit gateway only</small></div>}
            </div>
          )
        })}
      </Card>
      <Card title="Hub connectivity">
        <Table cols={['From', 'To', 'Distance#', 'Transit', 'Departures', 'Trips · period#']}>
          {LANES.map(([a, b]) => {
            const d = hubDist(a, b)
            return <tr key={a + b}><Td>{HUBS[a].name}</Td><Td>{HUBS[b].name}</Td><Td num>{fmtN(d * 7)} km</Td><Td>{(2 + d * 0.045).toFixed(1)} h</Td><Td>{d < 120 ? '3 daily' : 'Daily 21:00'}</Td><Td num>{tripsBetween(a, b)}</Td></tr>
          })}
        </Table>
      </Card>
      <Card title="Coverage gaps">
        <Table empty cols={['Gateway', 'Gap']}>
          {H.filter((h) => !stationsOf(h).length).map((h) => <tr key={h}><Td>{HUBS[h].name}</Td><Td>No delivery station · city not served for last mile</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}

// API mode: live data from the DMS backend (Network planning service); otherwise the reference sample.
export default function NetworkPlanning(props) {
  return USE_API ? <LiveNetwork {...props} /> : <SampleNetworkPlanning {...props} />
}
