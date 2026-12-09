import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, LANES, VCOST, hubDist } from '@/data/network.js'
import { Button, Card, Field, Grid, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fmtN, inr } from '@/utils/format.js'
import { addLane, lh, simNet } from './services/networkPlan.js'

export default function NetworkPlanning({ readOnly }) {
  const { trips, cityOK } = useNetwork()
  const toast = useToast()
  const H = Object.keys(HUBS)
  const [f, setF] = useState({ sc: 'add', a: H[0], b: H[5] })
  const [sim, setSim] = useState(null)
  const now = simNet(LANES, '')
  const run = () => {
    if (f.sc === 'add' && f.a === f.b) return toast('Pick two different hubs', true)
    setSim({ ...f, r: f.sc === 'add' ? simNet([...LANES, [f.a, f.b]], '') : simNet(LANES, f.a), lanes: f.sc === 'add' ? LANES.length + 1 : LANES.filter(([x, y]) => x !== f.a && y !== f.a).length })
  }
  const add = () => {
    const err = addLane(f.a, f.b)
    if (err) return toast(err, true)
    setSim(null)
    toast(`Corridor ${f.a} ⇄ ${f.b} added`)
  }
  const stationsOf = (h) => Object.keys(STATIONS).filter((k) => STATIONS[k].city === h)
  const tripsBetween = (a, b) => trips.filter((t) => (t.from === a && t.to === b) || (t.from === b && t.to === a)).length

  return (
    <>
      <PageHead title="Network planning" sub="How gateways connect, which stations and PIN codes each covers, and the route hierarchy shipments follow." />
      <Kpis items={[{ v: H.length, l: 'Gateways' }, { v: LANES.length, l: 'Line-haul lanes' }, { v: Object.keys(STATIONS).length, l: 'Delivery stations' }, { v: Object.values(STATIONS).reduce((a, s) => a + s.pins.length, 0), l: 'PIN codes' }]} />
      <Grid>
        <Card title="Add corridor and simulate network">
          <div className="grid grid-cols-3 gap-x-3">
            <Field label="Scenario"><select className={inputCls} value={f.sc} onChange={(e) => setF({ ...f, sc: e.target.value })}><option value="add">Add a corridor</option><option value="close">Close a hub</option></select></Field>
            <Field label={f.sc === 'add' ? 'From' : 'Hub'}><select className={inputCls} value={f.a} onChange={(e) => setF({ ...f, a: e.target.value })}>{H.map((h) => <option key={h} value={h}>{HUBS[h].name}</option>)}</select></Field>
            {f.sc === 'add' && <Field label="To"><select className={inputCls} value={f.b} onChange={(e) => setF({ ...f, b: e.target.value })}>{H.map((h) => <option key={h} value={h}>{HUBS[h].name}</option>)}</select></Field>}
          </div>
          <div className="mb-3 flex gap-2">
            <Button onClick={run}>Simulate</Button>
            {!readOnly && f.sc === 'add' && <Button variant="primary" onClick={add}>Add corridor</Button>}
          </div>
          <Table cols={['Measure', 'Today', ...(sim ? ['Scenario'] : [])]}>
            <tr><Td>Average hub-to-hub time</Td><Td>{now.avg.toFixed(1)} h</Td>{sim && <Td><b>{sim.r.avg.toFixed(1)} h</b></Td>}</tr>
            <tr><Td>Hub pairs unreachable</Td><Td>{now.un}</Td>{sim && <Td><b>{sim.r.un}</b></Td>}</tr>
            <tr><Td>Corridors</Td><Td>{LANES.length}</Td>{sim && <Td><b>{sim.lanes}</b></Td>}</tr>
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">{sim ? (sim.sc === 'add' ? `Scenario: new corridor ${sim.a} ⇄ ${sim.b}.` : `Scenario: ${HUBS[sim.a].name} closed.`) : 'Times include 2 h handling at each hub.'}</p>
        </Card>
        <Card title="Route hierarchy">
          {H.filter(cityOK).map((h) => {
            const fcs = Object.entries(FCS).filter(([, v]) => v.city === h)
            const sts = stationsOf(h)
            return (
              <div key={h} className="border-b border-line py-2">
                <b>{HUBS[h].name}</b> <span className="font-mono text-sm text-muted">{h}</span>
                {fcs.map(([k, v]) => <div key={k} className="pl-4 text-sm">↳ FC · {v.name}</div>)}
                {sts.map((k) => <div key={k} className="pl-4 text-sm">↳ Station · {STATIONS[k].name} <span className="font-mono text-muted">{STATIONS[k].pins.join(', ')}</span></div>)}
                {!fcs.length && !sts.length && <div className="pl-4 text-sm text-muted">Transit gateway only</div>}
              </div>
            )
          })}
          <p className="mt-2 text-[13.5px] text-muted">Gateway → fulfilment centres and delivery stations → PIN codes.</p>
        </Card>
      </Grid>
      <Card title="Corridor operating cost">
        <Table cols={['Corridor', 'Transit', 'Trip cost (32 ft)#', 'Trips a month#', 'Monthly cost#']}>
          {LANES.map(([a, b]) => {
            const d = hubDist(a, b)
            const cost = d * 7 * VCOST['32 ft MXL']
            const n = d < 120 ? 90 : 30
            return <tr key={a + b}><Td><b>{a} ⇄ {b}</b></Td><Td>{lh(a, b)} h</Td><Td num>{inr(cost)}</Td><Td num>{n}</Td><Td num>{inr(cost * n)}</Td></tr>
          })}
        </Table>
      </Card>
      <Card title="Hub connectivity">
        <Table cols={['From', 'To', 'Distance#', 'Transit', 'Departures', 'Trips · period#']}>
          {LANES.map(([a, b]) => {
            const d = hubDist(a, b)
            return <tr key={a + b}><Td>{HUBS[a].name}</Td><Td>{HUBS[b].name}</Td><Td num>{fmtN(d * 7)} km</Td><Td>{lh(a, b)} h</Td><Td>{d < 120 ? '3 daily' : 'Daily 21:00'}</Td><Td num>{tripsBetween(a, b)}</Td></tr>
          })}
        </Table>
      </Card>
      <Card title="Coverage gaps">
        {H.filter((h) => !stationsOf(h).length).length ? (
          <Table cols={['Gateway', 'Gap']}>
            {H.filter((h) => !stationsOf(h).length).map((h) => <tr key={h}><Td>{HUBS[h].name}</Td><Td>No delivery station · city not served for last mile</Td></tr>)}
          </Table>
        ) : (
          <p className="text-muted">Every gateway has at least one delivery station.</p>
        )}
      </Card>
    </>
  )
}
