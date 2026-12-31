// Outbound dispatch on live data (api mode): the WMS manifests and dispatches of an origin warehouse, worked on through the
// DMS server with the WMS outbound rules (Backend src/dms/services/outbound.js). Same screens, wording and flow as the
// reference, except as agreed with the owner (2026-12-25): "Create trip and load" asks for the vehicle number, driver name
// and driver mobile, and the vehicles are the reference's lists in WMS's vehicle names; the manifest is made by itself; readiness shows the WMS checks with
// the reference's fix buttons where one exists (vehicle seal and e-way bill numbers are typed in); bagging and sealing
// open Courier bags; Split only splits an unsealed bag. Staging a bag stays in WMS.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { outboundApi } from '@/services/dmsApi.js'
import { Badge, Button, Card, Empty, Field, Grid, Kpis, LinkBtn, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, fmtN, plural } from '@/utils/format.js'
import { Segment, Sub } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { once } from '@/pages/OrderToDelivery/LastMileDispatch/components/LiveLastMile.jsx'
import { bagAge, pickBag } from '@/pages/OrderToDelivery/CourierBags/components/LiveBags.jsx'
import { Err, KV, OD, Sel, Steps, UBar } from './parts.jsx'
import { HUB_UI } from '@/pages/OrderToDelivery/HubOperations/services/hubOps.js'

// screen state kept while moving between the outbound screens (the reference's OB_UI)
const OUI = { wh: 0, obt: '', bf: '', vt: {} }
const NA = '—'
const OPEN = ['Open', 'Held', 'Ready to seal']
const NO_ORIGIN = 'No fulfilment centre in this scope. Choose a city with a fulfilment centre to see outbound dispatch.'
const selCls = 'min-h-9 rounded-lg border-[1.5px] border-line bg-white px-2'
const ms = (t) => (t ? new Date(t).getTime() : 0)
/* past its scheduled departure; a trip with no departure time set is never "late" */
const pastEtd = (t, ahead = 0) => Boolean(t.etd) && ms(t.etd) < Date.now() + ahead
const useRun = () => useRef(once()).current
const dest = (h) => (h ? h.name || h.code : NA)
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0)
const capOf = (B, vt) => B.vehicleTypes.find((v) => v.type === vt)?.capacityKg || 0

/* departures of the reference (the screen's own clock): feeders 10:00, 14:00, 18:00; line-haul 21:00; cut-off one hour before */
const deps = (kind) => (kind === 'Feeder' ? [10, 14, 18] : [21])
function obNext(kind) {
  const d0 = new Date(new Date().setHours(0, 0, 0, 0)).getTime()
  const h = new Date().getHours() + new Date().getMinutes() / 60
  const n = deps(kind).find((x) => x - 1 > h)
  return n !== undefined ? d0 + n * 36e5 : d0 + 864e5 + deps(kind)[0] * 36e5
}
/* the reference's vehicle lists in WMS's vehicle names: feeders Tata Ace / pickup / 14 ft, line-haul 32 ft MXL down to 17 ft */
const FD_VT = ['Tata Ace', 'Pickup', '14 FT']
const LH_VT = ['32 FT MXL', '32 FT SXL', '24 FT', '20 FT', '17 FT']
const typesFor = (kind, cur) => { const L = kind === 'Feeder' ? FD_VT : LH_VT; return cur && !L.includes(cur) ? [cur, ...L] : L }
/* the smallest vehicle of the lane's list the load fits with 10 % room, else the biggest */
function obVt(B, wt, kind) {
  const L = typesFor(kind).map((t) => B.vehicleTypes.find((v) => v.type === t)).filter((v) => v?.capacityKg).sort((a, b) => a.capacityKg - b.capacityKg)
  return (L.find((v) => v.capacityKg >= wt * 1.1) || L.at(-1))?.type
}
const openChecks = (t) => t.checks.filter((c) => !c.ok).length
const ready = (t) => !!t.ready

/* the board of one origin warehouse, reloadable */
function useBoard() {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const seq = useRef(0)
  // a link with ?trip= (Hub operations › Outbound, Staging) opens that trip's origin with the trip chosen
  const [params] = useSearchParams()
  const qTrip = useRef(params.get('trip') || '')
  const load = useCallback(async () => {
    const my = ++seq.current
    setErr('')
    const trip = qTrip.current
    if (trip) { qTrip.current = ''; OUI.wh = 0; OUI.obt = trip }
    try {
      const x = await outboundApi.board(OUI.wh || undefined, trip || undefined)
      if (my !== seq.current) return
      OUI.wh = x.warehouseId || 0
      setD(x)
      return x
    } catch (e) {
      if (my !== seq.current) return
      // a warehouse that left the user's scope: back to the first one
      if (OUI.wh && /not found/i.test(e.message || '')) { OUI.wh = 0; return load() }
      setErr(e.message || 'Could not load outbound dispatch')
    }
  }, [])
  useEffect(() => { load() }, [load])
  return { B: d, err, load }
}

