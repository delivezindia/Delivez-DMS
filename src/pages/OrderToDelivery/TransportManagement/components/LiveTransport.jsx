// Transport management on live data (api mode), read-only: the WMS trips that carry Delivez shipments, the
// movement chain, first mile (DMS pickups, WMS supplier ASNs) and last mile (DMS run sheets). Same screens and
// wording as the reference. Trip steps here: incidents (logged in DMS, the delay added to the ETA), LR and Part-B,
// a smaller vehicle while the trip is planned. Vendor steps stay in WMS for now.
// Rules live on the server (Backend src/dms/services/transport.js).
import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { transportApi } from '@/services/dmsApi.js'
import { CFG } from '@/data/admin.js'
import { ST } from '@/data/network.js'
import { useShipmentDrawer } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Empty, Grid, Kpis, LinkBtn, Modal, PageHead, Td, inputCls, useToast } from '@/components/ui'
import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { fD, fT, fmtN, inr, plural } from '@/utils/format.js'
import { INCT, VLS, cutAfter, lsimCheck } from '../services/transport.js'
import { LoadSimView } from '../LoadSimulator.jsx'
import { Chain, Frm, HT, KV, MErr, Sel, Sub, UBar, lk } from './parts.jsx'

const MIN = 60e3
const H = 36e5
export const ms = (s) => (s ? new Date(s).getTime() : 0)
const depAt = (s) => s.departAt.split(':').map(Number)
// next departure of a schedule (its days and HH:MM), 0 when none in the coming week
export const nextDep = (s) => {
  const [hh, mm] = depAt(s)
  for (let i = 0; i < 8; i++) {
    const dt = new Date(new Date().setHours(hh, mm, 0, 0) + i * 864e5)
    if (s.days.includes(dt.getDay()) && dt.getTime() > Date.now()) return dt.getTime()
  }
  return 0
}
export const hubsOf = (t) => t.to.map((h) => h.name).join(', ') || '—'
export const costOf = (t) => (t.km && t.vehicle.ratePerKm ? t.km * t.vehicle.ratePerKm : 0)
const capOf = (t) => t.vehicle.capKg || 5000
const late = (t) => t.dep && ms(t.dep) > ms(t.etd) + 30 * MIN
// arrived within 15 min of the ETA (trips with an ETA)
const onTime = (L) => {
  const a = L.filter((t) => t.arr && t.eta)
  return a.length ? `${Math.round((a.filter((t) => ms(t.arr) <= ms(t.eta) + 15 * MIN).length / a.length) * 100)}%` : '—'
}
const tType = (t) => (t.kind === 'Line-haul' ? 'Intercity' : 'Round')
// road km between two points; 0 when either has no coordinates
export const kmBetween = (p, q) => {
  if (!p || !q) return 0
  const rad = (d) => (d * Math.PI) / 180
  const h = Math.sin(rad(q.lat - p.lat) / 2) ** 2 + Math.cos(rad(p.lat)) * Math.cos(rad(q.lat)) * Math.sin(rad(q.lng - p.lng) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h)) * 1.25
}
// share of the route done: departure to ETA (until live GPS is connected)
const progress = (t) => (t.st === 'Arrived' ? 1 : t.st === 'Departed' && t.eta ? Math.max(0, Math.min(1, (Date.now() - ms(t.dep)) / Math.max(1, ms(t.eta) - ms(t.dep)))) : 0)

// load once, refresh every minute; a failed refresh keeps what is on screen
export function useLive(fn) {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const seq = useRef(0)
  const shown = useRef(null) // the query whose data is on screen: a failed refresh of it keeps the data
  const load = useCallback(async () => {
    const my = ++seq.current
    try {
      const x = await fn()
      if (my === seq.current) { setD(x); setErr(''); shown.current = fn }
    } catch (e) {
      // a new query (header range changed) that fails must not leave the old range on screen
      if (my === seq.current && shown.current !== fn) { setD(null); setErr(e.message || 'Could not load') }
    }
  }, [fn])
  useEffect(() => {
    load()
    const id = setInterval(load, 60e3)
    return () => clearInterval(id)
  }, [load])
  return { d, err, load }
}
// run one step: toast the answer, reload the screen; one at a time
export function useStep(reload) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const go = async (fn, msg) => {
    if (busy) return null
    setBusy(true)
    try {
      const r = await fn()
      if (msg) toast(typeof msg === 'function' ? msg(r) : msg)
      await reload?.()
      return r ?? true
    } catch (e) {
      toast(e.message || 'Could not save', true)
      return null
    } finally {
      setBusy(false)
    }
  }
  return { busy, go, toast }
}
export const Waiting = ({ title, sub, err, load }) => (
  <><PageHead title={title} sub={sub} /><Card><p className="text-[14.5px] text-muted">{err ? <>{err} <LinkBtn onClick={load}>Try again</LinkBtn></> : 'Loading…'}</p></Card></>
)

