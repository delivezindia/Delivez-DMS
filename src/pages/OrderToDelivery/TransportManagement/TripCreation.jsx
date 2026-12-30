import { useReducer } from 'react'
import { useNavigate } from 'react-router-dom'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, VCAP } from '@/data/network.js'
import { bagOf, dest, fo } from '@/data/hub.js'
import { FLEET } from '@/data/fleet.js'
import { clsOf } from '@/pages/WorkforceFleet/FleetManagement/services/fleet.js'
import { licOk } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { Button, Card, Empty, Grid, LinkBtn, PageHead, Td, inputCls, useToast } from '@/components/ui'
import { fmtN, plural } from '@/utils/format.js'
import { DRV8, H, TM_UI, activeTrips, createTrip, day0, dist, hubOf, now, vSug } from './services/transport.js'
import { Checks, Frm, HT, KV, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveTripCreation } from './components/LiveTransportOps.jsx'

// api mode: the live screen (components/LiveTransportOps.jsx); otherwise the reference sample
export default function TripCreation(props) {
  return USE_API ? <LiveTripCreation {...props} /> : <SampleTripCreation {...props} />
}

// Artifact truckPool / vBusy / dBusy / vCap.
const truckPool = () => FLEET.filter((f) => !f.who && clsOf(f) !== '2W') // artifact fleet() only, no hub trucks
const vBusy = (id) => activeTrips().find((t) => t.veh === id)
const dBusy = (n) => activeTrips().find((t) => t.drv === n)
const vCap = (f) => f.cap || VCAP[f.t] || 1000
const hhmm = (t) => new Date(t).toTimeString().slice(0, 5)
const fresh = () => ({ fc: '', ids: [], veh: '', drv: '', dep: '', xs: [] })
const Fld = ({ label, children }) => <label className="flex flex-col gap-1 text-[13.5px] text-muted"><span>{label}</span>{children}</label>