const ErrCard = ({ err, load }) => <Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card>
const Loading = () => <Card><p className="text-[14.5px] text-muted">Loading…</p></Card>

const OriginSelect = ({ B, load }) => (
  <Sel label="Origin hub" value={B.warehouseId ?? ''} onChange={(v) => { OUI.wh = Number(v); OUI.obt = ''; load() }} options={B.warehouses.map((w) => [w.id, w.name])} />
)

function Pipeline({ B, cur }) {
  const steps = [
    ['1', 'Dispatch planning', `${plural(B.pending.reduce((a, l) => a + l.n, 0), 'shipment')} to bag`, '/outbound-dispatch/dispatch-planning'],
    ['2', 'Bag management', `${plural(B.bags.filter((m) => !m.trip).length, 'bag')} unassigned`, '/outbound-dispatch/bag-management'],
    ['3', 'Load management', `${plural(B.trips.length, 'trip')} loading`, '/outbound-dispatch/load-management'],
    ['4', 'Dispatch readiness', `${B.trips.filter(ready).length} of ${B.trips.length} ready`, '/outbound-dispatch/dispatch-readiness'],
    ['5', 'Dispatch execution', `${plural(B.departed.length, 'departure')} today`, '/outbound-dispatch/dispatch-execution'],
  ]
  return <Card title="Outbound flow"><Steps steps={steps} cur={cur} /></Card>
}

/* page frame: title, origin select, loading / error / no-origin states, then the page */
function Frame({ title, sub, cur, actions, children }) {
  const { B, err, load } = useBoard()
  const head = (a) => <PageHead title={title} sub={typeof sub === 'function' ? sub(B) : sub} actions={a} />
  if (err) return <>{head()}<ErrCard err={err} load={load} /></>
  if (!B) return <>{head()}<Loading /></>
  if (!B.warehouse) return <>{head()}<Card><Empty>{NO_ORIGIN}</Empty></Card></>
  return (
    <>
      {head(<><OriginSelect B={B} load={load} />{actions?.(B)}</>)}
      {cur !== null && <Pipeline B={B} cur={cur} />}
      {children(B, load)}
    </>
  )
}

/* ───────────────────────── Overview ───────────────────────── */
export function LiveOutboundOverview() {
  return (
    <Frame title="Outbound dispatch" sub={(B) => (B?.warehouse ? `Everything leaving ${B.warehouse.name}: plan by lane and cut-off, bag, load, check readiness and dispatch.` : 'Plan by lane and cut-off, bag, load, check readiness and dispatch.')} cur="">
      {(B) => {
        const T = B.trips
        const late = T.filter((t) => pastEtd(t))
        const board = [...T, ...B.departed].sort((a, b) => ms(a.etd) - ms(b.etd))
        return (
          <>
            <Kpis items={[
              { v: B.pending.reduce((a, l) => a + l.n, 0), l: 'Shipments waiting to be bagged', to: '/outbound-dispatch/dispatch-planning' },
              { v: B.bags.filter((m) => m.waiting).length, l: 'Sealed bags without a vehicle', to: '/outbound-dispatch/load-management' },
              { v: T.filter((t) => !ready(t)).length, l: 'Trips blocked', tone: 'r', to: '/outbound-dispatch/dispatch-readiness' },
              { v: late.length, l: 'Past scheduled departure', tone: 'r', to: '/outbound-dispatch/dispatch-execution' },
              { v: B.departed.length, l: 'Departed today', to: '/outbound-dispatch/dispatch-execution' },
            ]} />
            <Card title="Departure board">
              {board.length ? (
                <Table cols={['Trip', 'Lane', 'Destination', 'Vehicle', 'Bags#', 'Load', 'Scheduled', 'Status']}>
                  {board.map((t) => (
                    <tr key={t.no}>
                      <Td className="font-mono">{t.no}</Td><Td>{t.kind}</Td><Td>{dest(t.hub)}</Td>
                      <Td>{t.veh}<br /><small>{t.vt}</small></Td><Td num>{t.bags.length}</Td>
                      <Td className="min-w-[80px]"><UBar u={pct(t.wt, t.cap || 5000)} /></Td><Td>{t.etd ? fT(t.etd) : NA}</Td>
                      <Td>{t.dep ? <Badge tone="g">Departed {fT(t.dep)}</Badge> : ready(t) ? <Badge tone="g">Ready</Badge> : <Badge tone={pastEtd(t) ? 'r' : 'y'}>{openChecks(t)} checks open</Badge>}</Td>
                    </tr>
                  ))}
                </Table>
              ) : <Empty>Nothing scheduled to leave this hub</Empty>}
            </Card>
          </>
        )
      }}
    </Frame>
  )
}