/* ---------- Transport management (overview) ---------- */
const STEP = { NEW: 1, RTD: 1, MAN: 1, LH: 2, INB: 3, DS: 4, OFD: 4, NDR: 4, HOLD: 4, DEL: 5 }
export function LiveTransportOverview() {
  const { d, err, load } = useLive(transportApi.overview)
  const [pick, setPick] = useState('')
  const open = useShipmentDrawer()
  const title = 'Transport management'
  const sub = 'The full shipment movement chain, from pickup to final delivery, not just the last mile.'
  if (!d) return <Waiting title={title} sub={sub} err={err} load={load} />
  const { counts: n, trace, trips, pickups, sheets } = d
  const P = pickups.filter((p) => ['Requested', 'Assigned'].includes(p.st))
  const lhT = trips.filter((t) => t.kind === 'Line-haul' && t.st === 'Departed').length
  const chain = [
    { v: P.length, sub: `${P.reduce((a, p) => a + p.pk, 0)} packages to collect` },
    { v: n.NEW + n.RTD + n.MAN, sub: 'Shipments at origin, bagged or waiting' },
    { v: n.LH, sub: `${plural(lhT, 'truck')} on the road` },
    { v: n.INB, sub: 'Arrived, waiting to be sorted' },
    { v: n.DS + n.OFD, sub: `${n.OFD} out for delivery` },
    { v: n.deliveredToday, sub: `Delivered today · ${n.NDR} failed` },
  ]
  const hlN = trace.filter((o) => o.local).length
  const sel = trace.find((o) => o.orderId === pick) || trace.find((o) => o.code === 'LH') || trace[0]
  let cells = []
  if (sel) {
    const c = STEP[sel.code] ?? 0
    cells = Array.from({ length: 6 }, (_, i) =>
      i === c ? { cls: 'cur', sub: ST[sel.code]?.[0] ?? sel.code } : sel.local && (i === 2 || i === 3) ? { cls: 'skip', sub: 'Bypassed: direct local delivery' } : i < c ? { cls: 'done', sub: 'Done' } : { cls: 'todo', sub: 'Not yet' },
    )
  }
  const mm = trips.filter((t) => t.kind === 'Feeder')
  const lh = trips.filter((t) => t.kind === 'Line-haul')
  const rows = [
    ['First mile', 'Merchant pickups to FC', P.length, pickups.filter((p) => p.st === 'Picked').length, '—', pickups.length * 180],
    ['Middle mile', 'FC to station feeders and shuttles', mm.filter((t) => t.st !== 'Arrived').length, mm.filter((t) => t.st === 'Arrived').length, onTime(mm), mm.reduce((a, t) => a + costOf(t), 0)],
    ['Line-haul', 'Gateway to gateway', lh.filter((t) => t.st !== 'Arrived').length, lh.filter((t) => t.st === 'Arrived').length, onTime(lh), lh.reduce((a, t) => a + costOf(t), 0)],
    ['Last mile', 'Station to customer', sheets.filter((x) => x.st === 'Open').length, sheets.filter((x) => x.st === 'Closed').length, '—', sheets.reduce((a, x) => a + x.drops * 28, 0)],
  ]
  return (
    <>
      <PageHead title={title} sub={sub} />
      <Card title="Shipment movement chain">
        <Chain cells={chain} note={`Live counts across your scope. Example multi-leg shipment shown in order; direct local deliveries (${hlN} so far) bypass the intermediate hubs.`} />
      </Card>
      {sel && (
        <Card title="Trace a shipment">
          <Frm>
            <Sel label="Shipment" value={sel.orderId} onChange={setPick}>
              {trace.map((o) => <option key={o.orderId} value={o.orderId}>{o.awb || o.orderId} · {ST[o.code]?.[0] ?? o.code} · {o.hub.city}</option>)}
            </Sel>
          </Frm>
          <Chain cells={cells} note={<>{sel.from || 'Warehouse'} → {sel.hub.name}{sel.hub.city ? `, ${sel.hub.city}` : ''}{sel.local ? ' · same-city express, hubs bypassed' : ''} · <LinkBtn onClick={() => open(sel.orderId)}>Full details</LinkBtn></>} />
        </Card>
      )}
      <Card title="Legs">
        <Sub>Pickup cost ₹180 per request and last-mile ₹28 per drop are planning rates.</Sub>
        <HT cols={['Leg', 'Covers', 'Active#', 'Completed#', 'On time', 'Cost#']}>
          {rows.map((r) => <tr key={r[0]}><Td><b>{r[0]}</b></Td><Td>{r[1]}</Td><Td num>{r[2]}</Td><Td num>{r[3]}</Td><Td>{r[4]}</Td><Td num>{inr(r[5])}</Td></tr>)}
        </HT>
      </Card>
      <Grid>
        <Card title="First mile · active">
          <HT cols={['Pickup', 'Merchant', 'Status']}>
            {P.slice(0, 8).map((p) => <tr key={p.id}><Td className="font-mono">{p.id}</Td><Td>{p.mer}</Td><Td>{p.st}</Td></tr>)}
          </HT>
        </Card>
        <Card title="Middle mile · active">
          <HT cols={['Trip', 'Lane', 'Status']}>
            {mm.filter((t) => t.st !== 'Arrived').slice(0, 8).map((t) => <tr key={t.no}><Td className="font-mono">{t.no}</Td><Td>{t.from.name} → {hubsOf(t)}</Td><Td>{t.st}</Td></tr>)}
          </HT>
        </Card>
        <Card title="Line-haul · active">
          <HT cols={['Trip', 'Lane', 'ETA']}>
            {lh.filter((t) => t.st !== 'Arrived').slice(0, 8).map((t) => <tr key={t.no}><Td className="font-mono">{t.no}</Td><Td>{t.from.name} → {hubsOf(t)}</Td><Td>{t.eta ? fT(ms(t.eta)) : '—'}</Td></tr>)}
          </HT>
        </Card>
        <Card title="Last mile · active">
          <HT cols={['Run sheet', 'Rider', 'Drops#']}>
            {sheets.filter((x) => x.st === 'Open').slice(0, 8).map((x) => <tr key={x.id}><Td className="font-mono">{x.id}</Td><Td>{x.rider}</Td><Td num>{x.drops}</Td></tr>)}
          </HT>
        </Card>
      </Grid>
    </>
  )
}

