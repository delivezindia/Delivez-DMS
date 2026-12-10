import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { STATIONS } from '@/config/scope.js'
import { RIDERS } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Grid, Modal, PageHead, StatusBadge, Table, Td, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { inr, plural } from '@/utils/format.js'
import { PLAN_UI, POOLS, ROUTES, VEH, buildRoute, cgOf, day0, fo, hmDay, i2d, inPlanning, plSlot, publishRoute, rMet, recalcPool, riderLoad, routeChecks, routeReady } from './services/planning.js'
import { CargoBadge, Head, NoStations, RouteMap, StationSelect, usePlanning } from './components/parts.jsx'

const selCls = 'min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] disabled:opacity-60'

export default function RouteBuilder({ readOnly }) {
  const { stations, stn } = usePlanning()
  const { user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [del, setDel] = useState(false)
  const who = user?.roleLabel ?? 'Ops user'
  const R = ROUTES.filter((r) => r.stn === stn)
  const r = R.find((x) => x.id === PLAN_UI.route) ?? R[R.length - 1]
  const waiting = POOLS.filter((p) => p.stn === stn && p.st === 'Approved' && p.ids.length)

  const head = (
    <PageHead
      title="Route builder"
      sub="Turn an approved pool into a route: choose the vehicle and rider, set the start time and arrange the stops. Send it to the optimisation engine or publish it to dispatch."
      actions={
        <Head>
          <StationSelect stations={stations} value={stn} />
          {R.length > 0 && (
            <label className="flex flex-col gap-1 text-[13.5px] text-muted">
              Route
              <select className={selCls} value={r?.id ?? ''} onChange={(e) => { PLAN_UI.route = e.target.value; bump() }}>
                {R.map((x) => <option key={x.id} value={x.id}>{x.id} · {i2d(x.d)} · {x.st}</option>)}
              </select>
            </label>
          )}
        </Head>
      }
    />
  )
  if (!stations.length) return <>{head}<Card><NoStations /></Card></>

  const waitingCard = waiting.length > 0 && (
    <Card title="Approved pools waiting for a route">
      <Table cols={['Pool', 'Day', 'Stops#', 'Weight#', 'Vehicle', '']}>
        {waiting.map((p) => (
          <tr key={p.id}>
            <Td className="font-mono">{p.id}</Td>
            <Td>{i2d(p.d)}</Td>
            <Td num>{p.ids.length}</Td>
            <Td num>{p.wt} kg</Td>
            <Td>{VEH[p.veh].n}</Td>
            <Td>{!readOnly && <Button small variant="yellow" onClick={() => { const x = buildRoute(p, who); PLAN_UI.route = x.id; PLAN_UI.result = null; bump(); toast(`${x.id} built from ${p.id}`) }}>Build route</Button>}</Td>
          </tr>
        ))}
      </Table>
    </Card>
  )

  if (!r)
    return (
      <>
        {head}
        {waitingCard}
        <Card title="No routes yet">
          <p className="mb-2">Approve pools in the pooling engine, then build routes from them here.</p>
          <Link to="/planning/pooling-engine" className="font-semibold text-info">Open pooling engine</Link>
        </Card>
      </>
    )

  const m = rMet(r)
  const os = r.seq.map(fo).filter(Boolean)
  const V = VEH[r.veh]
  const locked = r.st === 'Published' || readOnly
  const ready = routeReady(r)
  const [block, warn] = r.st === 'Published' ? [[], []] : routeChecks(r)
  const { routes: sameDay } = riderLoad(r.stn, r.d, r)
  const pool = () => POOLS.find((x) => x.id === r.pool)
  const touch = () => {
    r.st = 'Draft'
    PLAN_UI.result = null
    bump()
  }
  const edit = (k, v) => {
    if (locked) return
    r[k] = v
    touch()
  }
  const move = (i, dir) => {
    const j = i + dir
    if (locked || j < 0 || j >= r.seq.length) return
    ;[r.seq[i], r.seq[j]] = [r.seq[j], r.seq[i]]
    touch()
  }
  const remove = (id) => {
    if (locked) return
    r.seq = r.seq.filter((x) => x !== id)
    const p = pool()
    if (p) {
      p.ids = p.ids.filter((x) => x !== id)
      recalcPool(p)
    }
    r.hist.push(`Removed ${id}; back in the pool`)
    touch()
    toast('Stop removed; the shipment is back in the pool')
  }
  const publish = () => {
    if (block.length) return toast(block[0], true)
    const drs = publishRoute(r, who)
    PLAN_UI.result = null
    toast(drs ? `${drs} created for ${r.rider}: ${plural(r.seq.length, 'stop')} out for delivery` : `${r.id} scheduled; publish it once every shipment is at the station`)
  }
  const doDelete = () => {
    ROUTES.splice(ROUTES.indexOf(r), 1)
    const p = pool()
    if (p) {
      p.st = p.ids.length ? 'Approved' : 'Rejected'
      recalcPool(p)
    }
    PLAN_UI.route = ''
    PLAN_UI.result = null
    setDel(false)
    bump()
  }
  const notAt = os.filter((o) => o.st !== 'DS').length

  return (
    <>
      {head}
      {waitingCard}
      <Grid cols="g21">
        <Card title={`${r.id} · ${STATIONS[r.stn].name} · ${i2d(r.d)}`}>
          <p className="-mt-1.5 mb-3 text-[13.5px] text-muted">Status: {r.st}{r.hist.length ? ` · ${r.hist[r.hist.length - 1]}` : ''}</p>
          <div className="mb-3 flex flex-wrap gap-3">
            <label className="flex flex-col gap-1 text-[13.5px] text-muted">Vehicle
              <select className={selCls} disabled={locked} value={r.veh} onChange={(e) => edit('veh', e.target.value)}>
                {Object.entries(VEH).map(([k, v]) => <option key={k} value={k}>{v.n} · up to {v.cap} kg</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[13.5px] text-muted">Rider
              <select className={selCls} disabled={locked} value={r.rider} onChange={(e) => edit('rider', e.target.value)}>
                {(RIDERS[r.stn] || []).map((x) => {
                  const on = sameDay.filter((y) => y.rider === x).map((y) => y.id)
                  return <option key={x} value={x}>{x}{on.length ? ` (also on ${on.join(', ')})` : ''}</option>
                })}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[13.5px] text-muted">Start time
              <input type="time" className={selCls} disabled={locked} value={r.start} onChange={(e) => e.target.value && edit('start', e.target.value)} />
            </label>
          </div>
          {block.length > 0 && <ul className="mb-2 text-sm font-semibold text-accent">{block.map((x) => <li key={x}>{x}</li>)}</ul>}
          {warn.length > 0 && <ul className="mb-2 text-sm text-muted">{warn.map((x) => <li key={x}>{x}</li>)}</ul>}
          <Table cols={['#', 'Shipment', 'Slot', 'ETA', 'Weight#', 'Cargo', '']}>
            {os.map((o, i) => {
              const late = m.late.includes(o.id)
              const gone = r.st !== 'Published' && !inPlanning(o)
              return (
                <tr key={o.id} className={late || gone ? '[&>td]:bg-[#fde8ea]' : ''}>
                  <Td>{i + 1}</Td>
                  <Td><ShipLink o={o} sub={o.addr.split(', ').slice(-2).join(', ')} />{gone && <><br /><StatusBadge st={o.st} /></>}</Td>
                  <Td>{plSlot(o)}</Td>
                  <Td>{hmDay(m.eta[i])}{late && <><br /><small className="font-semibold text-accent">outside slot</small></>}</Td>
                  <Td num>{o.wt} kg</Td>
                  <Td><CargoBadge cg={cgOf(o)} /></Td>
                  <Td>
                    {!locked && (
                      <div className="flex gap-1">
                        <Button small disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">▲</Button>
                        <Button small disabled={i === os.length - 1} onClick={() => move(i, 1)} aria-label="Move down">▼</Button>
                        <Button small onClick={() => remove(o.id)}>Remove</Button>
                      </div>
                    )}
                  </Td>
                </tr>
              )
            })}
          </Table>
          {r.st === 'Published' ? (
            <p className="mt-3"><Badge tone="g">Published</Badge> <Link to="/lastmile-dispatch/dispatch-monitor" className="font-semibold text-info">Run sheet {r.drs}</Link></p>
          ) : (
            !readOnly && (
              <>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button disabled={!os.length} onClick={() => { PLAN_UI.stn = r.stn; PLAN_UI.date = r.d; PLAN_UI.result = null; navigate('/planning/optimization-engine') }}>Optimise this route</Button>
                  <Button variant="primary" disabled={block.length > 0} onClick={publish}>{ready ? 'Publish to dispatch' : 'Schedule for dispatch'}</Button>
                  <Button onClick={() => setDel(true)}>Delete route</Button>
                </div>
                {!ready && !block.length && (
                  <p className="mt-2 text-[13.5px] text-muted">
                    {r.d !== day0() ? `This route is for ${i2d(r.d)}. Schedule it now and publish it on the day.` : `${plural(notAt, 'shipment')} not at the station yet. Schedule the route now and publish it once they are inbound-scanned.`}
                  </p>
                )}
              </>
            )
          )}
        </Card>
        <div>
          <Card title="Route map">
            <RouteMap orders={os} late={m.late} />
            <p className="mt-2 text-[13.5px] text-muted">Numbered stops in delivery order; red stops miss their slot.</p>
          </Card>
          <Card title="Route summary">
            <dl className="grid grid-cols-[130px_1fr] gap-y-1 text-[14.5px]">
              {[['Stops', m.stops], ['Distance', `${m.km} km`], ['Duration', `${Math.floor(m.mins / 60)} h ${m.mins % 60} min`], ['Back at station', hmDay(m.end)], ['Load', `${m.wt} kg · ${m.fill}% of ${V.n}`], ['Cost', inr(m.cost)], ['Emissions', `${m.co2} kg CO₂e`], ['Slot misses', m.late.length]].map(([k, v]) => (
                <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className={k === 'Slot misses' && v ? 'font-semibold text-accent' : ''}>{v}</dd></div>
              ))}
            </dl>
          </Card>
        </div>
      </Grid>
      {del && (
        <Modal title={`Delete ${r.id}?`} onClose={() => setDel(false)} footer={<><Button variant="red" onClick={doDelete}>Delete</Button><Button onClick={() => setDel(false)}>Cancel</Button></>}>
          <p>Its {plural(r.seq.length, 'shipment')} go back to the pool and the pool returns to approved.</p>
        </Modal>
      )}
    </>
  )
}