/* ───────────────────────── Dispatch planning ───────────────────────── */
export function LiveDispatchPlanning({ readOnly }) {
  const navigate = useNavigate()
  const toBoard = () => navigate('/courier-bags/build-board')
  return (
    <Frame
      title="Dispatch planning"
      sub="Shipments ready at the origin hub, grouped by outbound lane, with the next departure, its cut-off and the vehicle the volume needs."
      cur="dispatch-planning"
      actions={(B) => !readOnly && B.pending.some((l) => l.n) && <Button variant="yellow" onClick={toBoard}>Bag all lanes</Button>}
    >
      {(B) => {
        const soonAt = Date.now() + 30 * 60e3
        const ids = [...new Set([...B.pending.map((l) => l.hubId), ...B.bags.filter((m) => m.waiting).map((m) => m.hub.id)])]
        const lanes = ids.map((id) => {
          const p = B.pending.find((l) => l.hubId === id)
          const bg = B.bags.filter((m) => m.waiting && m.hub.id === id)
          const hub = p?.hub || bg[0]?.hub
          const kind = p?.kind || bg[0]?.kind || 'Line-haul'
          const wt = +((p?.wt || 0) + bg.reduce((a, m) => a + m.kg, 0)).toFixed(1)
          const nx = obNext(kind)
          const vt = obVt(B, wt, kind)
          return { id, hub, kind, n: p?.n || 0, bg, wt, nx, cut: nx - 36e5, vt, cap: capOf(B, vt) }
        }).sort((a, b) => a.cut - b.cut)
        return (
          <>
            <Card title="Lanes">
              <Sub>Feeders to stations leave at 10:00, 14:00 and 18:00; line-haul leaves at 21:00. Cut-off is one hour before departure.</Sub>
              {lanes.length ? (
                <Table cols={['Lane', 'Destination', 'Waiting to bag#', 'Bags ready#', 'Weight#', 'Next departure', 'Cut-off', 'Vehicle needed', '']}>
                  {lanes.map((l) => {
                    const soon = l.cut < soonAt
                    return (
                      <tr key={l.id} className={soon && l.n ? OD : ''}>
                        <Td>{l.kind}</Td><Td><b>{dest(l.hub)}</b></Td>
                        <Td num>{l.n}</Td>
                        <Td num>{l.bg.length}</Td><Td num>{fmtN(l.wt)} kg</Td><Td>{fT(l.nx)}</Td>
                        <Td className={soon ? 'text-accent' : ''}>{fT(l.cut)}{soon && <><br /><small>closing soon</small></>}</Td>
                        <Td>{l.vt}<br /><small>{pct(l.wt, l.cap)}% full</small></Td>
                        <Td>{!readOnly && l.n > 0 && <Button small onClick={toBoard}>Bag {l.n}</Button>}</Td>
                      </tr>
                    )
                  })}
                </Table>
              ) : <Empty>Nothing waiting at this hub</Empty>}
            </Card>
            <Card title="Departure schedule">
              <Table cols={['Lane type', 'Departures', 'Cut-off']}>
                <tr><Td>Feeder to delivery stations</Td><Td>10:00 · 14:00 · 18:00</Td><Td>1 hour before</Td></tr>
                <tr><Td>Line-haul to other hubs</Td><Td>21:00 nightly</Td><Td>20:00</Td></tr>
              </Table>
            </Card>
          </>
        )
      }}
    </Frame>
  )
}