/* ---------- Trip monitoring ---------- */
const Lgd = ({ c }) => <span className="mx-1 inline-block size-2.5 rounded-full align-middle" style={{ background: c }} />
// facilities of these trips on a 400 × 470 box, by their coordinates
function netOf(trips) {
  const nodes = new Map()
  const add = (f, k) => f.at && !nodes.has(k) && nodes.set(k, { k, name: f.code || f.name, full: f.name, ...f.at })
  trips.forEach((t) => { add(t.from, `W:${t.from.code || t.from.name}`); t.to.forEach((h) => add(h, `H:${h.id}`)) })
  const L = [...nodes.values()]
  const lat = L.map((n) => n.lat), lng = L.map((n) => n.lng)
  const [a0, a1, g0, g1] = L.length ? [Math.min(...lat) - 0.5, Math.max(...lat) + 0.5, Math.min(...lng) - 0.5, Math.max(...lng) + 0.5] : [8, 35, 68, 97]
  const xy = (p) => ({ x: 20 + ((p.lng - g0) / (g1 - g0)) * 340, y: 20 + ((a1 - p.lat) / (a1 - a0)) * 410 })
  return { nodes: L.map((n) => ({ ...n, ...xy(n) })), xy }
}
function posOf(t, nodes) {
  const p = progress(t)
  const pct = Math.round(p * 100)
  if (t.st === 'Planned') return { p, txt: `At ${t.from.name}` }
  if (t.kind === 'Feeder') return { p, txt: `Inside ${t.from.city || t.from.name} · ${pct}% of route` }
  const a = t.from.at, b = t.to[0]?.at
  if (!a || !b || !t.km) return { p, txt: `${pct}% of route` }
  const at = { lat: a.lat + (b.lat - a.lat) * p, lng: a.lng + (b.lng - a.lng) * p }
  const near = nodes.slice().sort((x, y) => kmBetween(x, at) - kmBetween(y, at))[0]
  const nk = near ? Math.round(kmBetween(near, at)) : 0
  return { p, at, txt: `${Math.round(t.km * p)} of ${fmtN(t.km)} km${near ? ` · ${nk < 25 ? 'near' : `${nk} km from`} ${near.full}` : ''}` }
}
const Fld = ({ label, children }) => <label className="flex flex-col gap-1 text-[13.5px] text-muted"><span>{label}</span>{children}</label>
export function LiveTripMonitoring({ readOnly }) {
  const { d, err, load } = useLive(transportApi.trips)
  const [dlg, setDlg] = useState(null)
  const [mErr, setErr] = useState('')
  const { busy, go } = useStep(load)
  const title = 'Trip monitoring'
  const sub = 'Every trip on the road: actual departure, current location, live ETA and incidents reported by drivers or detected from GPS.'
  if (!d) return <Waiting title={title} sub={sub} err={err} load={load} />
  const T = d.trips.filter((t) => t.st !== 'Arrived').sort((a, b) => (a.st === 'Departed' ? 0 : 1) - (b.st === 'Departed' ? 0 : 1) || (ms(a.eta) || Infinity) - (ms(b.eta) || Infinity))
  const I = d.incidents.filter((i) => T.some((t) => t.no === i.trip) || i.st === 'Open')
  const openI = I.filter((i) => i.st === 'Open')
  const openOf = (t) => d.incidents.filter((i) => i.trip === t.no && i.st === 'Open').length
  const net = netOf(T)
  const types = INCT
  const tiGo = async () => {
    const n = dlg.note.trim()
    if (!n) return setErr('Add a short note')
    const r = await go(() => transportApi.incident(dlg.t.no, { type: dlg.ty, delayMin: Math.max(0, +dlg.dl || 0), note: n }), (x) => `${x.id} logged; ETA updated`)
    if (r) setDlg(null)
  }
  const lanes = [...new Map(T.flatMap((t) => t.to.filter((h) => h.at && t.from.at).map((h) => [`${t.from.code}>${h.id}`, [net.xy(t.from.at), net.xy(h.at)]]))).entries()]
  return (
    <>
      <PageHead title={title} sub={sub} />
      <Kpis items={[
        { v: T.filter((t) => t.st === 'Departed').length, l: 'On the road' },
        { v: T.filter((t) => t.st === 'Planned').length, l: 'Waiting to depart' },
        { v: T.filter((t) => t.st === 'Departed' && late(t)).length, l: 'Left late' },
        { v: openI.length, l: 'Open incidents', tone: openI.length ? 'r' : undefined },
      ]} />
      <Grid>
        <Card title="Network">
          <svg viewBox="0 0 400 470" className="w-full" role="img" aria-label="Trips on the network">
            <rect width="400" height="470" fill="var(--color-panel)" />
            {lanes.map(([k, [a, b]]) => <line key={k} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--color-line)" strokeWidth="2" />)}
            {net.nodes.map((h) => (
              <g key={h.k}>
                <rect x={h.x - 6} y={h.y - 6} width="12" height="12" rx="3" fill="#111" stroke="#FFCC00" strokeWidth="2" />
                <text x={h.x + 10} y={h.y + 4} fontSize="11" fill="currentColor">{h.name}</text>
              </g>
            ))}
            {T.filter((t) => t.st === 'Departed' && t.kind === 'Line-haul').map((t) => {
              const p = posOf(t, net.nodes)
              if (!p.at) return null
              const c = net.xy(p.at)
              return <circle key={t.no} cx={c.x} cy={c.y} r="7" fill={openOf(t) ? '#d64545' : t.eta && Date.now() > ms(t.eta) + 30 * MIN ? '#e0a800' : '#1f4fd1'}><title>{`${t.no} · ${p.txt}`}</title></circle>
            })}
          </svg>
          <p className="mt-2 text-[13.5px] text-muted"><Lgd c="#1f4fd1" />On schedule <Lgd c="#d64545" />Open incident <Lgd c="#111" />Hub</p>
        </Card>
        <Card title="Incidents">
          {I.length ? (
            <HT cols={['Incident', 'Trip', 'Type', 'Delay#', 'Status', '']}>
              {I.slice(0, 12).map((i) => (
                <tr key={i.id}>
                  <Td className="font-mono">{i.id}<br /><small className="font-sans text-muted">{fT(ms(i.at))}</small></Td>
                  <Td className="font-mono">{i.trip}</Td>
                  <Td>{i.type}<br /><small className="text-muted">{i.note}</small></Td>
                  <Td num>{i.delayMin ? `${i.delayMin} min` : '—'}</Td>
                  <Td><Badge tone={i.st === 'Open' ? 'r' : 'g'}>{i.st}</Badge></Td>
                  {/* WMS trip exceptions are resolved in WMS; incidents logged here are resolved here */}
                  <Td>{i.st === 'Open' && i.dms && !readOnly && <Button small disabled={busy} onClick={() => go(() => transportApi.resolve(i.id), `${i.id} resolved`)}>Resolve</Button>}</Td>
                </tr>
              ))}
            </HT>
          ) : <Empty>No incidents</Empty>}
        </Card>
      </Grid>
      <Card title="Trips">
        <Sub>Location is interpolated between hubs from departure time and ETA until live GPS is connected.</Sub>
        {T.length ? (
          <HT cols={['Trip', 'Route', 'Departure (planned / actual)', 'Current location', 'ETA', 'Incidents', '']}>
            {T.map((t) => {
              const p = posOf(t, net.nodes)
              const n = openOf(t)
              return (
                <tr key={t.no}>
                  <Td className="font-mono">{t.no}<br /><small className="font-sans text-muted">{t.vehicle.no || '—'} · {t.driver || '—'}</small></Td>
                  <Td>{t.from.name} → {hubsOf(t)}</Td>
                  <Td>{fT(ms(t.etd))}<br /><small className={late(t) ? 'font-semibold text-accent' : 'text-muted'}>{t.dep ? `Left ${fT(ms(t.dep))}` : 'Not departed'}</small></Td>
                  <Td><small className="text-muted">{p.txt}</small>{t.st === 'Departed' && <div className="mt-1 h-1.5 overflow-hidden rounded bg-panel-2"><i className="block h-full bg-info" style={{ width: `${Math.round(p.p * 100)}%` }} /></div>}</Td>
                  <Td>{t.eta ? fT(ms(t.eta)) : '—'}</Td>
                  <Td>{n ? <Badge tone="r">{n} open</Badge> : '—'}</Td>
                  <Td>{!readOnly && <Button small onClick={() => { setErr(''); setDlg({ t, ty: types[0], dl: 30, note: '' }) }}>Log incident</Button>}</Td>
                </tr>
              )
            })}
          </HT>
        ) : <Empty>No trips on the road</Empty>}
      </Card>

      {dlg && (
        <Modal title={`Log incident on ${dlg.t.no}`} onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" disabled={busy} onClick={tiGo}>Log incident</Button></>}>
          <Frm>
            <Fld label="Type"><select className={inputCls} value={dlg.ty} onChange={(e) => setDlg({ ...dlg, ty: e.target.value })}>{types.map((x) => <option key={x}>{x}</option>)}</select></Fld>
            <Fld label="Expected delay (min)"><input type="number" min="0" className={inputCls} value={dlg.dl} onChange={(e) => setDlg({ ...dlg, dl: e.target.value })} /></Fld>
            <Fld label="Note"><input className={inputCls} value={dlg.note} placeholder="What happened and where" onChange={(e) => setDlg({ ...dlg, note: e.target.value })} /></Fld>
          </Frm>
          <MErr>{mErr}</MErr>
        </Modal>
      )}
    </>
  )
}

/* ---------- Line-haul operations ---------- */
export function LiveLineHaulOps() {
  const { d, err: e1, load: l1 } = useLive(transportApi.trips)
  const { d: p, err: e2, load: l2 } = useLive(transportApi.planData)
  const err = e1 || e2
  const load = useCallback(() => Promise.all([l1(), l2()]), [l1, l2])
  const title = 'Line-haul operations'
  const sub = 'Scheduled intercity transport between gateway hubs, by corridor, with departure times, vehicles and manifests.'
  if (!d || !p) return <Waiting title={title} sub={sub} err={err} load={load} />
  const T = d.trips.filter((t) => t.kind === 'Line-haul')
  const S = p.schedules.filter((s) => s.active)
  // the next active schedule on a corridor: same origin, one of its stops
  const schOf = (t) => S.filter((s) => (s.from?.code ? s.from.code === t.from.code : s.from?.name === t.from.name) && t.to.some((h) => h.id === s.hubId))
    .map((s) => ({ s, at: nextDep(s) })).filter((x) => x.at).sort((a, b) => a.at - b.at)[0]
  const dep = T.filter((t) => t.dep)
  const ot = dep.filter((t) => !late(t)).length
  const C = {}
  T.forEach((t) => (C[`${t.from.code || t.from.name}>${t.to.map((h) => h.id).join(',')}`] ??= []).push(t))
  return (
    <>
      <PageHead title={title} sub={sub} />
      <Kpis items={[
        { v: T.filter((t) => t.st === 'Planned').length, l: 'Loading' },
        { v: T.filter((t) => t.st === 'Departed').length, l: 'On the road' },
        { v: dep.length ? `${Math.round((ot / dep.length) * 100)}%` : '—', l: 'Departed on schedule' },
        { v: S.length, l: 'Active schedules', to: '/transport-management/transport-scheduling' },
      ]} />
      <Card title="Corridors">
        <HT cols={['Corridor', 'Distance#', 'Trips#', 'Next scheduled departure', 'Vehicles', 'Manifests#', 'Load']}>
          {Object.entries(C).map(([k, L]) => {
            const cap = L.reduce((s, t) => s + capOf(t), 0)
            const ld = L.reduce((s, t) => s + t.weightKg, 0)
            const km = L.find((t) => t.km)?.km
            const nx = schOf(L[0])
            return (
              <tr key={k}>
                <Td><b>{L[0].from.name} → {hubsOf(L[0])}</b></Td>
                <Td num>{km ? `${fmtN(km)} km` : '—'}</Td>
                <Td num>{L.length}</Td>
                <Td>{nx ? <>{fT(nx.at)}<br /><small>{nx.s.vehicleType}</small></> : <small>Ad hoc only</small>}</Td>
                <Td><small>{[...new Set(L.map((t) => t.vehicle.type).filter(Boolean))].join(', ')}</small></Td>
                <Td num>{L.reduce((s, t) => s + t.manifests.length, 0)}</Td>
                <Td className="min-w-[110px]"><UBar u={Math.round((ld / cap) * 100)} /><small>{fmtN(Math.round(ld))} of {fmtN(cap)} kg</small></Td>
              </tr>
            )
          })}
        </HT>
      </Card>
      <Card title="Line-haul trips">
        <HT cols={['Trip', 'Corridor', 'Departure (planned / actual)', 'ETA', 'Vehicle and driver', 'Manifests', 'Status']}>
          {T.map((t) => (
            <tr key={t.no} className={late(t) ? '[&>td]:bg-[#fde8ea]' : ''}>
              <Td className="font-mono">{t.no}<br /><small>{t.plan?.schedule || 'Ad hoc'}</small></Td>
              <Td>{t.from.name} → {hubsOf(t)}</Td>
              <Td>{fT(ms(t.etd))}<br /><small>{t.dep ? `Left ${fT(ms(t.dep))}` : 'Not departed'}</small></Td>
              <Td>{t.eta ? fT(ms(t.eta)) : '—'}</Td>
              <Td className="font-mono"><small>{t.vehicle.no || '—'}</small><br /><small>{t.vehicle.type || '—'} · {t.driver || '—'}</small></Td>
              <Td><small className="font-mono">{t.manifests.map((i) => <Fragment key={i}>{i}{' '}</Fragment>)}</small></Td>
              <Td>{t.st}</Td>
            </tr>
          ))}
        </HT>
      </Card>
    </>
  )
}

/* ---------- Middle-mile operations ---------- */
const TONE = { Met: 'g', 'On track': 'b', 'At risk': 'y', Missed: 'r' }
export function LiveMiddleMile() {
  const { d, err, load } = useLive(transportApi.trips)
  const title = 'Middle-mile operations'
  const sub = 'Inter-hub and hub-to-station transfers inside a city, with transfer capacity and the connection deadline for each delivery wave.'
  if (!d) return <Waiting title={title} sub={sub} err={err} load={load} />
  const T = d.trips.filter((t) => t.kind === 'Feeder')
  const lanes = {}
  T.forEach((t) => (lanes[`${t.from.code || t.from.name}>${t.to[0]?.id}`] ??= []).push(t))
  const now = Date.now()
  const sla = T.filter((t) => t.st !== 'Planned' || ms(t.etd) > now - 6 * H).sort((a, b) => ms(b.etd) - ms(a.etd)).slice(0, 25).map((t) => {
    const hrs = t.hrs || 1.5
    const cut = cutAfter(ms(t.etd) + hrs * H)
    const a = t.arr ? ms(t.arr) : t.eta ? ms(t.eta) : ms(t.etd) + hrs * H
    const st = t.arr ? (a <= cut ? 'Met' : 'Missed') : a > cut ? 'At risk' : 'On track'
    return { t, cut, a, st }
  })
  const act = T.filter((t) => t.st !== 'Arrived')
  const arrived = T.filter((t) => t.arr)
  const bagsOf = (t) => t.bags.filter((b) => !b.loose).length
  return (
    <>
      <PageHead title={title} sub={sub} />
      <Card title="Transfer capacity by lane">
        <Sub>Spare capacity on a lane can take waiting bags before another vehicle is booked.</Sub>
        <HT cols={['Lane', 'Transfers#', 'Capacity#', 'Loaded#', 'Utilisation', 'Bags waiting#']}>
          {Object.entries(lanes).map(([k, L]) => {
            const cap = L.reduce((a, t) => a + (t.vehicle.capKg || 1000), 0)
            const ld = L.reduce((a, t) => a + t.weightKg, 0)
            const t0 = L[0]
            const w = d.waiting.filter((x) => x.from === (t0.from.code || t0.from.name) && x.hubId === t0.to[0]?.id).reduce((a, x) => a + x.n, 0)
            return (
              <tr key={k}>
                <Td>{t0.from.name} → {t0.to[0]?.name || '—'}</Td><Td num>{L.length}</Td><Td num>{fmtN(cap)} kg</Td><Td num>{fmtN(Math.round(ld))} kg</Td>
                <Td className="min-w-[110px]"><UBar u={Math.round((ld / cap) * 100)} /></Td>
                <Td num className={w ? '' : 'text-muted'}>{w}</Td>
              </tr>
            )
          })}
        </HT>
      </Card>
      <Card title="Connection SLA">
        <Sub>Bags must reach the station at least an hour before the next delivery wave cut-off (09:30, 14:30, 19:00) to make that wave.</Sub>
        {sla.length ? (
          <HT cols={['Transfer', 'To', 'Departure', 'Arrival or ETA', 'Must arrive by', 'Status']}>
            {sla.map((x) => (
              <tr key={x.t.no}>
                <Td className="font-mono">{x.t.no}</Td><Td>{hubsOf(x.t)}</Td><Td>{x.t.dep ? fT(ms(x.t.dep)) : `Planned ${fT(ms(x.t.etd))}`}</Td>
                <Td>{fT(x.a)}</Td><Td>{fT(x.cut)}</Td><Td><Badge tone={TONE[x.st]}>{x.st}</Badge></Td>
              </tr>
            ))}
          </HT>
        ) : <Empty>No transfers</Empty>}
      </Card>
      <Kpis items={[
        { v: act.length, l: 'Active transfers' },
        { v: T.filter((t) => t.st === 'Arrived').length, l: 'Completed' },
        { v: arrived.length ? `${Math.round((arrived.filter((t) => t.eta && ms(t.arr) <= ms(t.eta) + 9e5).length / Math.max(1, arrived.length)) * 100)}%` : '—', l: 'On time' },
        { v: inr(T.reduce((a, t) => a + costOf(t), 0)), l: 'Cost' },
      ]} />
      <Card title="Transfers">
        <HT cols={['Trip', 'From', 'To', 'Vehicle', 'Bags#', 'Load', 'Status']}>
          {T.map((t) => (
            <tr key={t.no}>
              <Td className="font-mono">{t.no}</Td><Td>{t.from.name}</Td><Td>{hubsOf(t)}</Td><Td>{t.vehicle.no || '—'} · {t.vehicle.type || '—'}</Td><Td num>{bagsOf(t)}</Td>
              <Td className="min-w-[110px]"><UBar u={Math.round((t.weightKg / capOf(t)) * 100)} /></Td>
              <Td>{t.st}{t.st === 'Departed' && t.eta ? ` · ETA ${fT(ms(t.eta)).split(', ')[1]}` : ''}</Td>
            </tr>
          ))}
        </HT>
      </Card>
    </>
  )
}

/* ---------- First-mile operations ---------- */
const todayIdx = () => (new Date().getDay() + 6) % 7 // Monday = 0, as the schedules
const isToday = (s) => s && new Date(s).toDateString() === new Date().toDateString()
export function LiveFirstMile() {
  const { d, err, load } = useLive(transportApi.firstMile)
  const title = 'First-mile operations'
  const sub = 'Merchant pickups to stations and vendor collections into fulfilment centres.'
  if (!d) return <Waiting title={title} sub={sub} err={err} load={load} />
  const all = d.pickups
  const P = all.filter((p) => ['Requested', 'Assigned', 'Picked'].includes(p.st))
  const g = {}
  P.forEach((p) => (g[`${p.mer}|${p.hub?.id}`] ??= []).push(p))
  const wd = todayIdx()
  const sch = d.schedules.filter((x) => x.on && x.days[wd])
  // the schedule board is today’s pickups only (pickup dates are IST days)
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  const PT = P.filter((p) => p.date === today)
  const W = [...new Set(PT.map((p) => p.win).filter(Boolean))].sort().map((w) => [w, PT.filter((p) => p.win === w)])
  const fcIn = (city) => d.fcs.find((f) => f.city && city && f.city.toLowerCase() === city.toLowerCase())
  const VC = d.vendor
  return (
    <>
      <PageHead title={title} sub={sub} />
      <Card title="Pickup schedule today">
        <Sub>{plural(sch.length, 'recurring schedule')} run today. <Link className={lk} to="/pickup-management/scheduled-pickups">Scheduled pickups</Link></Sub>
        {W.length ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-2">
            {W.map(([w, L]) => (
              <div key={w} className="grid gap-0.5 rounded-[10px] border border-line px-2.5 py-2">
                <b>{w}</b>
                <small className="text-muted">{plural(L.length, 'pickup')} · {L.reduce((a, p) => a + p.pk, 0)} packages</small>
                <small className="text-muted">{L.filter((p) => p.st === 'Picked').length} done, {L.filter((p) => p.st === 'Assigned').length} on the way, {L.filter((p) => p.st === 'Requested').length} unassigned</small>
              </div>
            ))}
          </div>
        ) : <Empty>No pickups today</Empty>}
      </Card>
      <Card title="Collection points and origin hub">
        <Sub>Parcels collected at each point go to the city’s fulfilment centre, which is the origin hub for the rest of the journey.</Sub>
        <HT cols={['Collection point', 'Station', 'Windows', 'Packages#', 'Crew', 'Origin hub']}>
          {Object.entries(g).map(([k, L]) => {
            const h = L[0].hub || { name: '—', city: '' }
            const fc = fcIn(h.city)
            return (
              <tr key={k}>
                <Td><b>{L[0].mer}</b><br /><small>{L[0].addr}</small></Td>
                <Td>{h.name}</Td>
                <Td><small>{[...new Set(L.map((p) => p.win).filter(Boolean))].join(', ')}</small></Td>
                <Td num>{L.reduce((a, p) => a + p.pk, 0)}</Td>
                <Td><small>{[...new Set(L.map((p) => p.r?.name).filter(Boolean))].join(', ') || '—'}</small></Td>
                <Td>{fc ? fc.name : h.name}<br /><small>{h.city}</small></Td>
              </tr>
            )
          })}
        </HT>
      </Card>
      <Kpis items={[
        { v: all.filter((p) => p.st === 'Requested').length, l: 'Pickups to assign' },
        { v: all.filter((p) => p.st === 'Assigned').length, l: 'Pickups on the way' },
        { v: all.filter((p) => p.st === 'Picked' && isToday(p.pickedAt)).length, l: 'Picked today', tone: 'g' },
        { v: VC.filter((v) => v.st !== 'Received at FC').length, l: 'Vendor collections open' },
      ]} />
      <Card title="Merchant pickups">
        <Sub><Link className={lk} to="/pickup-management/pickup-requests">Assign and close pickups in Pickup Management</Link></Sub>
        <HT cols={['Request', 'Merchant', 'Station', 'Slot', 'Parcels#', 'Status']}>
          {all.map((p) => <tr key={p.id}><Td className="font-mono">{p.id}</Td><Td>{p.mer}</Td><Td>{p.hub?.name || '—'}</Td><Td>{p.win || '—'}</Td><Td num>{p.pk}</Td><Td>{p.st}</Td></tr>)}
        </HT>
      </Card>
      <Card title="Vendor collections">
        <Sub>Inbound stock from suppliers. Receipt at the FC posts a GRN to WMS.</Sub>
        <HT cols={['Ref', 'Vendor', 'PO', 'To FC', 'Slot', 'Load', 'Status', '']}>
          {VC.map((v) => (
            <tr key={v.id}>
              <Td className="font-mono">{v.id}</Td><Td>{v.v || '—'}</Td><Td className="font-mono">{v.po || '—'}</Td><Td>{v.fc.name}</Td><Td>{/T\d/.test(v.slot) ? fD(ms(v.slot)) : v.slot || '—'}</Td>
              <Td>{[`${v.pk} cartons`, `${fmtN(v.wt)} kg`, v.veh].filter(Boolean).join(' · ')}</Td>
              <Td><Badge tone={v.st === 'Received at FC' ? 'g' : 'y'}>{v.st}</Badge></Td>
              <Td />
            </tr>
          ))}
        </HT>
      </Card>
    </>
  )
}

