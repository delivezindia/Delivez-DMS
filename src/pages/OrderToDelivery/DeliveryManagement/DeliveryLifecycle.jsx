// Delivery lifecycle: every shipment in scope placed at one of 9 stages, with the action that moves it on.
import { useState } from 'react'
import { USE_API } from '@/config/env.js'
import { LiveDeliveryLifecycle } from './components/LiveLifecycle.jsx'
import { Link, useNavigate } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { stnBlocked } from '@/config/permissions.js'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, NETWORK, SKUS, SLOTS, VCAP, fcCity } from '@/data/network.js'
import { MFS, loadOk, tripWt } from '@/data/hub.js'
import { Button, Card, Chip, Empty, Kpis, Meter, PageHead, StatusBadge, Table, Td, useToast } from '@/components/ui'
import { fT, inr, plural } from '@/utils/format.js'
import * as L from './services/lifecycle.js'
import { hovChecks } from '@/pages/OrderToDelivery/HubOperations/services/hubOps.js'
import { AttemptModal } from '@/pages/OrderToDelivery/LastMileDispatch/components/parts.jsx'
import { allocate1 } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { BulkBar, Check, CheckList, ServiceChips, ShipLink } from './components/parts.jsx'
import { merchantOf } from './components/deliveryColumns.jsx'
import { useShipmentDrawer } from '@/components/shipment/ShipmentDrawer.jsx'
import { B2BC } from '@/pages/BusinessServices/DelivezLocal/services/local.js'
let oIn = () => {}
// Loaded lazily: integrations.js and the lifecycle services import each other.
import('@/pages/System/Integrations/services/integrations.js').then((m) => {
  oIn = m.oIn
})
import { bump } from '@/data/store.js'

const NAMES = ['Aditi Sharma', 'Karan Malhotra', 'Pooja Hegde', 'Varun Iyer', 'Sneha Kapoor', 'Manish Gowda', 'Leela Thomas']
const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
const hovOk = (t) => !!t?.hov?.ok
const gt = (id) => id && NETWORK.trips.find((t) => t.id === id)
// The trip a shipment is on: directly, or through its bag.
const tripOf = (o) => gt(o.trip) || gt(o.mf && MFS.find((m) => m.id === o.mf)?.trip) || null
const dest = (k) => STATIONS[k]?.name ?? HUBS[k]?.name ?? FCS[k]?.name ?? k
const gps = (t) => 1 + Math.floor(h01(t.id + Math.floor(Date.now() / 6e5)) * 9)
const devi = (t) => h01(t.id + 'dv') < 0.18

const Sla = ({ o }) => {
  const s = L.slaLeft(o)
  return <span className={s.late ? 'font-semibold text-accent' : ''}>{s.text}</span>
}
const SubHead = ({ children }) => <h3 className="mb-2 mt-4 font-display text-lg font-bold first:mt-1.5">{children}</h3>
const sm = (t) => <small className="text-muted">{t}</small>
const od = '[&>td]:bg-[#fde8ea]'
// Empty table body, as every stage table shows it.
const none = (n) => <tr><td colSpan={n}><Empty>Nothing to show in this scope</Empty></td></tr>

export default function DeliveryLifecycle(props) {
  return USE_API ? <LiveDeliveryLifecycle {...props} /> : <SampleDeliveryLifecycle {...props} />
}