/* ───────────────────────── Bag management ───────────────────────── */
export function LiveBagManagement({ readOnly }) {
  const toast = useToast()
  const navigate = useNavigate()
  const run = useRun()
  const [, setTick] = useState(0)
  const seal = (m) => {
    pickBag(m.st === 'Ready to seal' ? 'seal' : 'fill', m.no)
    navigate(m.st === 'Ready to seal' ? '/courier-bags/bag-sealing' : '/courier-bags/bag-filling')
  }
  const split = (m, load) => run(async () => {
    try {
      const r = await outboundApi.split(m.no)
      toast(`Split into ${r.bag.no} (${r.bag.wt} kg) and ${r.newBag.no} (${r.newBag.wt} kg)`)
    } catch (e) { toast(e.message, true) }
    await load()
  })
  return (
    <Frame title="Bag management" sub="Every outbound bag at the origin hub: contents, weight, seal and age. Seal open bags and split overweight ones before loading." cur="bag-management">
      {(Bd, load) => {
        const all = Bd.bags
        const f = OUI.bf
        const B = all.filter((m) => !f || (f === 'free' ? !m.trip : f === 'trip' ? !!m.trip : f === 'warn' ? m.kg > 35 || !!bagAge(m) : true))
        return (
          <>
            <Kpis items={[{ v: all.length, l: 'Bags at the hub' }, { v: all.filter((m) => OPEN.includes(m.st)).length, l: 'Not sealed' }, { v: all.filter((m) => m.kg > 35).length, l: 'Over 35 kg', tone: 'r' }, { v: all.filter((m) => bagAge(m)).length, l: 'Ageing', tone: 'r' }]} />
            <Segment value={f} onChange={(v) => { OUI.bf = v; setTick((t) => t + 1) }} items={[['', 'All'], ['free', 'Not on a vehicle'], ['trip', 'On a planned trip'], ['warn', 'Needs attention']]} />
            <Card title={`${B.length} bags`}>
              <Sub>Bags over 35 kg must be split for manual handling.</Sub>
              {B.length ? (
                <Table cols={['Bag', 'Destination', 'Shipments#', 'Weight#', 'Seal', 'Created', 'Status', 'Trip', '']}>
                  {B.map((m) => {
                    const a = bagAge(m)
                    return (
                      <tr key={m.no} className={m.kg > 35 || a ? OD : ''}>
                        <Td className="font-mono">{m.no}<br /><small>{m.asset || m.type}</small></Td><Td>{dest(m.hub)}</Td><Td num>{m.n}</Td>
                        <Td num className={m.kg > 35 ? 'text-accent' : ''}>{m.kg} kg</Td><Td className="font-mono">{m.seal || NA}</Td>
                        <Td>{fT(m.createdAt)}{a && <><br /><small className="text-accent">{a.why}</small></>}</Td>
                        <Td><Badge tone={OPEN.includes(m.st) ? 'y' : 'g'}>{m.st}</Badge></Td>
                        <Td>{m.trip ? <span className="font-mono">{m.trip.no}</span> : NA}</Td>
                        <Td>
                          {!readOnly && (
                            <div className="flex gap-1.5">
                              {OPEN.includes(m.st) && <Button small onClick={() => seal(m)}>Seal</Button>}
                              {m.kg > 35 && m.n > 1 && !m.trip && OPEN.includes(m.st) && <Button small onClick={() => split(m, load)}>Split</Button>}
                            </div>
                          )}
                        </Td>
                      </tr>
                    )
                  })}
                </Table>
              ) : <Empty>No outbound bags here</Empty>}
            </Card>
          </>
        )
      }}
    </Frame>
  )
}