/* ---------- Last-mile operations ---------- */
export function LiveLastMileOps() {
  const { d, err, load } = useLive(transportApi.lastMile)
  const title = 'Last-mile operations'
  const sub = 'Doorstep deliveries from each station: runs out, drops, first-attempt success.'
  if (!d) return <Waiting title={title} sub={sub} err={err} load={load} />
  const open = d.sheets.filter((x) => x.st === 'Open')
  const sum = (k) => d.stations.reduce((a, s) => a + s[k], 0)
  const mx = RULE.maxDrops
  return (
    <>
      <PageHead title={title} sub={sub} />
      <Kpis items={[
        { v: open.length, l: 'Runs out' },
        { v: sum('ofd'), l: 'Out for delivery' },
        { v: sum('today'), l: 'Delivered today' },
        { v: sum('ndr'), l: 'Undelivered', tone: 'r' },
      ]} />
      <Card title="By station">
        <HT cols={['Station', 'Runs#', 'Out#', 'Delivered#', 'First attempt', 'Drops per run#']}>
          {d.stations.map((s) => (
            <tr key={s.hub.id}>
              <Td>{s.hub.name}{s.hub.city ? `, ${s.hub.city}` : ''}</Td><Td num>{s.runs}</Td><Td num>{s.ofd}</Td><Td num>{s.delivered}</Td>
              <Td>{s.delivered ? `${Math.round((s.firstTry / s.delivered) * 100)}%` : '—'}</Td><Td num>{s.dropsPerRun ?? '—'}</Td>
            </tr>
          ))}
        </HT>
      </Card>
      <Card title="Open runs">
        <HT cols={['Run sheet', 'Rider', 'Station', 'Drops#', 'Done#']}>
          {open.map((x) => <tr key={x.id}><Td className="font-mono">{x.id}</Td><Td>{x.rider}</Td><Td>{x.hub.name}</Td><Td num>{x.drops}</Td><Td num>{x.delivered}</Td></tr>)}
        </HT>
      </Card>
      <Card title="Delivery batches, routes and crew workload">
        <Sub>Workload is stops against the {mx}-drop daily limit. Route distance is the planned stop order.</Sub>
        {open.length ? (
          <HT cols={['Batch', 'Crew', 'Stops#', 'Done#', 'Route#', 'Workload', '']}>
            {open.map((x) => (
              <tr key={x.id}>
                <Td className="font-mono">{x.id}<br /><small className="font-sans text-muted">{x.hub.name}</small></Td>
                <Td>{x.rider}<br /><small className="text-muted">{x.vehicle}</small></Td>
                <Td num>{x.drops}</Td>
                <Td num>{x.done}</Td>
                <Td num>—</Td>
                <Td className="min-w-[110px]"><UBar u={Math.round((x.drops / mx) * 100)} /></Td>
                <Td />
              </tr>
            ))}
          </HT>
        ) : <Empty>No delivery batches out</Empty>}
      </Card>
    </>
  )
}