function SampleDeliveryLifecycle({ readOnly }) {
  const net = useNetwork()
  const toast = useToast()
  const openOrder = useShipmentDrawer()
  const navigate = useNavigate()
  const { user } = useAuth()
  // Station roles do not create AWBs, build manifests or plan, start and arrive line-haul trips (artifact NOSTN).
  const can = (a) => !stnBlocked(user?.role, a)
  const [stage, setStage] = useState(0)
  const [sel, setSel] = useState(() => new Set())
  const [att, setAtt] = useState(null)
  const now = Date.now()

  const by = Array.from({ length: 9 }, () => [])
  net.orders.forEach((o) => {
    const s = L.lcStage(o)
    if (s < 9) by[s].push(o)
  })
  const rows = by[stage]
  const pick = (list) => {
    const s = list.filter((o) => sel.has(o.id))
    return s.length ? s : list
  }
  const toggle = (id, on) => setSel((p) => {
    const n = new Set(p)
    if (on) n.add(id)
    else n.delete(id)
    return n
  })
  const go = (i) => {
    setStage(i)
    setSel(new Set())
  }

  // Demo: OMS / WMS push new confirmed orders (artifact newOrder mix) for stations in the current scope.
  const pull = () => {
    const { scope } = net
    const pool = net.stations.length ? net.stations : Object.keys(STATIONS).filter((k) => !scope.hub || FCS[scope.hub]?.city === STATIONS[k].city)
    const stns = pool.length ? pool : Object.keys(STATIONS)
    const pk = (a) => a[Math.floor(Math.random() * a.length)]
    const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1))
    const n = 4 + Math.floor(Math.random() * 4)
    for (let i = 0; i < n; i++) {
      const ch = { biz: 'B2B', exp: 'E-commerce', one: 'D2C' }[scope.biz] ?? pk(['E-commerce', 'E-commerce', 'E-commerce', 'D2C', 'D2C', 'B2B'])
      const b2b = ch === 'B2B'
      const stn = pk(stns)
      const items = Array.from({ length: b2b ? ri(2, 3) : ri(1, 2) }, () => {
        const k = pk(SKUS.filter((x) => b2b || x.sku !== 'EL-LP-14' || Math.random() < 0.3))
        return { sku: k.sku, n: k.n, q: b2b ? ri(6, 30) : 1, p: k.p, w: k.w, sr: k.sr && !b2b ? `SN${ri(10000000, 99999999)}` : '' }
      })
      const wt = Math.max(0.3, +items.reduce((a, x) => a + x.q * x.w, 0).toFixed(1))
      const opt = b2b ? pk(['Appointment', 'Dock delivery']) : pk(['Standard', 'Standard', 'Standard', 'Express', 'Same day', 'Scheduled slot', 'Pickup point', 'Open box'])
      const pay = b2b ? 'Credit' : Math.random() < 0.4 ? 'COD' : 'Prepaid'
      const o = L.createOrder({
        stn, pin: pk(STATIONS[stn].pins), fc: FCS[scope.hub] ? scope.hub : pk(Object.keys(FCS)), ch,
        name: b2b ? pk(B2BC) : pk(NAMES), phone: b2b ? `+91 80${ri(10000000, 99999999)}` : `+91 9${ri(100000000, 999999999)}`,
        addr: `${ri(2, 480)}, Main Road, ${STATIONS[stn].area}`, items, item: items.length > 1 ? `${items[0].n} + ${items.length - 1} more` : items[0].n,
        val: items.reduce((a, x) => a + x.q * x.p, 0), wt, pcs: b2b ? Math.min(40, Math.max(2, Math.ceil(wt / 15))) : 1,
        dims: b2b ? '60×40×40' : pk(['25×18×10', '32×24×12', '40×30×20', '20×15×8']), opt, pay, ob: opt === 'Open box' || (!b2b && Math.random() < 0.12),
        gst: b2b ? `29AAB${String.fromCharCode(65 + ri(0, 25))}C${ri(1000, 9999)}F1Z${ri(1, 9)}` : '',
        slot: opt === 'Scheduled slot' ? pk(SLOTS) : opt === 'Appointment' ? pk(L.DOCK_SLOTS) : '', src: b2b ? 'WMS' : pk(['OMS', 'OMS', 'WMS']), validate: false,
      })
      o.ev[0].note = `Order pushed from ${o.src} (${o.ch})`
      for (const m of ['Order confirmed', 'Customer details', 'Delivery address', 'Service selection', 'Payment information', 'Promised delivery SLA']) oIn(m, o.id, 'Accepted')
    }
    bump()
    go(0)
    toast(`${n} new orders received from OMS and WMS`)
  }

  /* ---- selection ---- */
  const cbx = (o) => <Td><Check checked={sel.has(o.id)} onChange={(on) => toggle(o.id, on)} label={`Select ${o.awb || o.id}`} /></Td>
  const cbxA = (list) => (
    <Check
      key="all"
      checked={list.length > 0 && list.every((o) => sel.has(o.id))}
      onChange={(on) => setSel((p) => {
        const n = new Set(p)
        list.forEach((o) => (on ? n.add(o.id) : n.delete(o.id)))
        return n
      })}
      label="Select all"
    />
  )
  const selCols = (list) => (readOnly ? [] : [cbxA(list)])
  const bulkBar = (list, acts) => {
    const n = list.filter((o) => sel.has(o.id)).length
    return (
      !readOnly && list.length > 0 && (
        <BulkBar>
          <span>{n ? `${n} selected` : `${list.length} in this stage`}</span>
          {acts.map(([l, fn]) => <Button key={l} small variant="yellow" onClick={fn}>{l} {n ? 'selected' : 'all'}</Button>)}
        </BulkBar>
      )
    )
  }

  /* ---- stage actions ---- */
  const validateMany = () => {
    let a = 0
    let b = 0
    pick(rows).forEach((o) => (L.validate(o) ? a++ : b++))
    setSel(new Set())
    toast(`${a} validated${b ? ` · ${b} failed and need a fix` : ''}`, !!b && !a)
  }
  const readyMany = () => {
    const list = pick(rows)
    list.forEach((o) => L.readyStep(o))
    setSel(new Set())
    toast(`${plural(list.length, 'order')} moved one readiness step`)
  }
  const createMany = () => {
    const n = pick(rows).filter((o) => L.createAwb(o)).length
    setSel(new Set())
    toast(`${n} deliveries created · AWBs and labels ready`)
  }
  const allocMany = () => {
    const list = pick(rows)
    const { ms } = L.manifestMany(list)
    setSel(new Set())
    toast(`${plural(list.length, 'shipment')} routed into ${plural(ms.length, 'manifest')}`)
  }
  const podMany = (list) => {
    const L7 = pick(list)
    L7.forEach((o) => L.recordPod(o))
    setSel(new Set())
    toast(`${plural(L7.length, 'shipment')} delivered with POD`)
  }
  const closeMany = () => {
    let a = 0
    let b = 0
    pick(rows).forEach((o) => (L.closeOrder(o) ? a++ : b++))
    setSel(new Set())
    toast(`${a} closed${b ? ` · ${b} blocked by open checks` : ''}`, !!b && !a)
  }

  /* ---- stage 4: lanes waiting for a vehicle, shipments waiting for a rider ---- */
  const lanes = {}
  by[4].filter((o) => o.st === 'MAN' && !o.trip).forEach((o) => (lanes[L.laneOf(o)] ??= []).push(o))
  const laneList = Object.entries(lanes)
  const atStation = by[4].filter((o) => o.st === 'DS')
  const ex = {}
  const plan = atStation.map((o) => {
    const b = L.bestRiderFor(o, ex)
    if (b) {
      ex[b.r] = (ex[b.r] || 0) + 1
      ex[b.r + '$'] = (ex[b.r + '$'] || 0) + (o.cod || 0)
    }
    return [o, b]
  })
  const assignAll = () => {
    const trips = can('planTrip') ? laneList.map(([, g]) => L.assignVehicle(g, L.laneDriver(g))) : null
    const r = atStation.filter((o) => {
      const b = L.bestRiderFor(o, {})
      if (!b) return false
      allocate1(o, b.r)
      return true
    }).length
    toast(`${trips ? `${plural(trips.length, 'trip')} created · ` : ''}${plural(r, 'shipment')} assigned to riders`)
  }

  /* ---- stage 5/6: trips ---- */
  const tripsOf = (list) => {
    const T = {}
    list.forEach((o) => {
      const t = tripOf(o)
      if (t) (T[t.id] ??= { t, os: [] }).os.push(o)
    })
    return Object.values(T)
  }
  // Start a trip: the warehouse handover must be complete and the load within the vehicle's capacity.
  const departTrip = (t, quiet) => {
    if (!t || t.st !== 'Planned') return false
    const why = !hovOk(t) ? 'finish warehouse handover scans and checks first' : !loadOk(t) ? `load ${tripWt(t)} kg exceeds ${t.vt} capacity` : ''
    if (why) {
      if (!quiet) toast(`${t.id}: dispatch blocked · ${why}`, true)
      return false
    }
    return L.startTrip(t) !== false
  }

  const tiles = [
    { v: net.orders.length, l: 'Shipments in scope' },
    { v: by.slice(0, 8).reduce((a, x) => a + x.length, 0), l: 'Open in the lifecycle' },
    { v: net.orders.filter((o) => L.lcStage(o) < 8 && o.sla < now).length, l: 'Past SLA', tone: 'r' },
    { v: by[8].length, l: 'Waiting for closure' },
    { v: net.orders.filter((o) => o.cls).length, l: 'Closed' },
  ]

  let body
  if (stage === 0) {
    const cols = [...selCols(rows), 'Order', 'Source', 'Service', 'Payment', 'Checks', 'Waiting', '']
    body = (
      <>
        {bulkBar(rows, [['Validate', validateMany]])}
        <Table cols={cols}>
          {rows.length ? rows.map((o) => {
            const bad = L.valChecks(o).filter((c) => !c[1])
            const fx = o.vErr ? L.valFixes(o) : []
            return (
              <tr key={o.id} className={o.vErr ? od : ''}>
                {!readOnly && cbx(o)}
                <Td><ShipLink o={o} sub={o.cust} /></Td>
                <Td>{o.src} · {o.ch}<br />{sm(o.ref)}</Td>
                <Td><ServiceChips o={o} /></Td>
                <Td>{o.pay}{o.cod > 0 && <><br />{sm(inr(o.cod))}</>}</Td>
                <Td>
                  {o.vErr ? (
                    <>
                      {bad.map((c) => <span key={c[0]} title={c[2]} className="mr-0.5 inline-block rounded-md bg-[#fde8ea] px-1.5 text-xs font-semibold text-accent">{c[0]}</span>)}
                      <br />
                      {sm(bad.map((c) => c[2]).join('; '))}
                    </>
                  ) : (
                    <small className="text-muted">Not yet checked</small>
                  )}
                </Td>
                <Td>{L.ago(o.created)}</Td>
                <Td>
                  {!readOnly && (
                    <div className="flex flex-nowrap gap-1.5">
                      {fx.length ? fx.map(([k, l]) => (
                        <Button key={k} small onClick={() => { const ok = L.applyFix(o, k); toast(ok ? `${o.id} fixed and validated` : `${o.id} still has issues`, !ok) }}>{l}</Button>
                      )) : (
                        <Button small variant="primary" onClick={() => { const ok = L.validate(o); toast(ok ? `${o.id} validated` : `${o.id} failed validation`, !ok) }}>Validate</Button>
                      )}
                    </div>
                  )}
                </Td>
              </tr>
            )
          }) : none(cols.length)}
        </Table>
      </>
    )
  } else if (stage === 1) {
    const cols = [...selCols(rows), 'Order', 'Readiness from', 'Progress', 'Waiting', '']
    body = (
      <>
        {bulkBar(rows, [['Confirm next step for', readyMany]])}
        <Table cols={cols}>
          {rows.length ? rows.map((o) => {
            const steps = L.RDS[o.rdm]
            const rd = Math.min(o.rd ?? 0, steps.length)
            return (
              <tr key={o.id}>
                {!readOnly && cbx(o)}
                <Td><ShipLink o={o} sub={o.cust} /></Td>
                <Td>{o.rdm === 'WMS' ? `WMS · ${FCS[o.fc].name}` : `Merchant pickup · ${merchantOf(o)}`}</Td>
                <Td>
                  {steps.map((s, k) => (
                    <span key={s} className={`mb-0.5 mr-0.5 inline-block rounded-md border px-1.5 text-xs font-semibold ${k < rd ? 'border-transparent bg-[#e1f4ea]' : 'border-line'}`}>
                      {k < rd ? '✓ ' : ''}{s}
                    </span>
                  ))}
                </Td>
                <Td>{L.ago(L.lastEventAt(o))}</Td>
                <Td>
                  {!readOnly && rd < steps.length && (
                    <Button small variant="primary" onClick={() => { const n = L.readyStep(o); toast(`${o.id}: ${n || o.ev[o.ev.length - 1].note}`) }}>Confirm: {steps[rd]}</Button>
                  )}
                </Td>
              </tr>
            )
          }) : none(cols.length)}
        </Table>
      </>
    )
  } else if (stage === 2) {
    const cols = [...selCols(rows), 'Order', 'Delivery tasks to create', 'Service', 'SLA', '']
    body = (
      <>
        {can('genAwb') && bulkBar(rows, [['Create delivery for', createMany]])}
        <Table cols={cols}>
          {rows.length ? rows.map((o) => (
            <tr key={o.id}>
              {!readOnly && cbx(o)}
              <Td><ShipLink o={o} sub={`${o.pcs} pcs · ${o.wt} kg`} /></Td>
              <Td>{L.lcTasks(o).map((t) => <Chip key={t}>{t}</Chip>)}</Td>
              <Td><ServiceChips o={o} /></Td>
              <Td><Sla o={o} /></Td>
              <Td>
                {!readOnly && can('genOne') && <Button small variant="yellow" onClick={() => { if (!L.createAwb(o)) toast('Validate the order and confirm fulfilment readiness first', true); openOrder(o.id) }}>Create AWB & labels</Button>}
              </Td>
            </tr>
          )) : none(cols.length)}
        </Table>
      </>
    )
  } else if (stage === 3) {
    const cols = [...selCols(rows), 'Shipment', 'Origin hub → destination hub', 'Movement legs', 'SLA', '']
    body = (
      <>
        {can('mkAll') && bulkBar(rows, [['Allocate & manifest', allocMany]])}
        <Table cols={cols}>
          {rows.length ? rows.map((o) => (
            <tr key={o.id}>
              {!readOnly && cbx(o)}
              <Td><ShipLink o={o} sub={o.cust} /></Td>
              <Td><b>{HUBS[fcCity(o.fc)].name}</b> → <b>{HUBS[o.city].name}</b></Td>
              <Td>{L.legs(o).map(([a, b, k], i) => <small key={k} className="block">{i + 1}. {k}: {a} → {b}</small>)}</Td>
              <Td><Sla o={o} /></Td>
              <Td>
                {!readOnly && can('mfOne') && <Button small variant="primary" onClick={() => { L.manifest(o); openOrder(o.id) }}>Allocate & manifest</Button>}
              </Td>
            </tr>
          )) : none(cols.length)}
        </Table>
      </>
    )
  } else if (stage === 4) {
    const rCols = [...selCols(atStation), 'Shipment', 'Station', 'Skills needed', 'Suggested rider', 'SLA', '']
    body = (
      <>
        {!readOnly && ((can('planTrip') && laneList.length > 0) || atStation.length > 0) && (
          <BulkBar>
            <span>{can('planTrip') && `${plural(laneList.length, 'lane')} need a vehicle · `}{plural(atStation.length, 'shipment')} need a rider</span>
            <Button small variant="yellow" onClick={assignAll}>Assign all by capacity, skills and SLA</Button>
          </BulkBar>
        )}
        <SubHead>Vehicles for line-haul and feeder</SubHead>
        <Table cols={['Lane', 'Manifests', 'Load#', 'Suggested vehicle', 'Capacity used', 'Driver', '']}>
          {laneList.length ? laneList.map(([k, g]) => {
            const [kind, a, b] = k.split('|')
            const feeder = kind === 'F'
            const wt = g.reduce((s, o) => s + o.wt, 0)
            const vt = L.suggestVehicle(wt, feeder)
            const u = Math.round((wt / VCAP[vt]) * 100)
            const drv = L.laneDriver(g)
            return (
              <tr key={k}>
                <Td><b>{HUBS[feeder ? fcCity(a) : a].name}</b> → {feeder ? dest(b) : HUBS[b].name}<br />{sm(feeder ? 'Feeder' : 'Line-haul')}</Td>
                <Td><span className="font-mono">{[...new Set(g.map((o) => o.mf).filter(Boolean))].join(', ')}</span><br />{sm(plural(g.length, 'shipment'))}</Td>
                <Td num>{wt.toFixed(0)} kg</Td>
                <Td>{vt}<br />{sm(`${VCAP[vt].toLocaleString('en-IN')} kg capacity`)}</Td>
                <Td className="min-w-[120px]"><Meter value={u} warn={u > 85} /></Td>
                <Td className="whitespace-nowrap">{drv}<br />{sm('Available · licence valid')}</Td>
                <Td>{!readOnly && can('planTrip') && <Button small variant="primary" onClick={() => { const t = L.assignVehicle(g, drv); toast(`${t.id}: ${t.vt} assigned for ${plural(g.length, 'shipment')}`) }}>Assign vehicle</Button>}</Td>
              </tr>
            )
          }) : none(7)}
        </Table>
        <SubHead>Riders for last mile</SubHead>
        <Table cols={rCols}>
          {plan.length ? plan.map(([o, b]) => (
            <tr key={o.id} className={b ? '' : od}>
              {!readOnly && cbx(o)}
              <Td><ShipLink o={o} sub={o.pin} /></Td>
              <Td>{STATIONS[o.stn].name}<br />{sm(`Bay B${String((+o.pin.slice(-2) % 12) + 1).padStart(2, '0')}`)}</Td>
              <Td>
                {L.needSk(o).map((k) => <Chip key={k}>{L.SKN[k]}</Chip>)}
                {!L.needSk(o).length && sm('Standard')}
                {o.cod > 0 && <><br />{sm(`COD ${inr(o.cod)}`)}</>}
              </Td>
              <Td>
                {b ? (
                  <>{b.r}<br />{sm(`${b.load} on run · at station · vehicle ready`)}</>
                ) : (
                  <>
                    <span className="font-semibold text-accent">No qualified rider free</span>
                    <br />
                    {sm(L.riderOpts(o).map((c) => `${c.r}: ${!c.av ? 'vehicle in workshop or licence expired' : c.miss.length ? `no ${c.miss.map((k) => L.SKN[k]).join(', ')}` : c.load >= L.RULE.maxDrops ? 'at drop cap' : 'COD cap'}`).join(' · '))}
                  </>
                )}
              </Td>
              <Td><Sla o={o} /></Td>
              <Td>
                {!readOnly && b && (
                  <Button small variant="primary" onClick={() => { const id = allocate1(o, b.r); toast(`${o.awb} → ${b.r} (${id})`) }}>Assign {b.r.split(' ')[0]}</Button>
                )}
              </Td>
            </tr>
          )) : none(rCols.length)}
        </Table>
      </>
    )
  } else if (stage === 5) {
    const V = tripsOf(rows)
    const startAll = () => {
      const n = V.filter(({ t }) => hovOk(t) && departTrip(t, true)).length
      toast(`${plural(n, 'trip')} departed${V.length - n ? ` · ${V.length - n} blocked until warehouse handover is complete` : ''}`, !n && V.length > 0)
    }
    body = (
      <>
        {!readOnly && can('dep') && V.length > 0 && (
          <BulkBar>
            <span>{plural(V.length, 'trip')} loaded and waiting</span>
            <Button small variant="yellow" onClick={startAll}>Start all handed-over trips</Button>
          </BulkBar>
        )}
        <Table cols={['Trip', 'Lane', 'Vehicle & driver', 'Handover checks', 'ETD', '']}>
          {V.length ? V.map(({ t }) => (
            <tr key={t.id}>
              <Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{t.kind}</small></Td>
              <Td>{HUBS[t.from]?.name ?? dest(t.from)} → {dest(t.to)}</Td>
              <Td>{t.veh} · {t.vt}<br />{sm(`${t.drv}${t.ph ? ` · ${t.ph}` : ''}`)}</Td>
              <Td><CheckList items={[...hovChecks(t).slice(0, 2), ['Handover', hovOk(t), hovOk(t) ? `Confirmed ${fT(t.hov.ok)}` : 'Not confirmed']]} /></Td>
              <Td>{fT(t.etd)}</Td>
              <Td>
                {!readOnly && (hovOk(t) ? can('dep') && (
                  <Button small variant="yellow" onClick={() => departTrip(t) && toast(`${t.id} scanned and departed`)}>Start trip</Button>
                ) : (
                  <Button small variant="primary" onClick={() => navigate(`/hub-operations/warehouse-handover?trip=${t.id}`)}>Open handover</Button>
                ))}
              </Td>
            </tr>
          )) : none(6)}
        </Table>
      </>
    )
  } else if (stage === 6) {
    const V = tripsOf(rows.filter((o) => o.st === 'LH'))
    const I = rows.filter((o) => o.st === 'INB')
    const arriveAll = () => {
      const arr = can('arr')
      if (arr) V.forEach(({ t }) => L.arriveTrip(t, t.seal))
      const n = net.orders.filter((o) => o.st === 'INB' && L.lcStage(o) === 6).filter((o) => L.inboundScan(o)[0]).length
      toast(`${arr ? `${plural(V.length, 'trip')} arrived · ` : ''}${n} station scans`)
    }
    body = (
      <>
        {!readOnly && (V.length > 0 || I.length > 0) && (
          <BulkBar>
            <span>{plural(V.length, 'trip')} moving · {plural(I.length, 'shipment')} awaiting station scan</span>
            <Button small variant="yellow" onClick={arriveAll}>Record arrivals and scans</Button>
          </BulkBar>
        )}
        <SubHead>Trips on the road</SubHead>
        <Table cols={['Trip', 'Lane', 'GPS', 'ETA', 'Exceptions', 'Shipments#', '']}>
          {V.length ? V.map(({ t, os }) => {
            const late = now > t.eta
            const dv = devi(t)
            return (
              <tr key={t.id} className={late || dv ? od : ''}>
                <Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{t.veh}</small></Td>
                <Td>{HUBS[t.from]?.name ?? dest(t.from)} → {dest(t.to)}</Td>
                <Td>Ping {gps(t)} min ago<br />{sm(dv ? `Off planned route by ${(2 + h01(t.id) * 6).toFixed(1)} km` : 'On planned route')}</Td>
                <Td className={late ? 'font-semibold text-accent' : ''}>{fT(t.eta)}{late && <><br /><small>overdue {L.ago(t.eta)}</small></>}</Td>
                <Td>{late && <Chip>ETA breach</Chip>}{dv && <Chip>Route deviation</Chip>}{!late && !dv && sm('None')}</Td>
                <Td num>{os.length}</Td>
                <Td>{!readOnly && can('arr') && <Button small variant="primary" onClick={() => { L.arriveTrip(t, t.seal); toast(`${t.id} arrived · seal intact`) }}>Mark arrived</Button>}</Td>
              </tr>
            )
          }) : none(7)}
        </Table>
        <SubHead>Arrived, waiting for station inbound scan</SubHead>
        <Table cols={['Shipment', 'Last scan', 'Station', 'Seal', '']}>
          {I.length ? I.map((o) => {
            const t = tripOf(o)
            const e = o.ev[o.ev.length - 1]
            return (
              <tr key={o.id} className={t?.sealOk === false ? od : ''}>
                <Td><ShipLink o={o} /></Td>
                <Td>{e.loc}<br />{sm(`${L.ago(e.t)} ago`)}</Td>
                <Td>{STATIONS[o.stn].name}</Td>
                <Td>{t?.sealOk === false ? <span className="inline-block rounded-md bg-[#fde8ea] px-1.5 text-xs font-semibold text-accent">Seal exception</span> : 'Intact'}</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => { const [ok, msg] = L.inboundScan(o); toast(msg, !ok) }}>Inbound scan</Button>}</Td>
              </tr>
            )
          }) : none(5)}
        </Table>
      </>
    )
  } else if (stage === 7) {
    const A2 = rows.filter((o) => o.st !== 'NDR')
    const cols = [...selCols(A2), 'Shipment', 'Status', 'With', 'POD required', 'Attempts', '']
    body = (
      <>
        {bulkBar(A2, [['Complete POD (demo) for', () => podMany(A2)]])}
        <Table cols={cols}>
          {rows.length ? rows.map((o) => (
            <tr key={o.id} className={o.st === 'NDR' ? od : ''}>
              {!readOnly && (o.st === 'NDR' ? <Td /> : cbx(o))}
              <Td><ShipLink o={o} sub={o.cust} /></Td>
              <Td><StatusBadge st={o.st} />{o.st === 'NDR' && o.ndr?.r && <><br />{sm(o.ndr.r)}</>}</Td>
              <Td>{o.st === 'HOLD' ? 'Station counter' : o.rider || '—'}<br />{sm(STATIONS[o.stn].name)}</Td>
              <Td>{L.podReq(o).map((p) => <Chip key={p}>{p}</Chip>)}</Td>
              <Td num>{o.att || 0}</Td>
              <Td>
                {o.st === 'NDR' ? (
                  <Link to="/exceptions-ndr/failed-deliveries" className="inline-flex items-center rounded-lg border-[1.5px] border-line px-2.5 py-1 text-sm font-semibold">Resolve NDR</Link>
                ) : (
                  !readOnly && <Button small variant="yellow" onClick={() => setAtt(o)}>{o.st === 'HOLD' ? 'Hand over' : 'Record POD'}</Button>
                )}
              </Td>
            </tr>
          )) : none(cols.length)}
        </Table>
      </>
    )
  } else {
    const cols = [...selCols(rows), 'Shipment', 'Outcome', 'Reconciliation checks', '']
    body = (
      <>
        {bulkBar(rows, [['Reconcile & close', closeMany]])}
        <Table cols={cols}>
          {rows.length ? rows.map((o) => {
            const ok = L.clOk(o)
            return (
              <tr key={o.id} className={ok ? '' : od}>
                {!readOnly && cbx(o)}
                <Td><ShipLink o={o} sub={`${o.src} · ${o.pay}`} /></Td>
                <Td><StatusBadge st={o.st} /><br />{sm(`${L.ago(L.lastEventAt(o))} ago`)}</Td>
                <Td><CheckList items={L.clChecks(o)} /></Td>
                <Td>
                  {ok ? (
                    !readOnly && <Button small variant="primary" onClick={() => { const b = L.closeOrder(o); toast(b ? `${o.awb} closed · ${b}` : 'Reconciliation checks are not complete', !b) }}>Close</Button>
                  ) : o.st === 'RTO' ? (
                    <Link to="/returns-rto/wms-handover" className="font-semibold text-info">Warehouse handover</Link>
                  ) : NETWORK.drs.find((d) => d.id === o.pod?.drs)?.st === 'Closed' ? (
                    <Link to="/cod-finance/reconciliation" className="font-semibold text-info">Reconciliation</Link>
                  ) : (
                    <Link to="/lastmile-dispatch/riders-on-run" className="font-semibold text-info">Close run sheet</Link>
                  )}
                </Td>
              </tr>
            )
          }) : none(cols.length)}
        </Table>
      </>
    )
  }

  return (
    <>
      <PageHead
        title="Delivery lifecycle"
        sub="Every shipment in scope, placed at its stage from OMS order to closure. Each stage checks what it needs before a shipment can move on."
        actions={!readOnly && <Button onClick={pull}>Receive new orders from OMS / WMS</Button>}
      />
      <Kpis items={tiles} />

      <div className="mb-3 grid snap-x grid-cols-[repeat(9,minmax(112px,1fr))] gap-2 overflow-x-auto pb-2" role="list">
        {L.LC.map(([name], i) => {
          const L0 = by[i]
          const late = L0.filter((o) => o.sla < now).length
          const oldest = L0.length ? Math.min(...L0.map((o) => L.lastEventAt(o))) : 0
          const on = i === stage
          return (
            <button key={name} role="listitem" onClick={() => go(i)} className={`flex snap-start flex-col items-start justify-start rounded-lg border-[1.5px] p-2.5 text-left ${on ? 'border-ink bg-brand text-ink' : 'border-line bg-panel hover:border-ink'}`}>
              <i className={`font-mono text-[11.5px] font-bold not-italic ${on ? 'text-[#333]' : 'text-muted'}`}>{String(i + 1).padStart(2, '0')}</i>
              <b className="my-1.5 block font-display text-[32px] font-extrabold leading-none">{L0.length}</b>
              <span className="block text-[13.5px] font-bold leading-tight">{name}</span>
              <small className={`mt-1 block text-xs ${on ? 'text-[#333]' : 'text-muted'}`}>
                {L0.length ? <>oldest {L.ago(oldest)}{late > 0 && <em className="font-bold not-italic text-accent"> · {late} past SLA</em>}</> : 'clear'}
              </small>
            </button>
          )
        })}
      </div>

      <Card title={`${stage + 1}. ${L.LC[stage][0]} · ${plural(rows.length, 'shipment')}`}>
        <p className="-mt-1.5 mb-3 text-[13.5px] text-muted">{L.LC[stage][1]}</p>
        {body}
      </Card>

      {att && <AttemptModal o={att} onClose={() => setAtt(null)} toast={toast} />}
    </>
  )
}