/* ───────────────────────── Load management ───────────────────────── */
export function LiveLoadManagement({ readOnly }) {
  const toast = useToast()
  const run = useRun()
  const [, setTick] = useState(0)
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({})
  const [err, setErr] = useState('')
  const step = (fn, load) => run(async () => {
    try { await fn() } catch (e) { toast(e.message, true) }
    await load()
  })
  const create = (load) => run(async () => {
    setErr('')
    try {
      const r = await outboundApi.create({ warehouseId: dlg.wh, hubId: dlg.hubId, vehicleType: dlg.vt, vehicleNumber: f.veh.trim(), driverName: f.drv.trim(), driverPhone: f.ph.trim() })
      setDlg(null)
      toast(`${r.trip} created: ${plural(r.bags, 'bag')} on a ${r.vehicleType}, leaving ${fT(r.etd)}`)
      await load()
    } catch (e) { setErr(e.message) }
  })
  return (
    <Frame title="Load management" sub="Put sealed bags on vehicles. The vehicle size follows the load, loading order follows unloading order, and capacity is a hard limit." cur="load-management">
      {(B, load) => {
        const W = B.bags.filter((m) => m.waiting)
        const G = {}
        W.forEach((m) => (G[m.hub.id] ??= []).push(m))
        const unload = (t, m) => step(async () => {
          const r = await outboundApi.removeBag(t.no, m.no)
          toast(r.cancelled ? `${t.no} cancelled: no bags left` : `${m.no} taken off ${t.no}`)
        }, load)
        const add = (t) => step(async () => {
          const r = await outboundApi.addBags(t.no)
          toast(r.added < r.offered ? `${r.added} added; ${r.offered - r.added} would overload the vehicle` : `${plural(r.added, 'bag')} added`, r.added < r.offered)
        }, load)
        const edit = (t, body) => step(() => outboundApi.edit(t.no, body), load)
        return (
          <>
            <Card title="Sealed bags waiting for a vehicle">
              {Object.keys(G).length ? (
                <Table cols={['Destination', 'Bags#', 'Weight#', 'Vehicle', 'Fill', '']}>
                  {Object.entries(G).map(([g, ms]) => {
                    const wt = +ms.reduce((a, m) => a + m.kg, 0).toFixed(1)
                    const vt = OUI.vt[g] || obVt(B, wt, ms[0].kind)
                    const cap = capOf(B, vt)
                    const over = wt > cap
                    return (
                      <tr key={g}>
                        <Td><b>{dest(ms[0].hub)}</b><br /><small>{ms[0].kind}</small></Td><Td num>{ms.length}</Td><Td num>{fmtN(wt)} kg</Td>
                        <Td><select aria-label="Vehicle" className={selCls} value={vt} onChange={(e) => { OUI.vt[g] = e.target.value; setTick((t) => t + 1) }}>{typesFor(ms[0].kind).map((v) => <option key={v}>{v}</option>)}</select></Td>
                        <Td className="min-w-[90px]"><UBar u={pct(wt, cap)} />{over && <small className="text-accent">Over capacity</small>}</Td>
                        <Td>{!readOnly && <Button small variant="primary" disabled={over} onClick={() => { setErr(''); setF({ veh: '', drv: '', ph: '' }); setDlg({ wh: B.warehouseId, hubId: Number(g), vt, to: dest(ms[0].hub), n: ms.length }) }}>Create trip and load</Button>}</Td>
                      </tr>
                    )
                  })}
                </Table>
              ) : <Empty>No sealed bags waiting</Empty>}
            </Card>
            {B.trips.map((t) => {
              const bs = t.bags.slice().sort((a, b) => b.wt - a.wt)
              const c = t.cap || 5000
              return (
                <Card key={t.no} title={`${t.no} · ${B.warehouse.name} → ${dest(t.hub)}`}>
                  <Sub>{t.kind} · {plural(bs.length, 'bag')}</Sub>
                  <div className="grid gap-4 md:grid-cols-2">
                    <KV rows={[
                      ['Vehicle', <>{t.veh} · <select aria-label="Vehicle type" className={selCls} disabled={readOnly} value={t.vt} onChange={(e) => edit(t, { vehicleType: e.target.value })}>{typesFor(t.kind, t.vt).map((v) => <option key={v}>{v}</option>)}</select></>],
                      ['Load', <>{fmtN(t.wt)} of {fmtN(c)} kg <UBar u={pct(t.wt, c)} /></>],
                      ['Dock', B.docks.length
                        ? <select aria-label="Dock" className={selCls} disabled={readOnly} value={t.dock?.id ?? ''} onChange={(e) => edit(t, { dockDoorId: e.target.value ? Number(e.target.value) : null })}><option value="">{NA}</option>{B.docks.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}</select>
                        : NA],
                      ['Scheduled departure', t.etd ? fT(t.etd) : NA],
                    ]} />
                    <div>
                      <p className="text-[13.5px] text-muted">Loading order (heaviest first, nearest the cab)</p>
                      <ol className="mb-2 ml-[18px] mt-1 list-decimal">
                        {bs.map((m) => <li key={m.no}><span className="font-mono">{m.no}</span> · {m.wt} kg · {m.n} shipments {!readOnly && <LinkBtn onClick={() => unload(t, m)}>Remove</LinkBtn>}</li>)}
                      </ol>
                      {!readOnly && t.hub && W.some((m) => m.hub.id === t.hub.id) && <Button small onClick={() => add(t)}>Add waiting bags for this lane</Button>}{' '}
                      <Link to="/transport-management/vehicle-load-simulator" className="font-semibold text-info hover:underline">Open load simulator</Link>
                    </div>
                  </div>
                  {t.wt > c && <p className="mt-2 text-[13.5px] text-accent">Over capacity: change to a bigger vehicle or remove bags.</p>}
                </Card>
              )
            })}
            {dlg && (
              <Modal title="Create trip and load" onClose={() => setDlg(null)} footer={<><Button variant="primary" onClick={() => create(load)}>Create trip and load</Button><Button onClick={() => setDlg(null)}>Cancel</Button></>}>
                <p className="mb-3">{plural(dlg.n, 'bag')} → {dlg.to} · {dlg.vt}</p>
                <Field label="Vehicle number"><input className={inputCls} placeholder="KA01AB1234" value={f.veh} onChange={(e) => setF({ ...f, veh: e.target.value })} autoFocus /></Field>
                <Field label="Driver name"><input className={inputCls} value={f.drv} onChange={(e) => setF({ ...f, drv: e.target.value })} /></Field>
                <Field label="Driver mobile"><input className={inputCls} inputMode="numeric" value={f.ph} onChange={(e) => setF({ ...f, ph: e.target.value })} /></Field>
                <Err>{err}</Err>
              </Modal>
            )}
          </>
        )
      }}
    </Frame>
  )
}

