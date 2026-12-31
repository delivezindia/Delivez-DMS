// Planning on live data (api mode): the eight screens with the reference's layout and wording. Shipments, pools,
// routes and the optimiser come from the DMS backend (Backend src/dms/services/planning.js, decided 31 Dec 2026):
// plans are dms_plan_day, pools dms_plan_pool, routes dms_plan_route; publishing a route opens a last-mile run sheet
// through Manual dispatch's own checks; the Shipment builder books an OMS order (Create delivery's rules).
import { useEffect, useReducer, useRef, useState } from 'react'
import { onUserReset } from '@/services/userReset.js'
import { Link, useNavigate } from 'react-router-dom'
import { deliveryApi, planningApi } from '@/services/dmsApi.js'
import { Badge, Button, Card, Empty, Field, Grid, Kpis, LinkBtn, Meter, Modal, PageHead, StatusBadge, Table, Td, inputCls, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { fD, fT, inr, plural } from '@/utils/format.js'
import { once } from '@/pages/OrderToDelivery/LastMileDispatch/components/LiveLastMile.jsx'
import { CLASS_LABEL, CargoBadge, Head, NumIn, Sub } from './parts.jsx'

const PLCG = ['General', 'Fragile', 'High value', 'Cold chain', 'Pharma', 'Dangerous goods']
const selCls = 'min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] disabled:opacity-60'

/* ── shared state: the board (one load for every screen) and the selection (station, date, route, result) ── */

let CACHE = null
const UI0 = { stn: null, date: '', route: '', result: null, obj: 'distance', excluded: null }
const UI = { ...UI0 }
// the next person on this tab never sees the last one's board or picks
onUserReset(() => { CACHE = null; Object.assign(UI, UI0) })
const subs = new Set()
const bumpUI = () => subs.forEach((f) => f())
function useUI() {
  const [, force] = useReducer((x) => x + 1, 0)
  useEffect(() => {
    subs.add(force)
    return () => subs.delete(force)
  }, [])
  return UI
}

function usePlanBoard() {
  const [b, setB] = useState(CACHE)
  const [err, setErr] = useState('')
  const live = useRef(true)
  const reload = () =>
    planningApi.board().then(
      (x) => {
        CACHE = x
        if (live.current) { setB(x); setErr('') }
        return x
      },
      (e) => live.current && setErr(e.message || 'Could not load'),
    )
  useEffect(() => {
    live.current = true
    reload()
    return () => { live.current = false }
  }, [])
  useUI()
  if (b) {
    const ids = b.stations.map((x) => x.id)
    if (!ids.includes(UI.stn)) {
      UI.stn = ids.find((k) => b.shipments.some((o) => o.stn === k && o.st === 'DS')) ?? ids[0] ?? null
      UI.route = ''
      UI.result = null
    }
    if (!b.days.includes(UI.date)) UI.date = b.today
  }
  return { b, err, reload }
}

/* dates are India days 'YYYY-MM-DD' */
const dt = (d) => new Date(`${d}T00:00:00`)
const ymdL = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
const i2dOf = (b) => (d) => (d === b.today ? 'Today' : d === b.days[1] ? 'Tomorrow' : dt(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }))
const istDay = (iso) => (iso ? new Date(Date.parse(iso) + 5.5 * 3600e3).toISOString().slice(0, 10) : '')
const plSlot = (o) => o.plan?.slot || o.slot || 'Any time'
const nameOf = (b, k) => b.stations.find((x) => x.id === k)?.name ?? `Hub ${k}`
// a station's capacity on a day: riders with Network planning's relievers and shifts, less reservations
const capOn = (st, d) => st?.capDays?.[d] ?? st?.cap ?? 0
const holidayAt = (b, k, d) => b.holidays.find((h) => h.day === d && (k == null || h.hubId === k))?.name
const poolOf = (b, o) => b.pools.find((p) => p.ids.includes(o.pk) && p.st !== 'Rejected')

const NoStations = () => <Empty>No delivery station in this scope. Pick a city or a delivery station in the header; fulfilment centres do not run last-mile planning.</Empty>
const Loading = ({ head, err, reload }) => <>{head}<Card><p className="text-[14.5px] text-muted">{err ? <>{err} <LinkBtn onClick={reload}>Try again</LinkBtn></> : 'Loading…'}</p></Card></>

function StationSelect({ b, value, onChange, all }) {
  const st = b.stations
  return (
    <label className="flex flex-col gap-1 text-[13.5px] text-muted">
      <select aria-label="Station" className={selCls} value={value ?? ''} disabled={!st.length} onChange={(e) => (onChange ? onChange(e.target.value ? Number(e.target.value) : '') : ((UI.stn = Number(e.target.value)), (UI.result = null), (UI.route = ''), bumpUI()))}>
        {(all || !st.length) && <option value="">{st.length ? 'All stations' : 'No station in scope'}</option>}
        {st.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
      </select>
    </label>
  )
}
function DateSelect({ b, value }) {
  const i2d = i2dOf(b)
  return (
    <label className="flex min-w-[150px] flex-col gap-1 text-[13.5px] text-muted">
      Date
      <select className={selCls} value={value} onChange={(e) => { UI.date = e.target.value; UI.result = null; bumpUI() }}>
        {b.days.map((d) => <option key={d} value={d}>{i2d(d)}</option>)}
      </select>
    </label>
  )
}

// stops around the station (DS at centre), from their positions; `ghost` draws a previous order dashed
function RouteMap({ orders, late = [], ghost }) {
  const S = 300
  const c = S / 2
  const max = Math.max(1, ...orders.concat(ghost || []).map((o) => Math.hypot(o.pos[0], o.pos[1])))
  const xy = (p) => [c + (p[0] / max) * 130, c + (p[1] / max) * 130]
  const line = (os) => [[c, c], ...os.map((o) => xy(o.pos)), [c, c]].map((p) => p.join(',')).join(' ')
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="mx-auto block h-auto w-full max-w-[360px]" role="img" aria-label="Route map">
      <circle cx={c} cy={c} r="140" fill="none" stroke="#e2e1d9" strokeDasharray="4 4" />
      {ghost && <polyline points={line(ghost)} fill="none" stroke="#9a9a93" strokeWidth="1.5" strokeDasharray="5 4" />}
      <polyline points={line(orders)} fill="none" stroke="#D40511" strokeWidth="2" />
      {orders.map((o, i) => {
        const [x, y] = xy(o.pos)
        const bad = late.includes(o.pk)
        return (
          <g key={o.pk}>
            <circle cx={x} cy={y} r="9" fill={bad ? '#D40511' : '#FFCC00'} stroke="#111" strokeWidth="1.5" />
            <text x={x} y={y + 3.5} textAnchor="middle" className={`text-[10px] font-bold ${bad ? 'fill-white' : 'fill-ink'}`}>{i + 1}</text>
          </g>
        )
      })}
      <rect x={c - 11} y={c - 11} width="22" height="22" fill="#111" />
      <text x={c} y={c + 4} textAnchor="middle" className="fill-brand text-[10px] font-bold">DS</text>
    </svg>
  )
}

/* an action: runs once at a time, reloads the board, toasts the result or the server's reason */
function useAct(reload) {
  const toast = useToast()
  const run = useRef(once()).current
  return (fn, msg) => run(async () => {
    try {
      const r = await fn()
      await reload()
      const m = typeof msg === 'function' ? msg(r) : msg
      if (m) toast(...(Array.isArray(m) ? m : [m]))
      return r
    } catch (e) {
      toast(e.message || 'Could not save', true)
    }
  })
}

/* ── Planning home ─────────────────────────────────────────────────────────────── */