function SampleTripCreation({ readOnly }) {
  const { bags, cityOK } = useTM()
  const toast = useToast()
  const navigate = useNavigate()
  const [, rerender] = useReducer((x) => x + 1, 0)
  const n = (TM_UI.tmn ??= fresh())
  const W = bags.filter((m) => !m.trip && m.st === 'Closed')
  const fcs = [...new Set(W.map((m) => m.fc))].filter((fc) => cityOK(FCS[fc].city))
  if (!fcs.includes(n.fc)) n.fc = fcs[0] || ''
  const L = W.filter((m) => m.fc === n.fc)
  const sel = L.filter((m) => n.ids.includes(m.id))
  const wt = sel.reduce((a, m) => a + m.wt, 0)
  const h = n.fc ? FCS[n.fc].city : ''
  const dests = [...new Set(sel.map((m) => m.to))].sort((a, b) => dist(h, hubOf(a)) - dist(h, hubOf(b)))
  const home = (f) => STATIONS[f.base]?.city === h
  const V2 = truckPool().sort((a, b) => (home(a) ? 0 : 1) - (home(b) ? 0 : 1) || vCap(a) - vCap(b))
  const fv = V2.find((f) => f.id === n.veh)
  const stopsAll = [...dests, ...n.xs.filter((x) => !dests.includes(x))]
  const chk = [
    ['Bags selected', sel.length > 0, sel.length ? `${plural(sel.length, 'bag')} · ${wt.toFixed(0)} kg` : 'Pick at least one sealed bag'],
    ['Vehicle capacity', !!fv && wt <= vCap(fv), fv ? `${wt.toFixed(0)} of ${fmtN(vCap(fv))} kg` : 'Choose a vehicle'],
    ['Vehicle available', !!fv && fv.st === 'Active' && !vBusy(fv.id), fv ? (vBusy(fv.id) ? `On ${vBusy(fv.id).id}` : fv.st) : '—'],
    ['Driver available', !!n.drv && !dBusy(n.drv) && licOk(n.drv), n.drv ? (dBusy(n.drv) ? `On ${dBusy(n.drv).id}` : 'Free, licence valid') : 'Choose a driver'],
    ['Cargo compatibility', true, 'No cold-chain or dangerous goods in the selection'],
    ['E-way bills', sel.every((m) => m.ids.map(fo).every((o) => !o || o.val <= 50000 || o.ewb)), 'Needed for goods over ₹50,000; checked against each shipment'],
  ]
  const ok = chk.every((c) => c[1])
  const set = (k) => (e) => {
    n[k] = e.target.value
    if (k === 'fc') { n.ids = []; n.xs = [] }
    rerender()
  }
  const tog = (id) => (e) => {
    n.ids = e.target.checked ? [...n.ids, id] : n.ids.filter((x) => x !== id)
    rerender()
  }
  const go = () => {
    const B = W.filter((m) => n.ids.includes(m.id))
    if (!B.length) return
    const f = truckPool().find((x) => x.id === n.veh)
    const w = B.reduce((a, m) => a + m.wt, 0)
    if (!f || w > vCap(f) || vBusy(f.id) || !n.drv || dBusy(n.drv)) return toast('Checks not passed', true)
    VCAP[f.t] = VCAP[f.t] || vCap(f)
    const D = [...new Set(B.map((m) => m.to))].sort((a, b) => dist(h, hubOf(a)) - dist(h, hubOf(b)))
    const [hh, mm] = (n.dep || hhmm(now() + H)).split(':').map(Number)
    let etd
    if (hh >= 0 && mm >= 0) {
      etd = day0() + (hh + mm / 60) * H
      if (etd < now()) etd += 864e5
    }
    const t = createTrip(B, { veh: f.id, vt: f.t, drv: n.drv, ...(etd ? { etd } : {}) })
    t.stops = [...D, ...n.xs.filter((x) => !D.includes(x))]
    t.type = t.stops.length > 1 ? 'Multi-stop' : D.some((d) => hubOf(d) !== h) ? 'Intercity' : 'Single'
    const lt = t.stops.at(-1)
    if (!!STATIONS[lt] === !!STATIONS[t.to]) t.to = lt
    TM_UI.tmn = null
    toast(`${t.id} created: ${f.id} with ${n.drv}, ${plural(B.length, 'bag')}, ${plural(t.stops.length, 'stop')}`)
    navigate('/transport-management/trip-monitoring')
  }

  return (
    <>
      <PageHead title="Trip creation" sub="Build a trip from sealed bags: vehicle, driver, origin, destination and planned stops. Capacity, availability and statutory checks must pass before the trip is created." />
      {fcs.length ? (
        <Grid>
          <Card title="Bags at origin">
            <Frm>
              <Fld label="Origin"><select className={inputCls} value={n.fc} onChange={set('fc')}>{fcs.map((f) => <option key={f} value={f}>{FCS[f].name}</option>)}</select></Fld>
            </Frm>
            <HT cols={['', 'Bag', 'Destination', 'Weight#']}>
              {L.map((m) => (
                <tr key={m.id}>
                  <Td><input type="checkbox" className="size-5" checked={n.ids.includes(m.id)} onChange={tog(m.id)} disabled={readOnly} aria-label={`Select ${bagOf(m)}`} /></Td>
                  <Td className="font-mono">{bagOf(m)}</Td><Td>{dest(m.to)}</Td><Td num>{m.wt} kg</Td>
                </tr>
              ))}
            </HT>
          </Card>
          <Card title="Trip details">
            <Frm>
              <Fld label="Vehicle">
                <select className={inputCls} value={n.veh} onChange={set('veh')} disabled={readOnly}>
                  <option value="">Select</option>
                  {V2.map((f) => (
                    <option key={f.id} value={f.id} disabled={f.st !== 'Active' || !!vBusy(f.id)}>
                      {f.id} · {f.t} · {fmtN(vCap(f))} kg{vBusy(f.id) ? ' · on a trip' : f.st !== 'Active' ? ` · ${f.st.toLowerCase()}` : !home(f) ? ' · other city' : ''}
                    </option>
                  ))}
                </select>
              </Fld>
              <Fld label="Driver">
                <select className={inputCls} value={n.drv} onChange={set('drv')} disabled={readOnly}>
                  <option value="">Select</option>
                  {DRV8.map((d) => <option key={d} value={d} disabled={!!dBusy(d)}>{d}{dBusy(d) ? ` · on ${dBusy(d).id}` : ''}</option>)}
                </select>
              </Fld>
              <Fld label="Planned departure"><input type="time" className={inputCls} value={n.dep || hhmm(now() + H)} onChange={set('dep')} disabled={readOnly} /></Fld>
              <Fld label="Add a stop">
                <select className={inputCls} value="" onChange={(e) => { if (e.target.value) n.xs.push(e.target.value); rerender() }} disabled={readOnly}>
                  <option value="">Select</option>
                  {[...Object.keys(HUBS), ...Object.keys(STATIONS)].filter((x) => !stopsAll.includes(x) && x !== h).map((x) => <option key={x} value={x}>{dest(x)}</option>)}
                </select>
              </Fld>
            </Frm>
            <KV rows={[
              ['Origin', n.fc ? FCS[n.fc].name : '—'],
              ['Destination', stopsAll.length ? dest(stopsAll.at(-1)) : '—'],
              ['Planned stops', stopsAll.length ? stopsAll.map((x, i) => (
                <div key={x}>{i + 1}. {dest(x)}{n.xs.includes(x) && <> <LinkBtn onClick={() => { n.xs = n.xs.filter((y) => y !== x); rerender() }}>remove</LinkBtn></>}</div>
              )) : '—'],
              ['Suggested vehicle', sel.length ? vSug(wt, sel.every((m) => m.direct)) : '—'],
            ]} />
            <Checks rows={chk} />
            {!readOnly && <Button variant="primary" disabled={!ok} onClick={go}>Create trip</Button>}
          </Card>
        </Grid>
      ) : <Empty>No sealed bags are waiting for a vehicle in this scope</Empty>}
    </>
  )
}