/* ───────────────────────── Dispatch readiness ───────────────────────── */
// the WMS checks, with the reference's fix for the ones it has
const FIXOF = { 'Manifests closed': 'obLoad', 'Loading complete': 'obScan', 'Vehicle assigned': 'obLoad', 'Seal verified': 'obVs', 'E-way bill': 'obEwb', 'Within capacity': 'obLoad', 'Complete orders': 'obBag', 'Warehouse handover': 'obHov', 'Driver custody': 'obDrv' }
const FIX = { obScan: 'Scan all bags and seals', obEwb: 'Generate e-way bills', obVs: 'Apply vehicle seal', obBag: 'Seal open bags', obLoad: 'Open load management', obHov: 'Complete warehouse handover', obDrv: 'Record driver custody' }

export function LiveDispatchReadiness({ readOnly }) {
  const toast = useToast()
  const navigate = useNavigate()
  const run = useRun()
  const [, setTick] = useState(0)
  const [dlg, setDlg] = useState(null)
  const [val, setVal] = useState('')
  const [err, setErr] = useState('')
  const save = (load) => run(async () => {
    setErr('')
    try {
      if (dlg.k === 'obVs') {
        const r = await outboundApi.vehicleSeal(dlg.t.no, val.trim().toUpperCase())
        toast(`Seal ${r.sealCode} applied`)
      } else {
        await outboundApi.ewayBill(dlg.t.no, val.trim())
        toast(`${plural(1, 'e-way bill')} generated`)
      }
      setDlg(null)
      await load()
    } catch (e) { setErr(e.message) }
  })
  return (
    <Frame
      title="Dispatch readiness"
      sub="Nine checks every vehicle must pass before it leaves. Fix each open item here or in its own screen."
      cur="dispatch-readiness"
      actions={(B) => {
        const T = B.trips.slice().sort((a, b) => ms(a.etd) - ms(b.etd))
        const t = T.find((x) => x.no === OUI.obt) ?? T.find((x) => !ready(x)) ?? T[0]
        return T.length > 0 && <Sel label="Trip" value={t.no} onChange={(v) => { OUI.obt = v; setTick((n) => n + 1) }} options={T.map((x) => [x.no, `${x.no} → ${dest(x.hub)} · ${ready(x) ? 'ready' : 'blocked'}`])} />
      }}
    >
      {(B, load) => {
        const T = B.trips.slice().sort((a, b) => ms(a.etd) - ms(b.etd))
        const t = T.find((x) => x.no === OUI.obt) ?? T.find((x) => !ready(x)) ?? T[0]
        if (!t) return <Empty>No trips loading at this hub</Empty>
        OUI.obt = t.no
        const C = t.checks
        const fix = (k) => {
          if (k === 'obLoad') return navigate('/outbound-dispatch/load-management')
          if (k === 'obBag') return navigate('/outbound-dispatch/bag-management')
          if (k === 'obHov') return navigate(`/hub-operations/warehouse-handover?trip=${encodeURIComponent(t.no)}`)
          if (k === 'obDrv') {
            // Scanning opens on Outbound loading at this trip's warehouse with this trip chosen (the custody field)
            Object.assign(HUB_UI.scn, { tab: 'out', trip: t.no, err: '', last: null })
            if (B.warehouseId) sessionStorage.setItem('dms_hub_fac', `w${B.warehouseId}`)
            return navigate('/hub-operations/inbound-and-outbound-scanning')
          }
          if (k === 'obScan') {
            return run(async () => {
              try {
                await outboundApi.loadAll(t.no)
                toast(`${plural(t.bags.length, 'bag')} and seals scanned`)
              } catch (e) { toast(e.message, true) }
              await load()
            })
          }
          if (k === 'obVs') {
            const lc = C.find((c) => c.name === 'Loading complete')
            if (lc && !lc.ok) return toast(`Seal the vehicle after the other checks: ${lc.name} is open`, true)
          }
          setErr('')
          setVal('')
          setDlg({ k, t })
        }
        return (
          <>
            <Kpis items={[{ v: T.filter(ready).length, l: 'Ready' }, { v: T.filter((x) => !ready(x)).length, l: 'Blocked', tone: 'r' }, { v: `${C.filter((c) => c.ok).length} / ${C.length}`, l: `${t.no} checks passed` }]} />
            <Grid cols="g21">
              <Card title={`${t.no} · ${B.warehouse.name} → ${dest(t.hub)}`}>
                <Sub>Scheduled {t.etd ? fT(t.etd) : NA} · {t.veh} · {t.drv || NA}</Sub>
                <ul className="grid list-none gap-1">
                  {C.map(({ name, ok, detail }) => (
                    <li key={name} className={ok ? 'text-ok' : ''}>
                      <b>{ok ? '✓' : '✗'} {name}</b> <small>{detail}</small>
                      {!ok && !readOnly && FIXOF[name] && <> <Button small onClick={() => fix(FIXOF[name])}>{FIX[FIXOF[name]]}</Button></>}
                    </li>
                  ))}
                </ul>
                {ready(t) && <div className="mt-3 flex flex-wrap gap-2"><Button variant="primary" onClick={() => navigate('/outbound-dispatch/dispatch-execution')}>Go to dispatch execution</Button></div>}
              </Card>
              <Card title="All trips">
                <Table cols={['Trip', 'Destination', 'Checks', 'Scheduled']}>
                  {T.map((x) => (
                    <tr key={x.no} className={x.no === t.no ? '[&>td]:bg-[#fff2bd]' : ''}>
                      <Td><LinkBtn className="font-mono" onClick={() => { OUI.obt = x.no; setTick((n) => n + 1) }}>{x.no}</LinkBtn></Td><Td>{dest(x.hub)}</Td>
                      <Td>{ready(x) ? <Badge tone="g">Ready</Badge> : <Badge tone="r">{openChecks(x)} open</Badge>}</Td><Td>{x.etd ? fT(x.etd) : NA}</Td>
                    </tr>
                  ))}
                </Table>
              </Card>
            </Grid>
            {dlg && (
              <Modal title={`${FIX[dlg.k]} · ${dlg.t.no}`} onClose={() => setDlg(null)} footer={<><Button variant="primary" onClick={() => save(load)}>Save</Button><Button onClick={() => setDlg(null)}>Cancel</Button></>}>
                <Field label={dlg.k === 'obVs' ? 'Vehicle seal' : 'E-way bill'}><input className={inputCls} inputMode={dlg.k === 'obVs' ? undefined : 'numeric'} value={val} onChange={(e) => setVal(e.target.value)} autoFocus /></Field>
                <Err>{err}</Err>
              </Modal>
            )}
          </>
        )
      }}
    </Frame>
  )
}

