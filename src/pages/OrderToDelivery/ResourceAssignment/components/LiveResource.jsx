/* Live Resource assignment: planned WMS trips get a vehicle (fleet master or a market vehicle with its real number)
   and a driver (fleet and recent-trip drivers). Carrier booking stays on the sample. Text follows the samples. */
import { useCallback, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { resourceApi } from '@/services/dmsApi.js'
import { Badge, Button, Card, Empty, Field, Grid, Kpis, LinkBtn, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { Sel, Steps } from '@/pages/OrderToDelivery/OutboundDispatch/components/parts.jsx'
import { Sub } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { Waiting, useLoad } from '@/pages/OrderToDelivery/HubOperations/components/LiveYard.jsx'
import { fT, fmtN, inr, plural } from '@/utils/format.js'
import { KV, UBar } from './parts.jsx'

const KEY = 'dms_ra_trip'
const vehOk = (t) => !!t.matched
const drvOk = (t) => !!t.assigned && (!t.needCo || !!t.co)
const lane = (t) => `${t.from} → ${t.to || '—'}`
const getBoard = () => resourceApi.board()

// the trip chosen on one screen stays chosen on the others (sample RA_UI.rat)
function useTrip(T) {
  const [cur, setCur] = useState(() => sessionStorage.getItem(KEY) || '')
  const t = T.find((x) => x.no === cur) ?? T[0]
  const pick = (no) => { sessionStorage.setItem(KEY, no); setCur(no) }
  return [t, pick]
}
const TripSelect = ({ T, t, pick }) => (T.length ? <Sel label="Trip" value={t.no} onChange={pick} options={T.map((x) => [x.no, `${x.no} · ${lane(x)}`])} /> : null)

function Pipeline({ T, cur }) {
  const steps = [
    ['1', 'Vehicle matching', `${T.filter(vehOk).length} of ${T.length} matched`, '/resource-assignment/vehicle-matching'],
    ['2', 'Driver assignment', `${T.filter(drvOk).length} of ${T.length} assigned`, '/resource-assignment/driver-assignment'],
    ['3', 'AWB / carrier booking', 'Partner carriers', '/resource-assignment/awb-carrier-booking'],
  ]
  return <Card title="Assignment flow"><Steps steps={steps} cur={cur} /></Card>
}

/* ───────── Assignment overview ───────── */
export function LiveAssignmentOverview() {
  const { data, err, load } = useLoad(getBoard)
  const navigate = useNavigate()
  if (!data) return <Waiting title="Resource assignment" err={err} load={load} />
  const T = data.trips
  const go = (t, p) => { sessionStorage.setItem(KEY, t.no); navigate(`/resource-assignment/${p}`) }
  return (
    <>
      <PageHead title="Resource assignment" sub="Match a vehicle to every planned trip, assign a qualified driver, and book third-party carriers with their AWBs and manifests." />
      <Pipeline T={T} cur="" />
      <Kpis items={[
        { v: T.filter((t) => !vehOk(t)).length, l: 'Trips without a matched vehicle', to: '/resource-assignment/vehicle-matching' },
        { v: T.filter((t) => !drvOk(t)).length, l: 'Trips without a confirmed driver', to: '/resource-assignment/driver-assignment' },
        { v: T.filter((t) => t.needCo).length, l: 'Long trips needing two drivers' },
        { v: '—', l: 'Carrier bookings awaiting handover', to: '/resource-assignment/awb-carrier-booking' },
      ]} />
      <Card title="Planned trips">
        {T.length ? (
          <Table cols={['Trip', 'Lane', 'Load', 'Departs', 'Vehicle', 'Driver']}>
            {T.map((t) => (
              <tr key={t.no}>
                <Td className="font-mono">{t.no}</Td>
                <Td>{lane(t)}<br /><small>{t.kind} · {t.hrs ?? '—'} h</small></Td>
                <Td>{fmtN(t.wt)} kg</Td>
                <Td>{t.etd ? fT(t.etd) : '—'}</Td>
                <Td>{vehOk(t) ? <Badge tone="g">{t.veh}</Badge> : <LinkBtn onClick={() => go(t, 'vehicle-matching')}>Match vehicle</LinkBtn>}</Td>
                <Td>{drvOk(t) ? <Badge tone="g">{t.drv}{t.co ? ` + ${t.co.name}` : ''}</Badge> : <LinkBtn onClick={() => go(t, 'driver-assignment')}>Assign driver</LinkBtn>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No planned trips in this scope. Plan trips in Outbound dispatch.</Empty>}
      </Card>
    </>
  )
}

/* one trip's candidates, reloaded with the board after every step */
function useTripCands(fetcher) {
  const { data, err, load } = useLoad(getBoard)
  const T = data?.trips || []
  const [t, pick] = useTrip(T)
  const no = t?.no || ''
  const get = useCallback(() => (no ? fetcher(no) : Promise.resolve(null)), [no, fetcher])
  const c = useLoad(get)
  const reload = async () => { await load(); await c.load() }
  return { data, err, load, T, t, pick, cands: c.data, cErr: c.err, reload }
}

/* ───────── Vehicle matching ───────── */
const getVeh = (no) => resourceApi.vehicles(no)
const VM_SUB = 'Ranks own and market vehicles for each trip. Capacity, documents, cargo needs and availability are hard rules; cost, readiness and fill decide the order.'

export function LiveVehicleMatching({ readOnly }) {
  const toast = useToast()
  const { data, err, load, T, t, pick, cands, cErr, reload } = useTripCands(getVeh)
  const [busy, setBusy] = useState(false)
  const [spot, setSpot] = useState(null)
  if (!data) return <Waiting title="Vehicle matching" err={err} load={load} />
  const head = <><PageHead title="Vehicle matching" sub={VM_SUB} actions={<TripSelect T={T} t={t} pick={pick} />} /><Pipeline T={T} cur="vehicle-matching" /></>
  if (!t) return <>{head}<Empty>No planned trips to match</Empty></>
  const C = cands && cands.trip?.no === t.no ? cands.cands : null
  const match = async (body) => {
    setBusy(true)
    try {
      const r = await resourceApi.match(t.no, body)
      toast(r.spot ? `${r.vend} ${r.type} booked for ${r.trip}: ${r.vehicle}` : `${r.vehicle} matched to ${r.trip}`)
      setSpot(null)
      await reload()
    } catch (e) {
      if (spot) setSpot({ ...spot, msg: e.message || 'Could not save' })
      else toast(e.message || 'Could not save', true)
    }
    setBusy(false)
  }
  return (
    <>
      {head}
      <Grid cols="g21">
        <Card title={`Candidates for ${t.no}`}>
          <Sub>Cost is the estimated trip cost for this lane.</Sub>
          {!C ? <p className="text-[14.5px] text-muted">{cErr || 'Loading…'}</p> : C.length ? (
            <Table cols={['Vehicle', 'Type', 'Ownership', 'Fill', 'Cost#', 'Ready', 'Score', '']}>
              {C.map((c, i) => (
                <tr key={c.id} className={c.hard.length ? '[&>td]:bg-[#fde8ea]' : ''}>
                  <Td><b className="font-mono">{c.id}</b>{c.hard.length ? <><br /><small className="text-accent">{c.hard.join(' · ')}</small></> : c.soft.length > 0 && <><br /><small>{c.soft.join(' · ')}</small></>}</Td>
                  <Td>{c.t}<br /><small>{fmtN(c.cap)} kg</small></Td>
                  <Td><small>{c.own}</small></Td>
                  <Td className="min-w-[80px]"><UBar u={Math.min(100, c.fill)} /></Td>
                  <Td num>{c.cost == null ? '—' : inr(c.cost)}</Td>
                  <Td className={c.late ? 'text-accent' : ''}>{c.ready ? fT(c.ready) : '—'}{c.late && <><br /><small>after departure</small></>}</Td>
                  <Td>{c.hard.length ? <Badge tone="r">Not eligible</Badge> : <b>{c.score}</b>}</Td>
                  <Td>{!readOnly && !c.hard.length && (t.matched && c.k === 'own' && t.veh === c.id ? <Badge tone="g">Matched</Badge> : (
                    <Button small disabled={busy} variant={i === 0 ? 'primary' : 'default'} onClick={() => (c.k === 'spot' ? setSpot({ type: c.t, no: '', tr: '', msg: '' }) : match({ regNo: c.id }))}>{c.k === 'spot' ? 'Book' : 'Match'}</Button>
                  ))}</Td>
                </tr>
              ))}
            </Table>
          ) : <Empty>No vehicles based at this origin</Empty>}
        </Card>
        <Card title="Trip requirements">
          <KV rows={[
            ['Lane', `${lane(t)} · ${t.kind}`], ['Distance', `${t.km == null ? '—' : fmtN(t.km)} km · ${t.hrs ?? '—'} h`],
            ['Load', `${fmtN(t.wt)} kg · ${plural(t.bags, 'bag')}`], ['Special cargo', t.cargo.join(', ') || 'None'],
            ['Departs', t.etd ? fT(t.etd) : '—'], ['Current vehicle', t.matched ? <><b>{t.veh}</b> · {t.vt}<br /><small>Matched by {t.matched.by}{t.matched.vend ? ` · ${t.matched.vend}` : ''}</small></> : `${t.veh} (provisional)`],
          ]} />
        </Card>
      </Grid>
      {spot && (
        <Modal title={`Book a market ${spot.type}`} onClose={() => setSpot(null)} footer={<><Button onClick={() => setSpot(null)}>Cancel</Button><Button variant="primary" disabled={busy} onClick={() => match({ type: spot.type, vehicleNo: spot.no, transporter: spot.tr })}>Book</Button></>}>
          <Field label="Vehicle number"><input className={inputCls} placeholder="KA01AB1234" maxLength={20} value={spot.no} onChange={(e) => setSpot({ ...spot, no: e.target.value.toUpperCase() })} /></Field>
          <Field label="Transporter"><input className={inputCls} maxLength={80} value={spot.tr} onChange={(e) => setSpot({ ...spot, tr: e.target.value })} /></Field>
          <p className="text-[13.5px] text-muted">Vehicle and driver documents checked at the gate</p>
          {spot.msg && <p className="mt-2 font-semibold text-accent">{spot.msg}</p>}
        </Modal>
      )}
    </>
  )
}

/* ───────── Driver assignment ───────── */
const getDrv = (no) => resourceApi.drivers(no)
const DA_SUB = 'Assigns qualified, rested drivers. Licence class, validity, dangerous-goods certification and the 11-hour driving limit are hard rules. Trips over 10 hours need a second driver.'

export function LiveDriverAssignment({ readOnly }) {
  const toast = useToast()
  const { data, err, load, T, t, pick, cands, cErr, reload } = useTripCands(getDrv)
  const [busy, setBusy] = useState(false)
  if (!data) return <Waiting title="Driver assignment" err={err} load={load} />
  const head = <><PageHead title="Driver assignment" sub={DA_SUB} actions={<TripSelect T={T} t={t} pick={pick} />} /><Pipeline T={T} cur="driver-assignment" /></>
  if (!t) return <>{head}<Empty>No planned trips</Empty></>
  const C = cands && cands.trip?.no === t.no ? cands.cands : null
  const step = async (fn, d) => {
    setBusy(true)
    try {
      const r = await fn(t.no, d.key)
      toast(fn === resourceApi.assign ? `${r.driver} assigned to ${r.trip}` : `${r.driver} added as co-driver`)
      await reload()
    } catch (e) { toast(e.message || 'Could not save', true) }
    setBusy(false)
  }
  return (
    <>
      {head}
      {!t.matched && <p className="mb-3 text-[13.5px] text-muted">Vehicle not matched yet. <Link to="/resource-assignment/vehicle-matching" className="font-semibold text-info hover:underline">Match a vehicle</Link> first so the licence check uses the right vehicle.</p>}
      <Grid cols="g21">
        <Card title={`Drivers for ${t.no}`}>
          {!C ? <p className="text-[14.5px] text-muted">{cErr || 'Loading…'}</p> : C.length ? (
            <Table cols={['Driver', 'Licence', 'Home hub', 'Driven in 24 h#', 'Skills', 'Rating#', 'Score', '']}>
              {C.map((d, i) => (
                <tr key={d.key} className={d.hard.length ? '[&>td]:bg-[#fde8ea]' : ''}>
                  <Td><b>{d.n}</b> <small className="font-mono">{d.id}</small>{d.hard.length ? <><br /><small className="text-accent">{d.hard.join(' · ')}</small></> : d.soft.length > 0 && <><br /><small>{d.soft.join(' · ')}</small></>}</Td>
                  <Td>—</Td>
                  <Td>{d.home}</Td><Td num>{d.hrs} h</Td><Td><small>—</small></Td><Td num>—</Td>
                  <Td>{d.hard.length ? <Badge tone="r">Not eligible</Badge> : <b>{d.score}</b>}</Td>
                  <Td>
                    {!readOnly && !d.hard.length && (t.assigned && t.drv === d.n ? <Badge tone="g">Driver</Badge> : t.co?.name === d.n ? <Badge tone="g">Co-driver</Badge> : (
                      <div className="flex gap-1.5">
                        <Button small disabled={busy} variant={i === 0 ? 'primary' : 'default'} onClick={() => step(resourceApi.assign, d)}>Assign</Button>
                        {t.needCo && t.assigned && t.drv !== d.n && <Button small disabled={busy} onClick={() => step(resourceApi.coDriver, d)}>Co-driver</Button>}
                      </div>
                    ))}
                  </Td>
                </tr>
              ))}
            </Table>
          ) : <Empty>No drivers on this origin&apos;s vehicles or recent trips</Empty>}
        </Card>
        <Card title="Assignment">
          <KV rows={[
            ['Trip', <>{t.no} · {t.hrs ?? '—'} h{t.needCo && <b> · two drivers required</b>}</>], ['Vehicle', `${t.veh} · ${t.vt}`],
            ['Driver', t.assigned ? <><b>{t.drv}</b> · {t.ph || '—'}<br /><small>Assigned by {t.assigned.by}</small></> : 'Not assigned'],
            ...(t.needCo ? [['Co-driver', t.co ? <b>{t.co.name}</b> : <span className="text-accent">Required</span>]] : []),
            ['Rest rule', 'Maximum 11 hours driving in 24 hours per driver'],
          ]} />
        </Card>
      </Grid>
    </>
  )
}