export function LivePlanningHome() {
  const { b, err, reload } = usePlanBoard()
  const head = (
    <PageHead
      title="Planning"
      sub="Plan shipments onto days and slots, pool them into efficient loads, then build and optimise routes before they reach dispatch."
      actions={<Link to="/planning/shipment-builder" className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-brand px-3.5 font-semibold">Build a shipment</Link>}
    />
  )
  if (!b) return <Loading head={head} err={err} reload={reload} />
  const L = b.shipments
  const ids = b.stations.map((x) => x.id)
  const i2d = i2dOf(b)
  const sp = b.pools
  const built = L.filter((o) => o.src === 'Shipment builder').length
  const saved = Math.round(sp.filter((p) => p.st !== 'Rejected').reduce((a, p) => a + p.solo - p.km, 0))
  const optSaved = b.routes.reduce((a, r) => a + r.saved, 0)
  const cap = b.stations.reduce((a, k) => a + k.cap, 0)
  const steps = [
    ['1', 'Shipment builder', plural(built, 'built shipment'), 'shipment-builder'],
    ['2', 'Shipment pool', plural(L.length, 'shipment'), 'shipment-pool'],
    ['3', 'Pooling engine', `${sp.filter((p) => p.st === 'Proposed').length} proposed · ${sp.filter((p) => p.st === 'Approved').length} approved`, 'pooling-engine'],
    ['4', 'Route builder', plural(b.routes.filter((r) => ['Draft', 'Optimised'].includes(r.st)).length, 'open route'), 'route-builder'],
    ['5', 'Optimization engine', `${Math.round(optSaved)} km saved`, 'optimization-engine'],
  ]
  return (
    <>
      {head}
      {!ids.length && <Card><NoStations /></Card>}
      <Card title="Planning pipeline">
        <div className="flex flex-wrap items-stretch gap-2">
          {steps.map(([n, l, v, to], i) => (
            <div key={n} className="contents">
              {i > 0 && <i className="self-center text-xl not-italic text-muted">→</i>}
              <Link to={`/planning/${to}`} className={`flex min-w-[140px] flex-1 flex-col gap-0.5 rounded-lg border p-3 hover:border-ink ${i === 4 ? 'border-brand bg-brand/10' : 'border-line bg-panel-2'}`}>
                <small className="text-muted">{n}</small>
                <b className="text-[15px]">{l}</b>
                <span className="text-[13px]">{v}</span>
              </Link>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[13.5px] text-muted">Planner and calendar decide when; pooling decides what travels together; routing decides the order.</p>
      </Card>
      <Kpis
        items={[
          { v: L.filter((o) => !o.plan && o.st !== 'DS').length, l: 'Unplanned shipments', to: '/planning/shipment-planner' },
          { v: L.filter((o) => o.st === 'DS').length, l: 'At station, ready to route', to: '/planning/shipment-pool' },
          { v: `${saved} km`, l: 'Saved by pooling' },
          { v: b.routes.filter((r) => r.st === 'Published').length, l: 'Routes sent to dispatch', to: '/planning/route-builder' },
        ]}
      />
      <Card title="Next 7 days: planned shipments against crew capacity">
        <Sub>Capacity is riders × maximum drops per run. Open the calendar for detail.</Sub>
        {b.days.map((d) => {
          const n = L.filter((o) => o.day === d).length
          const pct = Math.round((n / Math.max(1, cap)) * 100)
          const hol = holidayAt(b, null, d)
          return (
            <div key={d} className="my-1.5 grid grid-cols-[minmax(120px,190px)_minmax(0,1fr)_80px] items-center gap-2 text-sm">
              <span className="flex flex-wrap items-center gap-1">{i2d(d)} {hol && <Badge tone="y">{hol}</Badge>}</span>
              <div className="h-4 overflow-hidden rounded-[5px] bg-panel-2">
                <i className="block h-full" style={{ width: `${Math.min(100, pct)}%`, background: pct > 100 ? '#D40511' : pct > 85 ? '#e0a800' : '#FFCC00' }} />
              </div>
              <b className="text-right">{n} / {cap}</b>
            </div>
          )
        })}
      </Card>
    </>
  )
}

/* ── Shipment pool ─────────────────────────────────────────────────────────────── */

export function LiveShipmentPool() {
  const { b, err, reload } = usePlanBoard()
  const [tab, setTab] = useState('all')
  const ready = Boolean(b)
  const stations = b?.stations || []
  const head = (
    <PageHead
      title="Shipment pool"
      sub="Every shipment due out of a station on a day, with what the pooling engine needs: readiness, slot, weight and cargo type."
      actions={ready && (
        <Head>
          <StationSelect b={b} value={UI.stn} />
          <DateSelect b={b} value={UI.date} />
          {stations.length > 0 && <Link to="/planning/pooling-engine" className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-brand px-3.5 font-semibold">Run pooling engine</Link>}
        </Head>
      )}
    />
  )
  if (!b) return <Loading head={head} err={err} reload={reload} />
  const L = b.shipments.filter((o) => o.stn === UI.stn && o.day === UI.date)
  const pooled = (o) => ['Proposed', 'Approved', 'Routed'].includes(poolOf(b, o)?.st)
  const TABS = [['all', 'All', () => true], ['ds', 'At station', (o) => o.st === 'DS'], ['np', 'Not pooled', (o) => !pooled(o)], ['p', 'Pooled', pooled], ...PLCG.map((c) => [c, c, (o) => o.cg === c])]
  const fn = (TABS.find((t) => t[0] === tab) ?? TABS[0])[2]
  const rows = L.filter(fn)
  return (
    <>
      {head}
      {!stations.length ? <Card><NoStations /></Card> : <>
      <Kpis
        items={[
          { v: L.length, l: 'In the pool' },
          { v: L.filter((o) => o.st === 'DS').length, l: 'At station now' },
          { v: L.filter((o) => o.st !== 'DS').length, l: 'Still on the way' },
          { v: L.filter(pooled).length, l: 'Already pooled' },
          { v: `${L.reduce((a, o) => a + o.wt, 0).toFixed(0)} kg`, l: 'Total weight' },
        ]}
      />
      <div className="mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b-[1.5px] border-line">
        {TABS.map(([k, l, f]) => (
          <button key={k} onClick={() => setTab(k)} className={`-mb-[1.5px] shrink-0 border-b-[3px] px-3 py-2 font-semibold ${tab === k ? 'border-brand' : 'border-transparent text-muted'}`}>
            {l} <small className="text-muted">{L.filter(f).length}</small>
          </button>
        ))}
      </div>
      <Card title={`${rows.length} shipments`}>
        {rows.length ? (
          <Table cols={['Shipment', 'Stage', 'Slot', 'Weight#', 'Cargo', 'Payment', 'Promised by', 'Pool']}>
            {rows.map((o) => {
              const p = poolOf(b, o)
              return (
                <tr key={o.pk}>
                  <Td><ShipLink o={o} sub={o.cust} /></Td>
                  <Td><StatusBadge st={o.st} />{o.est && <><br /><small className="text-muted">estimated</small></>}</Td>
                  <Td>{plSlot(o)}</Td>
                  <Td num>{o.wt} kg</Td>
                  <Td><CargoBadge cg={o.cg} /></Td>
                  <Td>{o.pay === 'COD' ? `COD ${inr(o.cod)}` : o.pay}</Td>
                  <Td>{o.sla ? fT(o.sla) : '—'}</Td>
                  <Td>{p ? <><span className="font-mono">{p.id}</span> <small className="text-muted">{p.st}</small></> : '—'}</Td>
                </tr>
              )
            })}
          </Table>
        ) : (
          <Empty>No shipments for this station and day</Empty>
        )}
      </Card>
      </>}
    </>
  )
}

/* ── Shipment planner ──────────────────────────────────────────────────────────── */

const cellTone = (n, cap) => (n > cap ? 'bg-[#fde8ea]' : n > cap * 0.85 ? 'bg-brand-soft' : '')
const selSm = 'min-h-9 rounded-md border border-line bg-white px-1.5 text-sm'

export function LiveShipmentPlanner({ readOnly }) {
  const { b, err, reload } = usePlanBoard()
  const act = useAct(reload)
  const [k, setK] = useState('')
  const [pick, setPick] = useState({})
  const head = (actions) => (
    <PageHead title="Shipment planner" sub="Give each shipment a delivery day and slot. Suggestions respect the promised date, station capacity and holidays." actions={actions} />
  )
  if (!b) return <Loading head={head(null)} err={err} reload={reload} />
  const L = b.shipments
  const i2d = i2dOf(b)
  const capOf = (s, d) => capOn(b.stations.find((x) => x.id === s), d)
  const dayCount = (s, d) => L.filter((x) => x.stn === s && x.day === d).length
  const suggestDay = (o) => {
    const start = o.day > b.today ? o.day : b.today
    const from = b.days.indexOf(start)
    for (const d of b.days.slice(Math.max(0, from))) if (dayCount(o.stn, d) < capOf(o.stn, d) && !holidayAt(b, o.stn, d)) return d
    return start
  }
  const promised = (o) => istDay(o.sla) || o.day
  const rows = L.filter((o) => (k ? o.stn === k : true))
  // a plan on a day already gone counts as unplanned (auto-plan plans it again, as the server does)
  const live = (o) => o.plan && o.plan.d >= b.today
  const unplanned = rows.filter((o) => !live(o) && o.st !== 'DS').sort((a, c) => String(a.sla || '~').localeCompare(String(c.sla || '~')))
  const planned = rows.filter(live).sort((a, c) => a.plan.d.localeCompare(c.plan.d))
  const auto = () => act(() => planningApi.autoPlan(k), (r) => [`${r.planned} shipments planned${r.late ? ` · ${r.late} after their promised date` : ''}`, r.late > 0]).then(() => setPick({}))

  return (
    <>
      {head(
        <Head>
          <StationSelect b={b} value={k} onChange={setK} all />
          {!readOnly && unplanned.length > 0 && <Button variant="yellow" onClick={auto}>Auto-plan {unplanned.length}</Button>}
        </Head>,
      )}
      {!b.stations.length ? (
        <Card><NoStations /></Card>
      ) : (
        <>
          <Card title="Capacity by station and day">
            <Sub>Red: over capacity · amber: above 85%. Unplanned shipments are counted on their estimated day.</Sub>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-[13px]">
                <thead>
                  <tr>
                    <th className="border border-line p-1.5 text-left">Station</th>
                    {b.days.map((d) => <th key={d} className="border border-line p-1.5 text-left">{i2d(d)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {b.stations.filter((s) => !k || s.id === k).map((s) => (
                    <tr key={s.id}>
                      <td className="border border-line p-1.5"><b>{s.name}</b><br /><small className="text-muted">{s.cap} drops/day</small></td>
                      {b.days.map((d) => {
                        const n = dayCount(s.id, d)
                        const c = capOn(s, d)
                        return (
                          <td key={d} className={`border border-line p-1.5 ${cellTone(n, c)}`}>
                            {holidayAt(b, s.id, d) && <small className="block">Holiday</small>}
                            <b>{n}</b><small> / {c}</small>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card title={`Unplanned · ${unplanned.length}`}>
            {unplanned.length ? (
              <Table cols={['Shipment', 'Station', 'Stage', 'Promised by', 'Estimated day', 'Plan for', 'Slot', '']}>
                {unplanned.slice(0, 60).map((o) => {
                  const sug = suggestDay(o)
                  const p = pick[o.pk] ?? { d: sug, slot: b.slots.includes(o.slot) ? o.slot : 'Any time' }
                  const set = (x) => setPick((q) => ({ ...q, [o.pk]: { ...p, ...x } }))
                  return (
                    <tr key={o.pk}>
                      <Td><ShipLink o={o} sub={o.cg} /></Td>
                      <Td>{nameOf(b, o.stn)}</Td>
                      <Td><StatusBadge st={o.st} /></Td>
                      <Td className={sug > promised(o) ? 'font-semibold text-accent' : ''}>{o.sla ? fD(o.sla) : '—'}</Td>
                      <Td>{i2d(o.day)}</Td>
                      <Td>
                        <select className={selSm} value={p.d} disabled={readOnly} onChange={(e) => set({ d: e.target.value })}>
                          {b.days.map((d) => <option key={d} value={d}>{i2d(d)}{d > promised(o) ? ' (late)' : ''}</option>)}
                        </select>
                      </Td>
                      <Td>
                        <select className={selSm} value={p.slot} disabled={readOnly} onChange={(e) => set({ slot: e.target.value })}>
                          {['Any time', ...b.slots].map((s) => <option key={s}>{s}</option>)}
                        </select>
                      </Td>
                      <Td>{!readOnly && <Button small variant="primary" onClick={() => act(() => planningApi.plan([{ pk: o.pk, day: p.d, slot: p.slot }]), `${o.awb || o.id} planned for ${i2d(p.d)}`)}>Plan</Button>}</Td>
                    </tr>
                  )
                })}
              </Table>
            ) : (
              <Empty>Every shipment has a planned day</Empty>
            )}
          </Card>
          <Card title={`Planned · ${planned.length}`}>
            {planned.length ? (
              <Table cols={['Shipment', 'Station', 'Day', 'Slot', 'Planned by', '']}>
                {planned.slice(0, 60).map((o) => (
                  <tr key={o.pk}>
                    <Td><ShipLink o={o} /></Td>
                    <Td>{nameOf(b, o.stn)}</Td>
                    <Td>{i2d(o.plan.d)}</Td>
                    <Td>{o.plan.slot}</Td>
                    <Td><small>{o.plan.by}</small></Td>
                    {/* a reschedule of Scheduled deliveries is changed there, not unplanned here */}
                    <Td>{!readOnly && o.plan.by !== 'Scheduled deliveries' && <LinkBtn onClick={() => act(() => planningApi.unplan(o.pk), null)}>Unplan</LinkBtn>}</Td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>Nothing planned yet</Empty>
            )}
          </Card>
        </>
      )}
    </>
  )
}

/* ── Planning calendar ─────────────────────────────────────────────────────────── */

export function LivePlanningCalendar() {
  const { b, err, reload } = usePlanBoard()
  const navigate = useNavigate()
  const [m, setM] = useState(0)
  const [sel, setSel] = useState('')
  const head = (
    <PageHead
      title="Planning calendar"
      sub="Planned shipments, routes, pickups and holidays by day. Select a day to see its plan."
      actions={<><Button onClick={() => setM((x) => x - 1)}>‹ Previous</Button><Button onClick={() => setM(0)}>This month</Button><Button onClick={() => setM((x) => x + 1)}>Next ›</Button></>}
    />
  )
  if (!b) return <Loading head={head} err={err} reload={reload} />
  const day = sel || b.today
  const first = dt(b.today)
  first.setDate(1)
  first.setMonth(first.getMonth() + m)
  const lead = (first.getDay() + 6) % 7
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const cap = b.stations.reduce((a, k) => a + k.cap, 0)
  const capD = (d) => b.stations.reduce((a, k) => a + capOn(k, d), 0) || cap
  const onDay = (d) => b.shipments.filter((o) => o.day === d)
  const selShip = onDay(day)
  const selRoutes = b.routes.filter((r) => r.d === day)
  const hol = holidayAt(b, null, day)

  return (
    <>
      {head}
      {!b.stations.length && <Card><NoStations /></Card>}
      <Grid cols="g21">
        <Card title={first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}>
          <Sub>Amber above 85% of crew capacity, red over capacity. Days after today include estimated arrivals.</Sub>
          <div className="grid grid-cols-7 gap-1">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="p-1 text-center text-xs text-muted">{d}</div>)}
            {Array.from({ length: lead }, (_, i) => <div key={`x${i}`} />)}
            {Array.from({ length: days }, (_, i) => {
              const d = ymdL(new Date(first.getFullYear(), first.getMonth(), i + 1))
              const n = onDay(d).length
              const r = b.routes.filter((x) => x.d === d).length
              const pk = b.pickups.find((p) => p.d === d)?.n || 0
              const h = holidayAt(b, null, d)
              const u = (n / Math.max(1, capD(d))) * 100
              const tone = u > 100 ? 'bg-[#fde8ea]' : u > 85 ? 'bg-brand-soft' : 'bg-white'
              return (
                <button key={d} onClick={() => setSel(d)} className={`flex min-h-[78px] flex-col gap-0.5 rounded-lg border p-1.5 text-left ${tone} ${d === b.today ? 'border-2 border-ink' : 'border-line'} ${d === day ? 'outline-3 outline-brand' : ''}`}>
                  <b className="text-sm">{i + 1}</b>
                  {h && <small className="text-[11px] font-semibold leading-tight text-[#b58900]">{h}</small>}
                  {n > 0 && <small className="text-[11px] leading-tight text-muted max-sm:hidden">{n} shipments</small>}
                  {r > 0 && <small className="text-[11px] leading-tight text-muted max-sm:hidden">{plural(r, 'route')}</small>}
                  {pk > 0 && <small className="text-[11px] leading-tight text-muted max-sm:hidden">{plural(pk, 'pickup')}</small>}
                </button>
              )
            })}
          </div>
        </Card>
        <Card title={dt(day).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}>
          {hol && <p className="mb-2 text-sm"><Badge tone="y">Holiday: {hol}</Badge> B2B closed; Express and Now run.</p>}
          <Kpis items={[{ v: selShip.length, l: 'Shipments' }, { v: selShip.filter((o) => !o.est).length, l: 'Confirmed' }, { v: selRoutes.length, l: 'Routes' }]} />
          {['Any time', ...b.slots].map((s) => {
            const os = selShip.filter((o) => plSlot(o) === s)
            return os.length ? (
              <div key={s} className="mb-2">
                <h3 className="font-display text-base font-bold">{`${s} · ${os.length}`}</h3>
                <p className="font-mono text-xs text-muted">{os.slice(0, 8).map((o) => o.awb || o.id).join(', ')}{os.length > 8 && ` +${os.length - 8}`}</p>
              </div>
            ) : null
          })}
          {selRoutes.length > 0 && (
            <>
              <h3 className="mb-1 mt-3 font-display text-lg font-bold">Routes</h3>
              {selRoutes.map((r) => (
                <p key={r.id} className="py-1 text-sm">
                  <button className="font-mono font-semibold text-info" onClick={() => { UI.stn = r.stn; UI.route = r.id; UI.result = null; navigate('/planning/route-builder') }}>{r.id}</button> · {nameOf(b, r.stn)} · {r.rider?.name ?? '—'} · <Badge tone={r.st === 'Published' ? 'g' : 'n'}>{r.st}</Badge>
                </p>
              ))}
            </>
          )}
          {!selShip.length && !selRoutes.length && <Empty>Nothing planned for this day</Empty>}
        </Card>
      </Grid>
    </>
  )
}

/* ── Pooling engine ────────────────────────────────────────────────────────────── */

const TUNE = [
  ['maxStops', 'Maximum stops per load'],
  ['sectors', 'Zones around the station'],
  ['hvMax', 'High-value shipments per load'],
]
const CFG_LIM = { maxStops: [4, 30], sectors: [1, 12], hvMax: [1, 6] }

export function LivePoolingEngine({ readOnly }) {
  const { b, err, reload } = usePlanBoard()
  const act = useAct(reload)
  const navigate = useNavigate()
  const head = (
    <PageHead
      title="Pooling engine"
      sub="Groups pool shipments into loads that can share a vehicle. Safety, cargo compatibility and vehicle capacity are hard rules; zone, slot and size are tunable."
      actions={b && <Head><StationSelect b={b} value={UI.stn} /><DateSelect b={b} value={UI.date} />{!readOnly && b.stations.length > 0 && <Button variant="yellow" onClick={() => run()}>Run pooling</Button>}</Head>}
    />
  )
  const run = () => act(() => planningApi.runPooling(UI.stn, UI.date), (r) => {
    UI.excluded = { k: UI.stn, d: UI.date, ex: r.excluded }
    return r.pools.length ? `${plural(r.pools.length, 'pool')} proposed` : ['Nothing to pool for this station and day', true]
  })
  if (!b) return <Loading head={head} err={err} reload={reload} />
  const stn = UI.stn
  const date = UI.date
  const CFG = b.cfg
  const VEH = b.vehicles
  const P = b.pools.filter((p) => p.stn === stn && p.d === date && p.st !== 'Rejected')
  const ex = UI.excluded?.k === stn && UI.excluded?.d === date ? UI.excluded.ex : []
  const ship = (pk) => b.shipments.find((o) => o.pk === pk)
  const route = (p) => act(() => planningApi.buildRoute(p.id), (r) => {
    UI.route = r.id
    UI.result = null
    navigate('/planning/route-builder')
    return `${r.id} built from ${p.id}`
  })
  const setCfg = (k, v) => act(() => planningApi.setConfig(k, v), null)

  return (
    <>
      {head}
      {!b.stations.length ? (
        <Card><NoStations /></Card>
      ) : (
        <Grid cols="g21">
          <div className="min-w-0">
            <Kpis
              items={[
                { v: P.length, l: 'Pools' },
                { v: P.reduce((a, p) => a + p.ids.length, 0), l: 'Shipments pooled' },
                { v: `${Math.round(P.reduce((a, p) => a + p.solo - p.km, 0))} km`, l: 'Saved against single trips' },
                { v: P.length ? `${Math.round(P.reduce((a, p) => a + p.fill, 0) / P.length)}%` : '—', l: 'Average vehicle fill' },
              ]}
            />
            <Card title="Proposed loads">
              <Sub>Single trips: each shipment delivered on its own out-and-back trip. Pooled: one shared route.</Sub>
              {P.length ? (
                <Table cols={['Pool', 'Type', 'Slot', 'Stops#', 'Weight#', 'Vehicle', 'Fill', 'Single trips#', 'Pooled#', 'Status', '']}>
                  {P.map((p) => (
                    <tr key={p.id}>
                      <Td className="font-mono">{p.id}</Td>
                      <Td><Badge tone={CLASS_LABEL[p.cl][1]}>{CLASS_LABEL[p.cl][0]}</Badge></Td>
                      <Td>{p.sl === 'flex' ? 'Any time' : p.sl}</Td>
                      <Td num>{p.ids.length}</Td>
                      <Td num>{p.wt} kg</Td>
                      <Td>{VEH[p.veh].n}</Td>
                      <Td className="min-w-[80px]"><Meter value={p.fill} /></Td>
                      <Td num>{p.solo} km</Td>
                      <Td num><b>{p.km} km</b></Td>
                      <Td><Badge tone={p.st === 'Approved' ? 'g' : p.st === 'Routed' ? 'b' : 'y'}>{p.st}</Badge></Td>
                      <Td>
                        {!readOnly && p.st === 'Proposed' && (
                          <div className="flex items-center gap-2">
                            <Button small variant="primary" onClick={() => act(() => planningApi.decidePool(p.id, 'approve'), null)}>Approve</Button>
                            <LinkBtn onClick={() => act(() => planningApi.decidePool(p.id, 'reject'), null)}>Reject</LinkBtn>
                          </div>
                        )}
                        {!readOnly && p.st === 'Approved' && <Button small onClick={() => route(p)}>Build route</Button>}
                        {p.st === 'Routed' && <LinkBtn onClick={() => { UI.route = b.routes.find((r) => r.pool === p.id)?.id || ''; navigate('/planning/route-builder') }}>Open route</LinkBtn>}
                      </Td>
                    </tr>
                  ))}
                </Table>
              ) : (
                <Empty>No pools yet. Run pooling to group this station’s shipments.</Empty>
              )}
            </Card>
            {ex.length > 0 && (
              <Card title="Not pooled">
                <Table cols={['Shipment', 'Reason']}>
                  {ex.map((x) => <tr key={x.pk}><Td>{ship(x.pk) ? <ShipLink o={ship(x.pk)} /> : x.id}</Td><Td><small>{x.why}</small></Td></tr>)}
                </Table>
              </Card>
            )}
          </div>
          <div className="min-w-0">
            <Card title="Rules">
              <p className="mb-1 text-[13.5px] text-muted"><b>Hard rules (always on)</b></p>
              <ul className="mb-3 text-sm">
                {['Load never exceeds vehicle capacity (600 kg maximum)', 'Dangerous goods never share with food, pharma or temperature-controlled cargo', 'High-value shipments limited per load'].map((x) => (
                  <li key={x} className="py-0.5 text-ok">✓ <span className="text-ink">{x}</span></li>
                ))}
              </ul>
              <p className="mb-1 text-[13.5px] text-muted"><b>Tunable</b></p>
              {[['sepTemp', 'Keep temperature-controlled cargo separate'], ['sepDG', 'Dangerous goods on their own load (maximum 6)', 'safety rule'], ['sameSlot', 'Pool by delivery slot']].map(([k, l, s]) => (
                <label key={k} className="flex cursor-pointer items-center gap-2.5 py-1 text-sm">
                  <input type="checkbox" className="size-4 accent-ink" disabled={readOnly} checked={!!CFG[k]} onChange={(e) => setCfg(k, e.target.checked ? 1 : 0)} />
                  {l} {s && <small className="text-muted">{s}</small>}
                </label>
              ))}
              <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
                {TUNE.map(([k, l]) => (
                  <label key={k} className="flex flex-col gap-1 text-[13px] text-muted">
                    {l}
                    <NumIn min={CFG_LIM[k][0]} max={CFG_LIM[k][1]} disabled={readOnly} value={CFG[k]} onCommit={(v) => setCfg(k, v)} />
                  </label>
                ))}
              </div>
            </Card>
          </div>
        </Grid>
      )}
    </>
  )
}

/* ── Route builder ─────────────────────────────────────────────────────────────── */

const hm = (m) => `${Math.floor(m / 60)} h ${m % 60} min`

export function LiveRouteBuilder({ readOnly }) {
  const { b, err, reload } = usePlanBoard()
  const act = useAct(reload)
  const navigate = useNavigate()
  const [del, setDel] = useState(false)
  const R = b ? b.routes.filter((r) => r.stn === UI.stn).reverse() : []
  const r = R.find((x) => x.id === UI.route) ?? R.find((x) => x.st !== 'Published') ?? R[0]
  const head = (
    <PageHead
      title="Route builder"
      sub="Turn an approved pool into a route: choose the vehicle and rider, set the start time and arrange the stops. Send it to the optimisation engine or publish it to dispatch."
      actions={b && (
        <Head>
          <StationSelect b={b} value={UI.stn} />
          {R.length > 0 && (
            <label className="flex flex-col gap-1 text-[13.5px] text-muted">
              <select aria-label="Route" className={selCls} value={r?.id ?? ''} onChange={(e) => { UI.route = e.target.value; bumpUI() }}>
                {R.map((x) => <option key={x.id} value={x.id}>{x.id} · {i2dOf(b)(x.d)} · {x.st}</option>)}
              </select>
            </label>
          )}
        </Head>
      )}
    />
  )
  if (!b) return <Loading head={head} err={err} reload={reload} />
  if (!b.stations.length) return <>{head}<Card><NoStations /></Card></>
  const i2d = i2dOf(b)
  const VEH = b.vehicles
  const waiting = b.pools.filter((p) => p.stn === UI.stn && p.st === 'Approved')
  const build = (p) => act(() => planningApi.buildRoute(p.id), (x) => { UI.route = x.id; UI.result = null; return `${x.id} built from ${p.id}` })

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
            <Td>{!readOnly && <Button small onClick={() => build(p)}>Build route</Button>}</Td>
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
          <p className="mb-3">Approve pools in the pooling engine, then build routes from them here.</p>
          <Link to="/planning/pooling-engine" className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-brand px-3.5 font-semibold">Open pooling engine</Link>
        </Card>
      </>
    )

  const m = r.m
  const os = r.os
  const V = VEH[r.veh]
  const locked = r.st === 'Published' || readOnly
  const ready = r.d === b.today && os.length === r.seq.length && os.every((o) => o.st === 'DS')
  const riders = b.stations.find((x) => x.id === r.stn)?.riders || []
  const edit = (body) => !locked && act(() => planningApi.editRoute(r.id, body), null)
  const move = (i, dir) => {
    const j = i + dir
    if (locked || j < 0 || j >= os.length) return
    const seq = os.map((o) => o.pk)
    ;[seq[i], seq[j]] = [seq[j], seq[i]]
    edit({ stops: seq.concat(r.seq.filter((x) => !seq.includes(x))) })
  }
  const remove = (pk) => !locked && act(() => planningApi.editRoute(r.id, { remove: pk }), 'Stop removed; the shipment is back in the pool')
  const publish = () => act(() => planningApi.publishRoute(r.id), (x) =>
    x.drs ? `${x.drs} created for ${x.rider?.name || r.rider?.name}: ${plural(x.stops, 'stop')} out for delivery`
      : x.request ? `Sent for dispatch approval as ${x.request.reqNo}: ${x.request.why?.join('; ') || ''}`
        : `${r.id} scheduled; publish it once every shipment is at the station`)
  const doDelete = () => act(() => planningApi.deleteRoute(r.id), null).then(() => { UI.route = ''; setDel(false) })
  const notAt = os.filter((o) => o.st !== 'DS').length

  return (
    <>
      {head}
      {waitingCard}
      <Grid cols="g21">
        <Card title={`${r.id} · ${nameOf(b, r.stn)} · ${i2d(r.d)}`}>
          <Sub>Status: {r.st}{r.hist.length ? ` · ${r.hist[r.hist.length - 1]}` : ''}</Sub>
          <div className="mb-3 flex flex-wrap gap-3">
            <label className="flex flex-col gap-1 text-[13.5px] text-muted">Vehicle
              <select className={selCls} disabled={locked} value={r.veh} onChange={(e) => edit({ vehicle: e.target.value })}>
                {Object.entries(VEH).map(([k, v]) => <option key={k} value={k}>{v.n} · up to {v.cap} kg</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[13.5px] text-muted">Rider
              <select className={selCls} disabled={locked} value={r.rider?.id ?? ''} onChange={(e) => edit({ riderId: Number(e.target.value) })}>
                {!r.rider && <option value="">Choose a rider…</option>}
                {r.rider && !riders.some((x) => x.id === r.rider.id) && <option value={r.rider.id}>{r.rider.name}</option>}
                {riders.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[13.5px] text-muted">Start time
              <input type="time" className={selCls} disabled={locked} defaultValue={r.start} key={`${r.id}${r.start}`} onBlur={(e) => e.target.value && e.target.value !== r.start && edit({ startTime: e.target.value })} />
            </label>
          </div>
          {m.fill > 100 && <p className="mb-2 text-[13.5px] font-semibold text-accent">Load is {m.wt} kg: over {V.n} capacity. Choose a bigger vehicle.</p>}
          {r.missing > 0 && r.st !== 'Published' && <p className="mb-2 text-[13.5px] font-semibold text-accent">{plural(r.missing, 'stop')} left planning (dispatched, delivered or cancelled). Remove {r.missing === 1 ? 'it' : 'them'} before publishing.</p>}
          <Table cols={['#', 'Shipment', 'Slot', 'ETA', 'Weight#', 'Cargo', '']}>
            {os.map((o, i) => {
              const late = m.late.includes(o.pk)
              return (
                <tr key={o.pk} className={late ? '[&>td]:bg-[#fde8ea]' : ''}>
                  <Td>{i + 1}</Td>
                  <Td><ShipLink o={o} sub={o.area} /></Td>
                  <Td className="whitespace-nowrap">{o.slot}</Td>
                  <Td className={late ? 'text-accent' : ''}>{m.eta[i]}{late && <><br /><small>outside slot</small></>}</Td>
                  <Td num>{o.wt} kg</Td>
                  <Td><small>{o.cg}</small></Td>
                  <Td>
                    {!locked && (
                      <div className="flex gap-1">
                        <Button small disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">▲</Button>
                        <Button small disabled={i === os.length - 1} onClick={() => move(i, 1)} aria-label="Move down">▼</Button>
                        <Button small onClick={() => remove(o.pk)}>Remove</Button>
                      </div>
                    )}
                  </Td>
                </tr>
              )
            })}
            {!locked && r.seq.filter((pk) => !os.some((o) => o.pk === pk)).map((pk) => (
              <tr key={pk}>
                <Td>—</Td>
                <Td colSpan={5}><small className="text-muted">A shipment that left planning</small></Td>
                <Td><Button small onClick={() => remove(pk)}>Remove</Button></Td>
              </tr>
            ))}
          </Table>
          {r.st === 'Published' ? (
            <p className="mt-3"><Badge tone="g">Published</Badge> <Link to="/lastmile-dispatch/dispatch-monitor" className="font-semibold text-info">Run sheet {r.drs}</Link></p>
          ) : (
            !readOnly && (
              <>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="yellow" onClick={() => { UI.stn = r.stn; UI.date = r.d; navigate('/planning/optimization-engine') }}>Optimise this route</Button>
                  <Button variant="primary" disabled={m.fill > 100} onClick={publish}>{ready ? 'Publish to dispatch' : 'Schedule for dispatch'}</Button>
                  <Button onClick={() => setDel(true)}>Delete route</Button>
                </div>
                {!ready && (
                  <p className="mt-2 text-[13.5px] text-muted">
                    {r.d !== b.today ? `This route is for ${i2d(r.d)}. Schedule it now and publish it on the day.` : `${plural(notAt, 'shipment')} not at the station yet. Schedule the route now and publish it once they are inbound-scanned.`}
                  </p>
                )}
              </>
            )
          )}
        </Card>
        <div>
          <Card title="Route map">
            <Sub>Numbered stops in delivery order; red stops miss their slot.</Sub>
            <RouteMap orders={os} late={m.late} />
          </Card>
          <Card title="Route summary">
            <dl className="grid grid-cols-[130px_1fr] gap-y-1 text-[14.5px]">
              {[['Stops', m.stops], ['Distance', `${m.km} km`], ['Duration', hm(m.mins)], ['Back at station', m.end], ['Load', `${m.wt} kg · ${m.fill}% of ${V.n}`], ['Cost', inr(m.cost)], ['Emissions', `${m.co2} kg CO₂e`], ['Slot misses', m.late.length]].map(([k, v]) => (
                <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className={k === 'Slot misses' && v ? 'font-semibold text-accent' : ''}>{v}</dd></div>
              ))}
            </dl>
          </Card>
        </div>
      </Grid>
      {del && (
        <Modal title={`Delete ${r.id}?`} onClose={() => setDel(false)} footer={<><Button variant="primary" onClick={doDelete}>Delete</Button><Button onClick={() => setDel(false)}>Cancel</Button></>}>
          <p>Its {plural(r.seq.length, 'shipment')} go back to the pool and the pool returns to approved.</p>
        </Modal>
      )}
    </>
  )
}

/* ── Optimization engine ───────────────────────────────────────────────────────── */

const late = (m) => m.late.length

export function LiveOptimizationEngine({ readOnly }) {
  const { b, err, reload } = usePlanBoard()
  const act = useAct(reload)
  const toast = useToast()
  const run1 = useRef(once()).current
  const head = (
    <PageHead
      title="Optimization engine"
      sub="Re-orders stops, and with balancing moves stops between riders, to meet the chosen objective. Vehicle capacity, cargo compatibility and delivery slots stay as constraints."
      actions={b && <Head><StationSelect b={b} value={UI.stn} /><DateSelect b={b} value={UI.date} /></Head>}
    />
  )
  if (!b) return <Loading head={head} err={err} reload={reload} />
  const stn = UI.stn
  const date = UI.date
  const OBJ = b.objectives
  const R = b.routes.filter((r) => r.stn === stn && r.d === date && r.st !== 'Published')
  const raw = UI.result
  const res = raw && raw.k === stn && raw.d === date && raw.rows.every((x) => b.routes.some((r) => r.id === x.routeNo)) ? raw : null
  const routeOf = (no) => b.routes.find((y) => y.id === no)

  const run = () => run1(async () => {
    try {
      UI.result = await planningApi.optimise(stn, date, UI.obj)
      if (UI.result.note) toast(UI.result.note, true)
      bumpUI()
    } catch (e) {
      toast(e.message || 'Could not optimise', true)
    }
  })
  const apply = () => act(() => planningApi.applyOptimise(stn, date, res.obj), () => { UI.result = null; return 'Optimised routes applied' })
  const better = (x) => x.b.km < x.a.km - 0.05 || late(x.b) < late(x.a) || x.b.mins < x.a.mins || (res.obj === 'balanced' && x.b.stops !== x.a.stops)
  const first = res?.rows[0] && routeOf(res.rows[0].routeNo)
  const stopsOf = (pks) => {
    const all = b.routes.flatMap((r) => r.os)
    return pks.map((pk) => all.find((o) => o.pk === pk)).filter(Boolean)
  }

  return (
    <>
      {head}
      {!b.stations.length ? (
        <Card><NoStations /></Card>
      ) : (
        <Grid cols="g21">
          <div className="min-w-0">
            <Card title="Objective">
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {OBJ.map(([k, l]) => (
                  <label key={k} className="flex cursor-pointer items-center gap-2 py-1">
                    <input type="radio" name="pob" value={k} className="size-4 accent-ink" checked={UI.obj === k} onChange={() => { UI.obj = k; UI.result = null; bumpUI() }} />
                    {l}
                  </label>
                ))}
              </div>
              <p className="my-2 text-[13.5px] text-muted">{R.length ? `${plural(R.length, 'route')} for this station and day can be optimised.` : 'No open routes for this station and day. Build routes first.'}</p>
              {!readOnly && R.length > 0 && <Button variant="yellow" onClick={run}>Run optimisation</Button>}
              {!R.length && <Link to="/planning/route-builder" className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-line bg-white px-3.5 font-semibold">Open route builder</Link>}
            </Card>
            {res && (
              <Card title="Result">
                <Sub>{OBJ.find((o) => o[0] === res.obj)[1]} · {fT(res.t)}</Sub>
                <Kpis
                  items={[
                    { v: `${(res.b.km - res.a.km).toFixed(1)} km`, l: 'Distance change', tone: res.b.km <= res.a.km ? '' : 'r' },
                    { v: `${res.b.mins - res.a.mins} min`, l: 'Time change', tone: res.b.mins <= res.a.mins ? '' : 'r' },
                    { v: inr(res.b.cost - res.a.cost), l: 'Cost change', tone: res.b.cost <= res.a.cost ? '' : 'r' },
                    { v: `${res.a.late} → ${res.b.late}`, l: 'Slot misses', tone: res.b.late <= res.a.late ? '' : 'r' },
                    ...(res.obj === 'balanced' && res.sp ? [{ v: `${res.sp[0]} → ${res.sp[1]} min`, l: 'Gap between longest and shortest route', tone: res.sp[1] <= res.sp[0] ? '' : 'r' }] : []),
                  ]}
                />
                <Table cols={['Route', 'Rider', 'Stops#', 'Distance#', 'Time#', 'Cost#', 'Slot misses#', 'CO₂ kg#', '']}>
                  {res.rows.map((x) => {
                    const r = routeOf(x.routeNo)
                    const good = better(x)
                    return (
                      <tr key={x.routeNo}>
                        <Td className="font-mono">{x.routeNo}</Td>
                        <Td>{r?.rider?.name ?? '—'}</Td>
                        <Td num>{x.a.stops} → <b>{x.b.stops}</b></Td>
                        <Td num>{x.a.km} → <b>{x.b.km}</b> km</Td>
                        <Td num>{x.a.mins} → <b>{x.b.mins}</b> min</Td>
                        <Td num>{inr(x.a.cost)} → <b>{inr(x.b.cost)}</b></Td>
                        <Td num>{late(x.a)} → <b>{late(x.b)}</b></Td>
                        <Td num>{x.a.co2} → <b>{x.b.co2}</b></Td>
                        <Td><Badge tone={good ? 'g' : 'n'}>{good ? 'Better' : 'No gain'}</Badge></Td>
                      </tr>
                    )
                  })}
                </Table>
                {!readOnly && (
                  <div className="mt-3 flex gap-2">
                    <Button variant="primary" onClick={apply}>Apply to routes</Button>
                    <Button onClick={() => { UI.result = null; bumpUI() }}>Discard</Button>
                  </div>
                )}
              </Card>
            )}
          </div>
          <div className="min-w-0">
            {first && (
              <Card title={`${first.id}: before and after`}>
                <Sub>Dashed: current order · red: optimised order</Sub>
                <RouteMap orders={stopsOf(res.rows[0].seq)} ghost={first.os} late={res.rows[0].b.late} />
              </Card>
            )}
            <Card title="Constraints">
              <ul className="text-sm">
                {['Vehicle capacity', 'Cargo compatibility from the pooling engine', `Maximum ${b.cfg.maxStops} stops per rider`, 'Delivery slots penalised when missed', 'Return to station at the end'].map((x) => (
                  <li key={x} className="py-0.5 text-ok">✓ <span className="text-ink">{x}</span></li>
                ))}
              </ul>
            </Card>
            <Card title="Optimization history">
              {b.log.length ? (
                <Table cols={['When', 'Station', 'Objective', 'Routes#', 'Saved#']}>
                  {b.log.map((x) => (
                    <tr key={x.t + '' + x.k}><Td>{fT(x.t)}</Td><Td>{nameOf(b, x.k)}</Td><Td>{x.o}</Td><Td num>{x.n}</Td><Td num>{x.saved.toFixed(1)} km</Td></tr>
                  ))}
                </Table>
              ) : (
                <Empty>Nothing applied yet</Empty>
              )}
            </Card>
          </div>
        </Grid>
      )}
    </>
  )
}

/* ── Shipment builder ──────────────────────────────────────────────────────────── */

const BIZ_NOTE = {
  D2C: 'Delivez One bookings are not live in DMS yet.',
  B2B: <>Delivez Biz B2B bookings are made on Delivez Biz and reach DMS at pickup or self-drop. <Link to="/pickup-management/pickup-requests" className="font-semibold text-info">Pickup requests</Link></>,
}
const blank = (b, o) => ({
  ch: 'E-commerce', name: '', ph: '', addr: '', pin: '', pcs: 1, wt: '1', dims: '30×20×15', val: '', pay: 'Prepaid', cod: '', cg: 'General', opt: 'Standard',
  d: b?.days?.[1] || '', slot: 'Any time', note: '', client: '', wh: o?.warehouses?.[0]?.code || '', sku: '', qty: 1,
})

function validate(f, x) {
  const E = {}
  if (f.ch !== 'E-commerce') E.ch = 'Only Delivez Express shipments are built here'
  if (!f.client) E.client = 'Choose a customer'
  if (!f.wh) E.wh = 'Choose the warehouse'
  if (!f.sku) E.sku = 'Choose an item (SKU)'
  if (!(+f.qty >= 1)) E.qty = 'Quantity needed'
  if (f.name.trim().length < 2) E.name = 'Enter the customer’s name'
  const ph = f.ph.replace(/\D/g, '')
  if (!/^[6-9]\d{9}$/.test(ph.slice(-10)) || ph.length < 10) E.ph = 'Enter a valid 10-digit mobile number'
  if (f.addr.trim().length < 6) E.addr = 'Enter the full address'
  if (!/^\d{6}$/.test(f.pin)) E.pin = 'Pincode must be 6 digits'
  else if (x.pin?.pin === f.pin && !x.pin.station) E.pin = 'This pincode is not served by any station'
  else if (x.pin?.pin === f.pin && !x.pin.station.inScope) E.pin = `Served by ${x.pin.station.name}, outside your stations`
  if (!(+f.pcs >= 1 && +f.pcs <= 200)) E.pcs = 'Between 1 and 200'
  if (!(+f.wt > 0 && +f.wt <= 2000)) E.wt = 'Weight must be more than 0 and up to 2,000 kg'
  if (!(+f.val > 0)) E.val = 'Enter the declared value'
  const codMax = x.opts?.codMax || 50000
  if (f.pay === 'COD' && !(+f.cod > 0 && +f.cod <= codMax)) E.cod = `COD must be more than ₹0 and up to ${inr(codMax)}`
  if (f.pay === 'Credit' && f.ch !== 'B2B') E.pay = 'Credit is only for Delivez Biz'
  if (f.cg === 'Dangerous goods' && f.opt === 'Same day') E.opt = 'Dangerous goods cannot go same day'
  return E
}

function FieldE({ label, error, children }) {
  return (
    <Field label={label}>
      {children}
      {error && <small className="font-semibold text-accent">{error}</small>}
    </Field>
  )
}

export function LiveShipmentBuilder({ readOnly }) {
  const { b, err: bErr, reload } = usePlanBoard()
  const toast = useToast()
  const run = useRef(once()).current
  const [opts, setOpts] = useState(null)
  const [f, setF] = useState(() => blank(CACHE, null))
  const [err, setErr] = useState({})
  const [skus, setSkus] = useState([])
  const [pin, setPin] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { deliveryApi.createOptions().then((o) => { setOpts(o); setF((q) => (q.wh ? q : { ...q, wh: o.warehouses[0]?.code || '' })) }, () => setOpts({ warehouses: [], clients: [], live: false })) }, [])
  useEffect(() => { if (b && !f.d) setF((q) => ({ ...q, d: b.days[1] })) }, [b, f.d])
  useEffect(() => {
    if (!f.client) return setSkus([])
    let live = true
    deliveryApi.createSkus(f.client, f.wh).then((r) => live && setSkus(r.rows || []), () => live && setSkus([]))
    return () => { live = false }
  }, [f.client, f.wh])
  useEffect(() => {
    if (!/^\d{6}$/.test(f.pin)) return setPin(null)
    let live = true
    const t = setTimeout(() => deliveryApi.createPin(f.pin).then((r) => live && setPin({ pin: f.pin, ...r }), () => live && setPin({ pin: f.pin, station: null })), 250)
    return () => { live = false; clearTimeout(t) }
  }, [f.pin])
  const set = (k) => (e) => {
    const v = e.target.value
    setF((q) => ({ ...q, [k]: v, ...(k === 'sku' && !q.val ? { val: String(skus.find((y) => y.sku === v)?.mrp || '') } : {}) }))
    setErr((q) => ({ ...q, [k]: '' }))
  }
  const head = <PageHead title="Shipment builder" sub="Create a shipment with its cargo, payment and delivery plan. It goes straight into the shipment pool for pooling and routing." />
  if (!b) return <Loading head={head} err={bErr} reload={reload} />
  const i2d = i2dOf(b)
  const st = pin?.pin === f.pin ? pin.station : null

  const build = () => run(async () => {
    if (readOnly) return
    const E = validate(f, { pin, opts })
    setErr(E)
    if (Object.keys(E).length) return toast('Check the highlighted fields', true)
    setBusy(true)
    try {
      const r = await planningApi.build({
        name: f.name.trim(), phone: `+91 ${f.ph.replace(/\D/g, '').slice(-10)}`, address: f.addr.trim(), pin: f.pin, warehouseCode: f.wh, clientId: Number(f.client),
        items: [{ sku: f.sku, qty: Number(f.qty) }], service: f.opt, payment: f.pay, cod: f.pay === 'COD' ? Number(f.cod) : 0, value: Number(f.val),
        weight: Number(f.wt), pieces: Number(f.pcs), dims: f.dims, cargo: f.cg, day: f.d, slot: f.slot, note: f.note,
      })
      await reload()
      toast(`${r.orderId} built and added to the ${r.station} pool for ${i2d(r.day)}`)
      setF(blank(b, opts))
      setErr({})
    } catch (e) {
      toast(e.message || 'The shipment could not be created', true)
    } finally {
      setBusy(false)
    }
  })

  const inp = (k, props = {}) => <input className={`${inputCls} ${err[k] ? 'border-accent' : ''}`} value={f[k]} onChange={set(k)} {...props} />
  const sel = (k, list) => (
    <select className={`${inputCls} ${err[k] ? 'border-accent' : ''}`} value={f[k]} onChange={set(k)}>
      {list.map((o) => (Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o}>{o}</option>))}
    </select>
  )
  const exp = f.ch === 'E-commerce'

  return (
    <>
      {head}
      {!readOnly && (
        <Card title="New shipment">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-x-3">
            <FieldE error={err.ch} label="Business">{sel('ch', [['E-commerce', 'Delivez Express'], ['D2C', 'Delivez One'], ['B2B', 'Delivez Biz']])}</FieldE>
            {exp && <>
              <FieldE error={err.client} label="Customer / merchant">{sel('client', [['', 'Choose a client…'], ...(opts?.clients || []).map((c) => [String(c.id), `${c.name} · ${c.code}`])])}</FieldE>
              <FieldE error={err.wh} label="Warehouse">{sel('wh', (opts?.warehouses || []).map((h) => [h.code, `${h.name}${h.city ? ` · ${h.city}` : ''}`]))}</FieldE>
              <FieldE error={err.sku} label="Item (client SKU)">
                {sel('sku', [['', f.client ? 'Choose a SKU…' : 'Choose the customer first'], ...skus.map((y) => [y.sku, `${y.sku} · ${y.name}`])])}
                {f.sku && skus.find((y) => y.sku === f.sku) && <small className="text-muted">{skus.find((y) => y.sku === f.sku).available} in stock at the warehouse</small>}
              </FieldE>
              <FieldE error={err.qty} label="Quantity">{inp('qty', { type: 'number', min: 1 })}</FieldE>
              <FieldE error={err.name} label="Customer name">{inp('name', { placeholder: 'Full name' })}</FieldE>
              <FieldE error={err.ph} label="Phone">{inp('ph', { type: 'tel', placeholder: '10-digit mobile' })}</FieldE>
              <FieldE error={err.addr} label="Address">{inp('addr', { placeholder: 'House, street, area' })}</FieldE>
              <FieldE error={err.pin} label="Pincode">
                {inp('pin', { placeholder: '6 digits', inputMode: 'numeric' })}
                {/^\d{6}$/.test(f.pin) && !err.pin && pin?.pin === f.pin && (st ? <small className={`font-semibold ${st.inScope ? 'text-ok' : 'text-accent'}`}>Served by {st.name}{st.inScope ? '' : ' · outside your stations'}</small> : <small className="font-semibold text-accent">Not served by any station</small>)}
              </FieldE>
              <FieldE error={err.pcs} label="Packages">{inp('pcs', { type: 'number', min: 1 })}</FieldE>
              <FieldE error={err.wt} label="Total weight (kg)">{inp('wt', { type: 'number', min: 0, step: '0.1' })}</FieldE>
              <FieldE error={err.dims} label="Dimensions (cm)">{inp('dims', { placeholder: 'L×W×H' })}</FieldE>
              <FieldE error={err.val} label="Declared value (₹)">{inp('val', { type: 'number', min: 0 })}</FieldE>
              <FieldE error={err.pay} label="Payment">{sel('pay', ['Prepaid', 'COD', 'Credit'])}</FieldE>
              {f.pay === 'COD' && <FieldE error={err.cod} label="Amount to collect (₹)">{inp('cod', { type: 'number', min: 0 })}</FieldE>}
              <FieldE error={err.cg} label="Cargo type">{sel('cg', PLCG)}</FieldE>
              <FieldE error={err.opt} label="Service">{sel('opt', ['Standard', 'Express', 'Same day', 'Scheduled slot'])}</FieldE>
              <FieldE error={err.d} label="Planned delivery day">{sel('d', b.days.map((d) => [d, i2d(d)]))}</FieldE>
              <FieldE error={err.slot} label="Slot">{sel('slot', ['Any time', ...b.slots])}</FieldE>
              <FieldE error={err.note} label="Handling notes">{inp('note', { placeholder: 'Optional' })}</FieldE>
            </>}
          </div>
          {!exp && <p className="mb-2 text-[13.5px] text-muted">{BIZ_NOTE[f.ch]}</p>}
          {exp && f.cg === 'Dangerous goods' && <p className="mb-2 text-sm font-semibold text-accent">Dangerous goods travel on their own load and need a DG-certified rider.</p>}
          {exp && ['Cold chain', 'Pharma'].includes(f.cg) && <p className="mb-2 text-sm text-muted">Temperature-controlled cargo is pooled only with other temperature-controlled shipments.</p>}
          <div className="flex gap-2">
            <Button variant="primary" disabled={!exp || busy} onClick={build}>{busy ? 'Building…' : 'Build shipment and add to pool'}</Button>
            <Button onClick={() => { setF(blank(b, opts)); setErr({}) }}>Clear</Button>
          </div>
        </Card>
      )}
      <Card title="Recently built">
        <Sub>Built shipments start as new orders and follow the normal warehouse flow; they can be pooled for their planned day now.</Sub>
        {b.built.length ? (
          <Table cols={['Shipment', 'Station', 'Cargo', 'Planned']}>
            {b.built.map((o) => (
              <tr key={o.pk}>
                <Td><ShipLink o={o} sub={o.cust} /></Td>
                <Td>{nameOf(b, o.stn)}</Td>
                <Td>{o.cg}</Td>
                <Td>{o.d ? <>{i2d(o.d)}<br /><small className="text-muted">{o.slot}</small></> : '—'}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No shipments built yet</Empty>
        )}
      </Card>
    </>
  )
}