/* ───────────────────────── Dispatch execution ───────────────────────── */
export function LiveDispatchExecution({ readOnly }) {
  const toast = useToast()
  const navigate = useNavigate()
  const run = useRun()
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({})
  const [err, setErr] = useState('')
  const open = (d, v) => { setErr(''); setF(v); setDlg(d) }
  const gateOut = (load) => run(async () => {
    const t = dlg.t
    if (f.seal?.trim().toUpperCase() !== t.seal) return setErr('Seal does not match. Stop the vehicle and check the seal.')
    if (!(+f.odo > 0)) return setErr('Enter the odometer reading')
    try {
      await outboundApi.gateOut(t.no, { seal: f.seal.trim(), odometer: +f.odo })
      setDlg(null)
      const fresh = await load()
      const eta = fresh?.departed?.find((x) => x.no === t.no)?.eta
      toast(`${t.no} dispatched; ${dest(t.hub)} notified with ETA ${eta ? fT(eta) : NA}`)
    } catch (e) { setErr(e.message) }
  })
  const delay = (load) => run(async () => {
    const t = dlg.t
    if (!f.time) return setErr('Enter the new departure time')
    const [h, m] = f.time.split(':').map(Number)
    let nt = new Date().setHours(h, m, 0, 0)
    if (nt < Date.now()) nt += 864e5
    try {
      await outboundApi.delay(t.no, { reason: f.reason, at: new Date(nt).toISOString() })
      setDlg(null)
      toast(`${t.no} now leaves ${fT(nt)}; destination told`)
      await load()
    } catch (e) { setErr(e.message) }
  })
  return (
    <Frame title="Dispatch execution" sub="Gate out ready vehicles: confirm the vehicle seal and odometer, record the gate pass, and the destination is told the vehicle is on its way." cur="dispatch-execution">
      {(B, load) => {
        const T = B.trips.slice().sort((a, b) => ms(a.etd) - ms(b.etd))
        const D = B.departed.slice().sort((a, b) => ms(b.dep) - ms(a.dep))
        const DE = D.filter((t) => t.etd)
        const onTime = DE.length ? `${Math.round((DE.filter((t) => ms(t.dep) <= ms(t.etd) + 15 * 60e3).length / DE.length) * 100)}%` : NA
        return (
          <>
            <Kpis items={[{ v: T.filter(ready).length, l: 'Ready to dispatch' }, { v: T.filter((t) => pastEtd(t)).length, l: 'Past scheduled time', tone: 'r' }, { v: D.length, l: 'Departed today' }, { v: onTime, l: 'Departed on time' }]} />
            <Card title="Waiting to leave">
              {T.length ? (
                <Table cols={['Trip', 'Destination', 'Vehicle', 'Driver', 'Bags#', 'Scheduled', 'Readiness', '']}>
                  {T.map((t) => {
                    const late = pastEtd(t)
                    const ok = ready(t)
                    return (
                      <tr key={t.no} className={late ? OD : ''}>
                        <Td className="font-mono">{t.no}</Td><Td>{dest(t.hub)}</Td><Td>{t.veh}<br /><small>{t.vt}</small></Td><Td>{t.drv || NA}</Td><Td num>{t.bags.length}</Td>
                        <Td className={late ? 'text-accent' : ''}>{t.etd ? fT(t.etd) : NA}{late && <><br /><small>{Math.round((Date.now() - ms(t.etd)) / 6e4)} min late</small></>}</Td>
                        <Td>{ok ? <Badge tone="g">Ready</Badge> : <LinkBtn onClick={() => { OUI.obt = t.no; navigate('/outbound-dispatch/dispatch-readiness') }}>{openChecks(t)} checks open</LinkBtn>}</Td>
                        <Td>
                          {!readOnly && (
                            <div className="flex items-center gap-2">
                              {ok ? <Button small variant="primary" onClick={() => open({ k: 'go', t }, { seal: '', odo: '' })}>Dispatch</Button> : <Button small disabled title="Complete readiness first">Dispatch</Button>}
                              {pastEtd(t, 36e5) && <LinkBtn onClick={() => open({ k: 'dly', t }, { reason: B.delayReasons[0], time: '' })}>Record delay</LinkBtn>}
                            </div>
                          )}
                        </Td>
                      </tr>
                    )
                  })}
                </Table>
              ) : <Empty>No vehicles waiting</Empty>}
            </Card>
            <Card title="Departed today">
              {D.length ? (
                <Table cols={['Trip', 'Destination', 'Vehicle', 'Departed', 'Against schedule', 'Odometer', 'ETA', 'Delay reason', '']}>
                  {D.map((t) => {
                    const dl = t.etd ? Math.round((ms(t.dep) - ms(t.etd)) / 6e4) : 0
                    return (
                      <tr key={t.no}>
                        <Td className="font-mono">{t.no}</Td><Td>{dest(t.hub)}</Td><Td>{t.veh}</Td><Td>{fT(t.dep)}</Td>
                        <Td>{dl > 15 ? <Badge tone="r">{dl} min late</Badge> : dl < -30 ? <Badge tone="b">{Math.round(-dl / 60) >= 1 ? `${Math.round(-dl / 60)} h` : `${-dl} min`} early</Badge> : <Badge tone="g">On time</Badge>}</Td>
                        <Td num>{t.odo ? `${fmtN(t.odo)} km` : NA}</Td><Td>{t.eta ? fT(t.eta) : NA}</Td><Td><small>{t.delay || NA}</small></Td>
                        <Td><Link to="/live-tracking/live-map" className="font-semibold text-info hover:underline">Track</Link> · <LinkBtn onClick={() => navigate(`/hub-operations/trip-manifest?trip=${t.no}`)}>Manifest</LinkBtn></Td>
                      </tr>
                    )
                  })}
                </Table>
              ) : <Empty>Nothing has left today</Empty>}
            </Card>
            {dlg?.k === 'go' && (
              <Modal title={`Dispatch ${dlg.t.no}`} onClose={() => setDlg(null)} footer={<><Button variant="primary" onClick={() => gateOut(load)}>Gate out</Button><Button onClick={() => setDlg(null)}>Cancel</Button></>}>
                <p className="mb-3">{dlg.t.veh} ({dlg.t.vt}) · {dlg.t.drv || NA} → {dest(dlg.t.hub)} · {plural(dlg.t.bags.length, 'bag')}</p>
                <Field label={<>Vehicle seal at the gate <em>expected {dlg.t.seal}</em></>}><input className={inputCls} placeholder={dlg.t.seal} value={f.seal} onChange={(e) => setF({ ...f, seal: e.target.value })} autoFocus /></Field>
                <Field label="Odometer (km)"><input type="number" min="0" className={inputCls} value={f.odo} onChange={(e) => setF({ ...f, odo: e.target.value })} /></Field>
                <Err>{err}</Err>
              </Modal>
            )}
            {dlg?.k === 'dly' && (
              <Modal title={`Record delay · ${dlg.t.no}`} onClose={() => setDlg(null)} footer={<><Button variant="primary" onClick={() => delay(load)}>Save</Button><Button onClick={() => setDlg(null)}>Cancel</Button></>}>
                <Field label="Reason"><select className={inputCls} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })}>{B.delayReasons.map((r) => <option key={r}>{r}</option>)}</select></Field>
                <Field label="New departure time"><input type="time" className={inputCls} value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></Field>
                <Err>{err}</Err>
              </Modal>
            )}
          </>
        )
      }}
    </Frame>
  )
}