/* ---------- Transport documentation ---------- */
export function LiveTransportDocs({ readOnly }) {
  const { d, err, load } = useLive(transportApi.trips)
  const [lr, setLr] = useState(null)
  const { busy, go } = useStep(load)
  const title = 'Transport documentation'
  const sub = 'Lorry receipt, manifests, cargo documents and handover records for every trip.'
  if (!d) return <Waiting title={title} sub={sub} err={err} load={load} />
  const T = d.trips.slice().sort((a, b) => ms(b.etd) - ms(a.etd)).slice(0, 30)
  const bagN = (t) => t.bags.filter((b) => !b.loose).length
  return (
    <>
      <PageHead title={title} sub={sub} />
      <Card title="Trips">
        <Sub>Part-B of each e-way bill must carry the vehicle number before the truck moves. Handover records come from warehouse handover, arrival scans and trip closure.</Sub>
        <HT cols={['Trip', 'LR', 'Manifests', 'Cargo documents', 'Handover records', '']}>
          {T.map((t) => {
            const ho = t.handover.released || t.handover.custody
            return (
              <tr key={t.no}>
                <Td className="font-mono">{t.no}<br /><small className="font-sans text-muted">{t.vehicle.no || '—'}</small></Td>
                <Td>{t.docs.lr ? <LinkBtn className="font-mono" onClick={() => setLr(t)}>{t.docs.lr}</LinkBtn> : !readOnly && t.st === 'Planned' ? <Button small disabled={busy} onClick={() => go(() => transportApi.lr(t.no), (x) => `${x.lr} generated`)}>Generate LR</Button> : '—'}</Td>
                <Td><small className="flex flex-wrap gap-x-1.5 font-mono">{t.manifests.map((i) => <span key={i}>{i}</span>)}</small></Td>
                <Td>
                  <small>
                    {plural(t.docs.invoices, 'invoice')} · {t.shipments} AWBs<br />
                    {t.docs.ewb ? <>{plural(1, 'e-way bill')} · {t.docs.partB ? <span className="text-ok">Part-B updated</span> : !readOnly && t.vehicle.no ? <Button small disabled={busy} onClick={() => go(() => transportApi.partB(t.no), `Part-B updated with ${t.vehicle.no}`)}>Update Part-B</Button> : <span className="font-semibold text-[#b06000]">pending</span>}</>
                      : t.docs.ewbNeeded ? <>{plural(0, 'e-way bill')} · <span className="font-semibold text-[#b06000]">pending</span></> : 'E-way bill not needed'}
                  </small>
                </Td>
                <Td>
                  <small>
                    Origin: {ho ? <span className="text-ok">signed {fT(ms(ho))}</span> : t.dep ? `departed ${fT(ms(t.dep))}` : <span className="font-semibold text-[#b06000]">pending</span>}<br />
                    Destination: {t.arr ? <>received {fT(ms(t.arr))}{t.receipt ? <> · seal <span className={t.receipt.sealOk === false ? 'text-accent' : 'text-ok'}>{t.receipt.sealOk === false ? 'exception' : 'intact'}</span></> : ''}</> : '—'}<br />
                    Unloading: {t.receipt?.closed ? <span className="text-ok">proof filed</span> : t.arr ? <Link to="/hub-operations/inbound-receiving" className={lk}>to close</Link> : '—'}
                  </small>
                </Td>
                <Td />
              </tr>
            )
          })}
        </HT>
      </Card>
      {lr && (
        <Modal side title="Lorry receipt" onClose={() => setLr(null)}>
          <small className="mb-3 block font-mono text-muted">{lr.docs.lr} · {fD(ms(lr.etd))}</small>
          <KV rows={[
            ['Carrier', CFG.company],
            ['Consignor', lr.from.name],
            ['Consignee', hubsOf(lr)],
            ['Vehicle', `${lr.vehicle.no || '—'} · ${lr.vehicle.type || '—'}`],
            ['Driver', lr.driver || '—'],
            ['Packages', `${plural(bagN(lr), 'bag')} · ${lr.pieces} pieces · ${lr.weightKg} kg`],
            ['Declared value', inr(lr.docs.value)],
            ['Seal', <span key="s" className="font-mono">{lr.seal || '—'}</span>],
            ['E-way bills', <span key="e" className="font-mono">{lr.docs.ewb || 'Not required'}</span>],
            ['Freight', costOf(lr) ? `${inr(costOf(lr))} · to be billed` : '—'],
          ]} />
          <p className="mt-2 text-[13.5px] text-muted">Goods carried at owner&apos;s risk unless insured. Subject to Bengaluru jurisdiction.</p>
        </Modal>
      )}
    </>
  )
}

/* ---------- Load planning ---------- */
export const FEEDER_VT = ['3 Wheeler', 'Tata Ace', 'Pickup', '14 FT', '17 FT', '19 FT', '20 FT']
export const LH_VT = ['14 FT', '17 FT', '19 FT', '20 FT', '22 FT', '24 FT', '32 FT SXL', '32 FT MXL', 'Container', 'Trailer']
// loading order: the last stop's bags go in first (cab end), heavier first (artifact loadSeq)
const liveSeq = (t) => {
  const stops = t.to.map((h) => h.id)
  const name = new Map(t.to.map((h) => [h.id, h.name]))
  return t.bags
    .slice()
    .sort((a, b) => stops.indexOf(b.hubId) - stops.indexOf(a.hubId) || b.kg - a.kg)
    .map((m, i, A) => [{ ...m, dest: name.get(m.hubId) || '—' }, i < A.length / 3 ? 'Front (loaded first)' : i < (2 * A.length) / 3 ? 'Middle' : 'Rear (door)'])
}
export function LiveLoadPlanning({ readOnly }) {
  const { d, err, load } = useLive(transportApi.trips)
  const { busy, go } = useStep(load)
  const title = 'Load planning'
  const sub = 'Weight and volume against each vehicle, chargeable weight, loading order, and a smaller vehicle when the load allows.'
  if (!d) return <Waiting title={title} sub={sub} err={err} load={load} />
  const P = d.trips.filter((t) => t.st === 'Planned')
  return (
    <>
      <PageHead title={title} sub={sub} />
      {P.length ? P.map((t) => {
        const w = t.weightKg
        const cw = capOf(t)
        const v = t.m3
        const cv = t.vehicle.m3 || 20
        const vw = (v * 1e6) / 5000
        const ch = Math.max(w, vw)
        const fit = d.vehicles.filter((x) => (t.kind === 'Feeder' ? FEEDER_VT : LH_VT).includes(x.type) && x.capKg >= w * 1.1 && (x.m3 || 0) >= v * 1.1).sort((a, b) => a.capKg - b.capKg)[0]
        const save = fit && t.km && t.vehicle.ratePerKm && fit.ratePerKm ? (t.vehicle.ratePerKm - fit.ratePerKm) * t.km : 0
        return (
          <Card key={t.no} title={`${t.no} · ${t.vehicle.type || '—'} · ${tType(t)}`}>
            <Grid>
              <div><p className="mb-1">Weight</p><UBar u={Math.round((w / cw) * 100)} /><small className="text-muted">{w} of {fmtN(cw)} kg</small></div>
              <div><p className="mb-1">Volume</p><UBar u={Math.round((v / cv) * 100)} /><small className="text-muted">{v.toFixed(2)} of {cv} m³ · volumetric {fmtN(Math.round(vw))} kg · chargeable {fmtN(Math.round(ch))} kg</small></div>
            </Grid>
            {fit && fit.type !== t.vehicle.type && fit.capKg < cw && (
              <p className="my-2.5 font-semibold text-ok">Fits a {fit.type}{save > 0 ? ` · saves ${inr(save)}` : ''} {!readOnly && <Button small disabled={busy} onClick={() => go(() => transportApi.vehicleType(t.no, fit.type), (r) => (r?.changed?.length ? `${t.no} now on a ${fit.type}` : 'No changes'))}>Switch to {fit.type}</Button>}</p>
            )}
            <HT cols={['Load order#', 'Bag', 'Destination', 'Weight#', 'Volume#', 'Position']}>
              {liveSeq(t).map(([m, pos], i) => (
                <tr key={`${m.bagNo}-${i}`}><Td num>{i + 1}</Td><Td className="font-mono">{m.bagNo || '—'}</Td><Td>{m.dest}</Td><Td num>{m.kg} kg</Td><Td num>{m.m3.toFixed(2)} m³</Td><Td>{pos}</Td></tr>
              ))}
            </HT>
          </Card>
        )
      }) : <Empty>No trips waiting to load</Empty>}
    </>
  )
}

/* ---------- Vehicle load simulator ---------- */
const seqRow = (m, i) => ({ key: `${m.bagNo}-${m.kg}-${m.m3}-${i}`, bag: m.bagNo || '—', dest: m.dest, wt: m.kg })
export function LiveLoadSimulator() {
  const { d, err, load } = useLive(transportApi.trips)
  if (!d) return <Waiting title="Vehicle load simulator" sub="Try a load against a vehicle before planning a trip, or check a planned trip. Capacities here are illustrative; live limits come from the vehicle master." err={err} load={load} />
  const planned = d.trips.filter((t) => t.st === 'Planned')
  const P = planned.map((t) => ({ id: t.no, label: `${t.no} · ${t.vehicle.type || '—'} · ${hubsOf(t)}` }))
  const calc = (s) => {
    const t = s.src === 'trip' ? planned.find((x) => x.no === s.trip) : null
    if (!t) return lsimCheck(s, { v: VLS[s.vt], t: null, wt: s.wt, vol: s.vol, len: s.len, ht: s.ht, ck: s.ck, seq: null })
    const cap = capOf(t)
    const vol = t.vehicle.m3 || 30
    const v = [t.vehicle.type, t.vehicle.type, cap, vol, Math.round(Math.cbrt(vol) * 160)]
    return lsimCheck(s, { v, t, wt: t.weightKg, vol: t.m3, len: t.maxLenCm, ht: t.maxHtCm, ck: t.cargo, seq: liveSeq(t) })
  }
  return <LoadSimView P={P} calc={calc} row={seqRow} />
}
