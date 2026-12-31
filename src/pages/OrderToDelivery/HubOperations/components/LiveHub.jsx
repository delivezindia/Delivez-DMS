// Hub operations on live data (api mode): Sorting, Staging, Manifests, Hub transfer, Outbound, Hub dashboard and Hub capacity.
// Same screens and wording as the reference; the work is done by the server's own steps (run sheets, auto-dispatch plan, Courier bags), so their rules apply here too.
import { useCallback, useEffect, useRef, useState } from 'react'
import { bagApi, hubOpsApi, lastMileApi, outboundApi, receivingApi } from '@/services/dmsApi.js'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Badge, Button, Card, Empty, Field, Grid, Kpis, LinkBtn, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT, fmtN, inr, plural } from '@/utils/format.js'
import { once } from '@/pages/OrderToDelivery/LastMileDispatch/components/LiveLastMile.jsx'
import { CAPS, HUB_UI, h01 } from '../services/hubOps.js'
import { BRULE, BUS6, HCAT } from '@/data/hub.js'
import { HT, KV, Segment, Sub, UBar, beep } from './parts.jsx'
import { bump } from '@/data/store.js'
import { useScanQueue } from '@/hooks/useScanQueue.js'
import { useCanEdit } from '@/hooks/useCanEdit.js'

const selCls = 'min-h-10 max-w-full rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px]'
const asOrder = (o) => ({ id: o.orderId, awb: o.awb })
// same city as the warehouse: a feeder run; another city: line-haul (the Outbound board's rule)
const feeder = (w, h) => !!w?.city && !!h?.city && w.city.trim().toLowerCase() === h.city.trim().toLowerCase()
const hubLabel = (h) => (h ? `${h.name}${h.city ? `, ${h.city}` : ''}` : '')
// the reference's sort bay: the last two digits of the PIN code, B01–B12
const bayOf = (pin) => (/^\d{2,}$/.test(String(pin || '')) ? `B${String((+String(pin).slice(-2) % 12) + 1).padStart(2, '0')}` : 'B00')

/* load once and on demand; the last answer wins */
function useLoad(fn) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const seq = useRef(0)
  const load = useCallback(async () => {
    const my = ++seq.current
    setErr('')
    try {
      const d = await fn()
      if (my === seq.current) setData({ fn, d })
    } catch (e) {
      if (my === seq.current) setErr(e.message || 'Could not load')
    }
  }, [fn])
  useEffect(() => { load() }, [load])
  // data loaded for another source (Staging switched facility) is not shown while the new one loads
  return { data: data?.fn === fn ? data.d : null, err, load }
}
const Waiting = ({ title, err, load, seg }) => <><PageHead title={title} />{seg}<Card><p className="text-[14.5px] text-muted">{err ? <>{err} <LinkBtn onClick={load}>Try again</LinkBtn></> : 'Loading…'}</p></Card></>
// a send of more than the server takes in one call goes in parts. A part that needs approval opens a request
// (HTTP 202) and does not go out; a part that fails stops the send, and what went before it is still reported.
const dispatchAll = async (hubId, riderCode, ids) => {
  const out = { n: 0, reqs: [], err: null }
  for (let i = 0; i < ids.length; i += 100) {
    try {
      const r = await lastMileApi.dispatch({ hubId, riderCode, orderIds: ids.slice(i, i + 100) })
      if (r.request) out.reqs.push(r.request.reqNo)
      else out.n += r.added || 0
    } catch (e) {
      out.err = e
      break
    }
  }
  return out
}
// one toast for a dispatchAll: the shipments sent (done(n)), each request opened, then the error if a part failed
const sentToast = (toast, out, done) => {
  const msg = [(out.n || !out.reqs.length) && done(out.n), ...out.reqs.map((q) => `${q} sent for approval`)].filter(Boolean).join(' · ')
  if (!out.err) return toast(msg)
  toast(out.n || out.reqs.length ? `${msg} · ${out.err.message}` : out.err.message, true)
}

/* ───────────────────────── Sorting ───────────────────────── */
const getPin = () => Promise.all([lastMileApi.pending(), lastMileApi.riders({ status: 'active' })]).then(([p, r]) => ({ rows: p.rows, riders: r.rows }))
const getChutes = () => bagApi.options()
const getRoutes = () => Promise.all([lastMileApi.autoPlan(), lastMileApi.pending()]).then(([a, p]) => ({ plan: a.rows, rows: p.rows }))

export function LiveSorting({ readOnly }) {
  const mode = HUB_UI.sortSeg ?? 'pin'
  const setMode = (m) => { HUB_UI.sortSeg = m; bump() }
  const seg = <Segment value={mode} onChange={setMode} items={[['pin', 'By PIN code'], ['hub', 'By destination hub'], ['route', 'By route']]} />
  if (mode === 'pin') return <PinSort readOnly={readOnly} seg={seg} />
  if (mode === 'hub') return <ChuteSort readOnly={readOnly} seg={seg} />
  return <RouteSort readOnly={readOnly} seg={seg} />
}

function PinSort({ readOnly, seg }) {
  const canSend = useCanEdit('lastmile-dispatch') // a run sheet is a Last-mile dispatch action
  const toast = useToast()
  const run = useRef(once()).current
  const [pick, setPick] = useState({})
  const { data, err, load } = useLoad(getPin)
  if (!data) return <Waiting title="Sorting" err={err} load={load} seg={seg} />
  const L = data.rows
  const hubs = [...new Map(L.map((o) => [o.hub.id, o.hub])).values()]
  const groups = hubs.map((h) => {
    const g = {}
    L.filter((o) => o.hub.id === h.id).forEach((o) => (g[bayOf(o.pincode)] ??= []).push(o))
    return [h, Object.entries(g).sort(([a], [b]) => a.localeCompare(b))]
  })
  return (
    <>
      <PageHead title={`${L.length} shipments on sorting bays`} sub="Shipments at each station grouped by delivery bay. Send a whole bay to a rider in one step." />
      {seg}
      {groups.length ? groups.map(([h, bays]) => {
        const R = data.riders.filter((r) => r.hub?.id === h.id)
        const least = R.slice().sort((a, b) => a.onRun - b.onRun)[0]?.code || ''
        return (
          <Card key={h.id} title={hubLabel(h)}>
            <HT cols={['Bay', 'Shipments', 'PIN codes', 'Rider', '']}>
              {bays.map(([b, os]) => {
                const key = `${h.id}|${b}`
                const r = R.some((x) => x.code === pick[key]) ? pick[key] : least
                const send = () => run(async () => {
                  const go = os.filter((o) => !o.blocked && !o.request).map((o) => o.orderId)
                  const out = await dispatchAll(h.id, r, go)
                  sentToast(toast, out, (n) => `Bay ${b}: ${n} shipments to ${R.find((x) => x.code === r)?.name || r}`)
                  await load()
                })
                return (
                  <tr key={b}>
                    <Td className="font-mono font-bold">{b}</Td>
                    <Td><span className="flex flex-wrap gap-x-1.5">{os.map((o) => <AwbLink key={o.orderId} o={asOrder(o)} />)}</span></Td>
                    <Td>{[...new Set(os.map((o) => o.pincode))].join(', ')}</Td>
                    <Td><select aria-label={`Rider for bay ${b}`} className="min-h-9 rounded-md border border-line px-1.5" value={r} onChange={(e) => setPick({ ...pick, [key]: e.target.value })}>{R.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}</select></Td>
                    <Td>{!readOnly && canSend && r && <Button small variant="primary" onClick={send}>Send bay</Button>}</Td>
                  </tr>
                )
              })}
            </HT>
          </Card>
        )
      }) : <Empty>All bays are clear</Empty>}
    </>
  )
}

function ChuteSort({ readOnly, seg }) {
  const toast = useToast()
  const run = useRef(once()).current
  const { data, err, load } = useLoad(getChutes)
  if (!data) return <Waiting title="Sorting" err={err} load={load} seg={seg} />
  const wh = new Map(data.warehouses.map((w) => [w.id, w]))
  const hubs = new Map(data.hubs.map((h) => [h.id, h]))
  const chutes = data.lanes.filter((l) => wh.has(l.warehouseId))
  const total = chutes.reduce((a, l) => a + l.n, 0)
  const bagIt = (l) => run(async () => {
    try {
      const r = await hubOpsApi.bagChute({ warehouseId: l.warehouseId, hubId: l.hubId })
      toast(`Chute bagged · ${r.bags.join(', ')}`)
    } catch (e) { toast(e.message, true) }
    await load()
  })
  return (
    <>
      <PageHead title={`${total} shipments to sort by destination`} sub="Outbound sorting at fulfilment centres: each destination hub or station has its own chute. Hyperlocal shipments skip the hub and go straight to a rider." />
      {seg}
      <Card title="Destination chutes">
        <HT cols={['Chute', 'From', 'Destination', 'Shipments#', 'Weight#', '']}>
          {chutes.map((l) => {
            const h = hubs.get(l.hubId)
            return (
              <tr key={`${l.warehouseId}>${l.hubId}`}>
                <Td className="font-mono font-bold">CH-{String(h?.code || l.hubId).replace(/[^A-Za-z0-9]/g, '')}</Td>
                <Td>{wh.get(l.warehouseId)?.name}</Td>
                <Td>{hubLabel(h)}<br /><small className="text-muted">{feeder(wh.get(l.warehouseId), h) ? 'Direct feeder' : 'Line-haul to gateway'}</small></Td>
                <Td num>{l.n}</Td>
                <Td num>{(l.kg ?? 0).toFixed(1)} kg</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => bagIt(l)}>Bag & seal chute</Button>}</Td>
              </tr>
            )
          })}
        </HT>
      </Card>
    </>
  )
}

function RouteSort({ readOnly, seg }) {
  const canSend = useCanEdit('lastmile-dispatch')
  const toast = useToast()
  const run = useRef(once()).current
  const { data, err, load } = useLoad(getRoutes)
  if (!data) return <Waiting title="Route-based sorting" err={err} load={load} seg={seg} />
  const byId = new Map(data.rows.map((o) => [o.orderId, o]))
  const n = {}
  const handOver = (p) => run(async () => {
    const out = await dispatchAll(p.hub.id, p.rider.code, p.orderIds)
    sentToast(toast, out, (k) => `${plural(k, 'shipment')} handed to ${p.rider.name}`)
    await load()
  })
  return (
    <>
      <PageHead title="Route-based sorting" sub="Shipments on station bays grouped into rider routes in stop order, ready to hand over route by route." />
      {seg}
      <Card title={plural(data.plan.length, 'route')}>
        <HT cols={['Route', 'Station', 'Rider', 'Stops in order', 'Distance#', '']}>
          {data.plan.map((p) => {
            n[p.hub.id] = (n[p.hub.id] || 0) + 1
            // stop order: by PIN code (no coordinates on the orders to measure a road distance)
            const os = p.orderIds.map((id) => byId.get(id) || { orderId: id, awb: id, pincode: '' }).sort((a, b) => String(a.pincode).localeCompare(String(b.pincode)))
            return (
              <tr key={`${p.hub.id}|${p.rider.code}`}>
                <Td className="font-mono font-bold">RT-{String(p.hub.code || p.hub.id).replace(/[^A-Za-z0-9]/g, '')}-{String(n[p.hub.id]).padStart(2, '0')}</Td>
                <Td>{p.hub.name}</Td>
                <Td>{p.rider.name}</Td>
                <Td>{os.map((o, j) => <div key={o.orderId} className="text-[13px] text-muted">{j + 1}. {o.awb || o.orderId} · {o.pincode}</div>)}</Td>
                <Td num>—</Td>
                <Td>{!readOnly && canSend && <Button small variant="primary" onClick={() => handOver(p)}>Hand over route</Button>}</Td>
              </tr>
            )
          })}
        </HT>
      </Card>
    </>
  )
}

/* ───────────────────────── Staging ───────────────────────── */
const FAC_KEY = 'dms_hub_fac'
const getFacs = () => Promise.all([lastMileApi.hubs(), bagApi.options()]).then(([h, o]) => [
  ...o.warehouses.map((w) => ({ key: `w${w.id}`, kind: 'fc', id: w.id, name: w.name, city: w.city })),
  ...h.rows.map((x) => ({ key: `h${x.id}`, kind: 'ds', id: x.id, name: x.name, city: x.city })),
])
const hrs = (t) => (Date.now() - t) / 3600e3
// Artifact lcAgo: minutes under an hour, hours under two days, then days.
const wait = (t) => {
  const h = hrs(t)
  return h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} d`
}
// the reference's zone: a stable zone per shipment (letter A–F, row 1–8)
const zoneOf = (id) => `BAY-${String.fromCharCode(65 + Math.floor(h01(id + 'z') * 6))}${1 + Math.floor(h01(id + 'zz') * 8)}`

export function LiveStaging() {
  const { data: facs, err: fErr, load: fLoad } = useLoad(getFacs)
  const [sel, setSel] = useState(() => sessionStorage.getItem(FAC_KEY) || '')
  const f = facs?.find((x) => x.key === sel) || facs?.find((x) => x.kind === 'ds') || facs?.[0] || null
  const getItems = useCallback(async () => {
    if (!f) return []
    if (f.kind === 'ds') {
      const p = await lastMileApi.pending(f.id)
      return p.rows.map((o) => ({
        id: o.orderId, o, zone: zoneOf(o.orderId), dest: o.pincode, ready: !!o.awb && !o.request && !o.blocked,
        why: o.request ? 'Awaiting dispatch approval' : o.blocked ? 'On hold' : '', since: new Date(o.since).getTime(), sla: o.dueAt,
      }))
    }
    const b = await bagApi.list()
    return b.rows.filter((m) => m.wh.id === f.id && ['Open', 'Ready to seal', 'Sealed'].includes(m.st) && !m.trip).map((m) => ({
      id: m.no, m, zone: `STG-${String.fromCharCode(65 + (m.hub.id % 6))}`, dest: hubLabel(m.hub), ready: m.st === 'Sealed',
      why: m.st !== 'Sealed' ? 'Not sealed' : '', since: new Date(m.sealedAt || m.createdAt).getTime(), sla: null,
    }))
  }, [f?.key]) // eslint-disable-line react-hooks/exhaustive-deps
  const { data: items0, err, load } = useLoad(getItems)
  const pickF = (v) => { sessionStorage.setItem(FAC_KEY, v); setSel(v) }
  const head = (actions) => <PageHead title="Staging" sub="Shipments and bags in each staging zone, whether they are ready to go out, and how long they have waited." actions={actions} />
  if (!facs) return <>{head()}<Card><p className="text-[14.5px] text-muted">{fErr ? <>{fErr} <LinkBtn onClick={fLoad}>Try again</LinkBtn></> : 'Loading…'}</p></Card></>
  if (!f) return <>{head()}<Empty>Nothing in staging</Empty></>
  const picker = <select aria-label="Hub" className={selCls} value={f.key} onChange={(e) => pickF(e.target.value)}>{facs.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</select>
  if (!items0) return <>{head(picker)}<Card><p className="text-[14.5px] text-muted">{err ? <>{err} <LinkBtn onClick={load}>Try again</LinkBtn></> : 'Loading…'}</p></Card></>
  const items = items0.slice().sort((a, b) => a.since - b.since)
  const zones = {}
  items.forEach((x) => (zones[x.zone] ??= []).push(x))
  const cap = f.kind === 'ds' ? 6 : 4

  return (
    <>
      {head(picker)}
      <Kpis items={[{ v: items.length, l: 'In staging' }, { v: items.filter((x) => x.ready).length, l: 'Ready' }, { v: items.filter((x) => !x.ready).length, l: 'Not ready' }, { v: items.filter((x) => hrs(x.since) > 4).length, l: 'Waiting over 4 h', tone: items.some((x) => hrs(x.since) > 4) ? 'r' : '' }]} />
      <Card title="Zones">
        {items.length ? (
          <Table cols={['Zone', 'Items#', 'Ready#', 'Longest wait', 'Utilisation']}>
            {Object.entries(zones).sort().map(([z, L]) => (
              <tr key={z}><Td className="font-mono font-bold">{z}</Td><Td num>{L.length}</Td><Td num>{L.filter((x) => x.ready).length}</Td><Td>{wait(Math.min(...L.map((x) => x.since)))}</Td><Td className="min-w-[120px]"><UBar u={Math.min(100, Math.round((L.length / cap) * 100))} /></Td></tr>
            ))}
          </Table>
        ) : <Empty>Nothing in staging</Empty>}
      </Card>
      <Card title="Items">
        {items.length > 0 && (
          <Table cols={['Item', 'Zone', 'Destination', 'Readiness', 'Waiting', 'SLA']}>
            {items.map((x) => (
              <tr key={x.id}>
                <Td>{x.o ? <AwbLink o={asOrder(x.o)} /> : <span className="font-mono">{x.m.no}</span>}</Td>
                <Td className="font-mono">{x.zone}</Td>
                <Td>{x.dest}</Td>
                <Td>{x.ready ? <Badge tone="g">Ready</Badge> : <Badge tone="y">{x.why}</Badge>}</Td>
                <Td className={hrs(x.since) > 4 ? 'font-semibold text-accent' : ''}>{wait(x.since)}</Td>
                <Td className="whitespace-nowrap">{x.sla ? fT(x.sla) : '—'}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  )
}

/* ───────────────────────── Manifest management ───────────────────────── */
const getManifests = () => hubOpsApi.manifests()
const print = (doc, id) => <Link to={`/delivery-management/labels-and-documents?doc=${encodeURIComponent(doc)}&id=${encodeURIComponent(id)}`} className="font-semibold text-info">Print</Link>
const lane = (t) => `${t.from.name} → ${t.to.map(hubLabel).join(', ') || '—'}`

export function LiveManifests() {
  const mode = HUB_UI.mfSeg ?? 'ship'
  const setMode = (m) => { HUB_UI.mfSeg = m; bump() }
  const seg = <Segment value={mode} onChange={setMode} items={[['ship', 'Shipment manifests'], ['bag', 'Bag manifests'], ['veh', 'Vehicle manifests']]} />
  const { data, err, load } = useLoad(getManifests)
  const title = mode === 'ship' ? 'Manifests' : mode === 'bag' ? 'Bag manifests' : 'Vehicle manifests'
  if (!data) return <Waiting title={title} err={err} load={load} seg={seg} />
  const mfs = data.manifests
  const T = data.trips

  if (mode === 'ship')
    return (
      <>
        <PageHead title="Manifests" sub="Handover manifests with their trip and receipt status. Open one to print it." />
        {seg}
        <Card title={`${mfs.length} manifests`}>
          <HT cols={['Manifest', 'Created', 'From', 'To', 'Shipments#', 'COD#', 'Trip', 'Status', '']}>
            {mfs.map((m) => (
              <tr key={m.manifestNo}>
                <Td className="font-mono">{m.manifestNo}</Td><Td className="whitespace-nowrap">{fT(m.createdAt)}</Td><Td>{m.from.code || m.from.name}</Td><Td>{hubLabel(m.to)}</Td><Td num>{m.shipments}</Td>
                <Td num>{inr(m.cod)}</Td><Td className="font-mono">{m.trip || '—'}</Td>
                <Td><Badge tone={m.status === 'Received' ? 'g' : 'y'}>{m.status}</Badge></Td>
                <Td>{print('mf', m.manifestNo)}</Td>
              </tr>
            ))}
          </HT>
        </Card>
      </>
    )
  if (mode === 'bag')
    return (
      <>
        <PageHead title="Bag manifests" sub="Each trip lists the bags it carries, with seals and weights." />
        {seg}
        <Card title={`${T.length} trips`}>
          <HT cols={['Trip', 'Lane', 'Bags', 'Shipments#', 'Weight#', 'Status', '']}>
            {T.map((t) => (
              <tr key={t.tripNo}>
                <Td className="font-mono">{t.tripNo}</Td><Td>{lane(t)}</Td>
                <Td>{t.bags.map((b) => <div key={b.bagNo} className="font-mono text-[13px]">{b.bagNo} ({b.seal || '—'})</div>)}</Td>
                <Td num>{t.shipments}</Td><Td num>{t.weightKg.toFixed(1)} kg</Td><Td>{t.status}</Td><Td>{print('trip', t.tripNo)}</Td>
              </tr>
            ))}
          </HT>
        </Card>
      </>
    )
  const byVeh = {}
  T.forEach((t) => (byVeh[t.vehicle.no] ??= []).push(t))
  return (
    <>
      <PageHead title="Vehicle manifests" sub="Each vehicle with its driver, crew ID, trip seals and what it carried." />
      {seg}
      <Card title={`${Object.keys(byVeh).length} vehicles`}>
        <HT cols={['Vehicle', 'Type', 'Driver · crew ID', 'Trips', 'Bags#', 'Load', '']}>
          {Object.entries(byVeh).map(([v, L]) => (
            <tr key={v}>
              <Td className="font-mono font-bold">{v}</Td><Td>{L[0].vehicle.type || '—'}</Td><Td>{L[0].driver.name || '—'}<br /><small className="font-mono text-muted">{L[0].driver.licence || '—'}</small></Td>
              <Td>{L.map((t) => <div key={t.tripNo} className="font-mono text-[13px]">{t.tripNo} · seal {t.seal || '—'} · {t.status}</div>)}</Td>
              <Td num>{L.reduce((a, t) => a + t.bags.length, 0)}</Td>
              <Td className="min-w-[120px]">{L[0].vehicle.capKg ? <UBar u={Math.round((L[0].weightKg / L[0].vehicle.capKg) * 100)} /> : '—'}</Td>
              <Td>{print('trip', L[0].tripNo)}</Td>
            </tr>
          ))}
        </HT>
      </Card>
    </>
  )
}

/* ───────────────────────── Hub transfer ───────────────────────── */
export function LiveHubTransfer({ readOnly }) {
  const { data, err, load } = useLoad(getManifests)
  if (!data) return <><Waiting title="Hub transfers" err={err} load={load} /><StationLineHaul readOnly={readOnly} /></>
  const L = data.trips.slice(0, 25)
  return (
    <>
      <PageHead title="Hub transfers" sub="Inter-hub movements with the full chain of custody: who held the shipments, from when, under which seal." />
      <Card title={`${L.length} transfers`}>
        <HT cols={['Trip', 'Lane', 'Chain of custody', 'Gaps']}>
          {L.map((t) => {
            const arr = !!t.arrivedAt
            const pl = !t.departedAt
            const allRec = t.bagsReceived >= t.bags.length
            const gaps = [t.sealOk === false && 'Seal mismatch', arr && !allRec && Date.now() - new Date(t.arrivedAt).getTime() > 6 * 3600e3 && 'Bags unscanned over 6 h'].filter(Boolean)
            const steps = [
              ['Warehouse handover', t.sealedAt ? `${fT(t.sealedAt)}${t.sealedBy ? ` · ${t.sealedBy}` : ''}` : pl ? '' : 'Before tracking · seal applied', !!t.sealedAt || !pl],
              ['Departed', t.departedAt ? `${fT(t.departedAt)} · seal ${t.seal || '—'}` : '', !!t.departedAt],
              ['In transit', '', !pl],
              ['Arrived', arr ? `${fT(t.arrivedAt)} · seal ${t.sealOk === false ? 'MISMATCH' : t.sealOk ? 'matched' : 'to check'}` : '', arr && t.sealOk !== false],
              ['Bags received', arr ? (allRec ? 'All bags scanned or reconciled' : 'Bag scans pending') : '', arr && allRec],
            ]
            return (
              <tr key={t.tripNo} className={gaps.length ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td className="font-mono">{t.tripNo}<br /><small className="font-sans text-muted">{t.vehicle.no}</small></Td>
                <Td>{lane(t)}<br /><small className="text-muted">{t.driver.name}</small></Td>
                <Td><ul className="text-[13px]">{steps.map(([l, d, ok]) => <li key={l} className={ok ? '' : 'text-muted'}><b className={ok ? 'text-ok' : 'text-[#9a6b00]'}>{ok ? '✓' : '○'}</b> <b>{l}</b>{d ? ` · ${d}` : ''}</li>)}</ul></Td>
                <Td>{gaps.length ? gaps.map((g) => <span key={g} className="mr-1 inline-block rounded-md bg-[#fde8ea] px-1.5 text-xs font-semibold text-accent">{g}</span>) : <small className="text-muted">None</small>}</Td>
              </tr>
            )
          })}
        </HT>
      </Card>
      <StationLineHaul readOnly={readOnly} />
    </>
  )
}

/* Station line-haul: a Delivez Biz shipment taken in at one delivery station that delivers from another goes there on
   a transfer (server: services/transfers.js). The origin loads and dispatches it; the destination reads the seal,
   scans each shipment off and closes it (what was not scanned is missing). */
const getLineHaul = () => hubOpsApi.lineHaul()
const LH_TONE = { loading: 'b', dispatched: 'y', arrived: 'y', closed: 'g', cancelled: 'n' }
const LH_WORD = { loading: 'Loading', dispatched: 'In transit', arrived: 'Arrived', closed: 'Closed', cancelled: 'Cancelled' }
const IT_WORD = { loaded: 'On board', received: 'Received', damaged: 'Received damaged', missing: 'Missing' }
const lhLane = (t) => `${t.from.name || t.from.code || '—'} → ${t.to.name || t.to.code || '—'}`

function StationLineHaul({ readOnly }) {
  const toast = useToast()
  const run = useRef(once()).current
  const { data, err, load } = useLoad(getLineHaul)
  const [sel, setSel] = useState('')
  if (!data) return <Card title="Station line-haul"><p className="text-[14.5px] text-muted">{err ? <>{err} <LinkBtn onClick={load}>Try again</LinkBtn></> : 'Loading…'}</p></Card>
  const start = (l) => run(async () => {
    try {
      const r = await hubOpsApi.lhStart(l.from.id, l.to.id)
      toast(r.existing ? `${r.no} is already loading on this lane` : `${r.no} started · scan the shipments on`)
      await load()
      setSel(r.no)
    } catch (e) { toast(e.message, true) }
  })
  const t = data.transfers.find((x) => x.no === sel)
  const open = data.transfers.filter((x) => !['closed', 'cancelled'].includes(x.status))
  const done = data.transfers.filter((x) => ['closed', 'cancelled'].includes(x.status)).slice(0, 15)
  const row = (x) => (
    <tr key={x.no} className={x.sealOk === false || x.counts.missing ? '[&>td]:bg-[#fde8ea]' : ''}>
      <Td className="font-mono">{x.no}<br /><small className="font-sans text-muted">{x.vehicleNo || 'No vehicle yet'}</small></Td>
      <Td>{lhLane(x)}<br /><small className="text-muted">{x.driverName || '—'}</small></Td>
      <Td><Badge tone={LH_TONE[x.status]}>{LH_WORD[x.status] || x.status}</Badge>{x.sealOk === false && <><br /><span className="text-xs font-semibold text-accent">Seal mismatch</span></>}</Td>
      <Td num>{x.counts.loaded + x.counts.received + x.counts.damaged + x.counts.missing}</Td>
      <Td><small>{x.counts.received + x.counts.damaged ? `${x.counts.received + x.counts.damaged} received` : ''}{x.counts.damaged ? ` · ${x.counts.damaged} damaged` : ''}{x.counts.missing ? <span className="font-semibold text-accent"> · {x.counts.missing} missing</span> : ''}</small></Td>
      <Td><Button small onClick={() => setSel(x.no)}>Open</Button></Td>
    </tr>
  )
  return (
    <>
      <Card title="Station line-haul">
        <Sub>Delivez Biz shipments taken in at one station that deliver from another city's station: load them on a transfer, dispatch with the vehicle seal, and receive them at the destination.</Sub>
        {data.lanes.length ? (
          <HT cols={['Lane', 'Shipments#', 'Weight', 'Waiting since', '']}>
            {data.lanes.map((l) => (
              <tr key={`${l.from.id}-${l.to.id}`}>
                <Td>{lhLane(l)}</Td><Td num>{l.n}</Td><Td num>{l.kg} kg</Td><Td>{l.rows[0]?.since ? fT(l.rows[0].since) : '—'}</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => start(l)}>Start transfer</Button>}</Td>
              </tr>
            ))}
          </HT>
        ) : <Empty>Nothing waiting for line-haul</Empty>}
        {data.unmapped.length > 0 && <p className="mt-2 text-[13.5px] text-accent">{plural(data.unmapped.length, 'shipment')} without a station for the PIN code ({data.unmapped.slice(0, 5).map((u) => `${u.orderId} · ${u.pincode || u.city || '—'}`).join(', ')}). Map the PIN code in Hub management.</p>}
      </Card>
      <Card title={`${open.length} open transfers`}>
        {open.length ? <HT cols={['Transfer', 'Lane', 'Status', 'Shipments#', 'Received', '']}>{open.map(row)}</HT> : <Empty>No transfer loading or on the road</Empty>}
        {done.length > 0 && <><h4 className="mb-1 mt-3 text-sm font-bold">Recently closed</h4><HT cols={['Transfer', 'Lane', 'Status', 'Shipments#', 'Received', '']}>{done.map(row)}</HT></>}
      </Card>
      {t && <LineHaulDrawer t={t} readOnly={readOnly} load={load} onClose={() => setSel('')} />}
    </>
  )
}

function LineHaulDrawer({ t, readOnly, load, onClose }) {
  const toast = useToast()
  const run = useRef(once()).current
  const ref = useRef(null)
  const [v, setV] = useState('')
  const [dmg, setDmg] = useState(false)
  const [fb, setFb] = useState(null)
  const [f, setF] = useState({ vehicleNo: '', driverName: '', driverPhone: '', sealNo: '', seal: '' })
  const loading = t.status === 'loading' && t.atFrom
  const receiving = t.atTo && (t.status === 'arrived' || (t.status === 'closed' && t.counts.missing > 0))
  const scanQ = useScanQueue()
  scanQ.scan = async (code, at) => {
    try {
      const r = at.kind === 'load' ? await hubOpsApi.lhLoad(at.no, code) : await hubOpsApi.lhReceive(at.no, code, at.dmg)
      if (at.dmg) setDmg(false) // damaged is ticked for one scan at a time
      beep(true)
      setFb({ ok: true, msg: r.warn ? `${r.message} · ${r.warn}` : r.message })
    } catch (e) { beep(false); setFb({ ok: false, msg: e.message }) }
    await load()
    ref.current?.focus()
  }
  scanQ.onError = (e) => setFb({ ok: false, msg: e.message })
  const doScan = () => {
    const code = v.trim()
    if (!code || readOnly) return
    setV('')
    scanQ.push(code, { no: t.no, kind: loading ? 'load' : 'receive', dmg })
  }
  const step = (fn, after) => run(async () => {
    await scanQ.idle()
    try {
      const r = await fn()
      toast(r.message || 'Saved')
      await load()
      after?.(r)
    } catch (e) { toast(e.message, true) }
  })
  const takeOff = (code) => step(() => hubOpsApi.lhLoad(t.no, code, true))
  const items = t.items
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const footer = readOnly ? null : loading ? (
    <><Button onClick={() => step(() => hubOpsApi.lhCancel(t.no), onClose)}>Cancel transfer</Button><Button variant="yellow" onClick={() => step(() => hubOpsApi.lhDispatch(t.no, { vehicleNo: f.vehicleNo, driverName: f.driverName, driverPhone: f.driverPhone, sealNo: f.sealNo }))}>Dispatch</Button></>
  ) : t.status === 'dispatched' && t.atTo ? (
    <Button variant="primary" onClick={() => step(() => hubOpsApi.lhArrive(t.no, f.seal))}>Mark arrived</Button>
  ) : t.status === 'arrived' && t.atTo ? (
    <Button variant="yellow" onClick={() => step(() => hubOpsApi.lhClose(t.no))}>{t.counts.loaded ? `Close · ${t.counts.loaded} not scanned go missing` : 'Close transfer'}</Button>
  ) : null
  return (
    <Modal side title={`${t.no} · ${lhLane(t)}`} onClose={onClose} footer={footer}>
      <KV rows={[
        ['Status', <Badge tone={LH_TONE[t.status]}>{LH_WORD[t.status] || t.status}</Badge>],
        ['Vehicle', <span className="font-mono">{t.vehicleNo || '—'}</span>],
        ['Driver', `${t.driverName || '—'}${t.driverPhoneMasked ? ` · ${t.driverPhoneMasked}` : ''}`],
        ['Seal', t.seal ? <><span className="font-mono">{t.seal}</span>{t.sealOk === false ? <span className="font-semibold text-accent"> · mismatch at arrival</span> : t.sealOk ? ' · matched at arrival' : ''}</> : t.sealSet ? 'Read it on the vehicle at arrival' : '—'],
        ['Dispatched', t.dispatchedAt ? fT(t.dispatchedAt) : '—'],
        ['Arrived', t.arrivedAt ? fT(t.arrivedAt) : '—'],
      ]} />
      {!readOnly && (loading || receiving) && (
        <div className="my-3">
          <Field label={loading ? 'Scan LR / AWB to load' : 'Scan LR / AWB to receive'}>
            <input ref={ref} className={inputCls} value={v} autoFocus onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && doScan()} placeholder="EZLRNO… or tracking no." />
          </Field>
          {receiving && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={dmg} onChange={(e) => setDmg(e.target.checked)} /> Damaged</label>}
          {fb && <p role={fb.ok ? 'status' : 'alert'} className={`mt-1 text-sm font-semibold ${fb.ok ? 'text-ok' : 'text-accent'}`}>{fb.msg}</p>}
        </div>
      )}
      {!readOnly && loading && (
        <div className="my-3 grid gap-x-3 sm:grid-cols-2">
          <Field label="Vehicle number"><input className={inputCls} value={f.vehicleNo} onChange={set('vehicleNo')} placeholder="KA01AB1234" /></Field>
          <Field label="Seal number"><input className={inputCls} value={f.sealNo} onChange={set('sealNo')} /></Field>
          <Field label="Driver name"><input className={inputCls} value={f.driverName} onChange={set('driverName')} /></Field>
          <Field label="Driver mobile"><input className={inputCls} value={f.driverPhone} onChange={set('driverPhone')} inputMode="numeric" maxLength={10} /></Field>
        </div>
      )}
      {!readOnly && t.status === 'dispatched' && t.atTo && <Field label="Seal on the vehicle"><input className={inputCls} value={f.seal} onChange={set('seal')} autoFocus /></Field>}
      <h4 className="mb-1 mt-3 text-sm font-bold">{plural(items.length, 'shipment')}</h4>
      {items.length ? (
        <HT cols={['LR / AWB', 'Consignee', 'Status', '']}>
          {items.map((i) => (
            <tr key={i.orderId}>
              <Td><AwbLink o={{ id: i.orderId, awb: i.awb }} /><br /><small className="font-mono text-muted">{i.orderId}</small></Td>
              <Td>{i.consignee || '—'}<br /><small className="text-muted">{i.city}</small></Td>
              <Td className={i.status === 'missing' ? 'font-semibold text-accent' : ''}>{IT_WORD[i.status] || i.status}{i.note ? <><br /><small className="text-muted">{i.note}</small></> : ''}</Td>
              <Td>{!readOnly && loading && i.status === 'loaded' && <LinkBtn onClick={() => takeOff(i.orderId)}>Take off</LinkBtn>}</Td>
            </tr>
          ))}
        </HT>
      ) : <Empty>Nothing loaded yet</Empty>}
    </Modal>
  )
}

/* ───────────────────────── Outbound ───────────────────────── */
// every warehouse in scope (its Outbound dispatch board) and the riders out; departing is done in Dispatch execution,
// with its checks (vehicle seal, odometer, gate approval)
const WH_MAX = 10
const getOutbound = async () => {
  const first = await outboundApi.board()
  const ids = first.warehouses.map((w) => w.id).slice(0, WH_MAX)
  const boards = await Promise.all(ids.map((id) => (id === first.warehouseId ? first : outboundApi.board(id))))
  const sh = await lastMileApi.sheets({ status: 'open', pageSize: 1 })
  return { boards: boards.filter((b) => b.warehouse), ridersOut: sh.total ?? sh.rows.length }
}

export function LiveOutbound({ readOnly }) {
  const nav = useNavigate()
  const { data, err, load } = useLoad(getOutbound)
  if (!data) return <Waiting title="Outbound" err={err} load={load} />
  const planned = data.boards.flatMap((b) => b.trips.map((t) => ({ ...t, w: b.warehouse })))
  const waiting = data.boards.flatMap((b) => b.bags.filter((x) => x.waiting).map((x) => ({ ...x, w: b.warehouse })))
  const toBag = data.boards.reduce((a, b) => a + b.pending.reduce((s, l) => s + l.n, 0), 0)
  const go = (t) => nav(`/outbound-dispatch/dispatch-execution?trip=${encodeURIComponent(t.no)}`)
  const loadOk = (t) => !t.cap || t.wt <= t.cap

  return (
    <>
      <PageHead title="Outbound" sub="Everything leaving: shipments to bag, bags waiting for a vehicle, trips ready to depart and riders out." />
      <Card title="Load validation before dispatch">
        <Sub>A trip is dispatched only when its load fits the vehicle and the warehouse handover is confirmed.</Sub>
        <HT cols={['Trip', 'Vehicle', 'Bags#', 'Load', 'Handover', 'Verdict', '']}>
          {planned.map((t) => {
            const ok = loadOk(t)
            return (
              <tr key={t.no} className={ok ? '' : '[&>td]:bg-[#fde8ea]'}>
                <Td className="font-mono">{t.no}<br /><small className="font-sans text-muted">{hubLabel(t.hub)}</small></Td>
                <Td>{t.veh}<br /><small className="text-muted">{t.vt}{t.cap ? ` · ${t.cap.toLocaleString('en-IN')} kg` : ''}</small></Td>
                <Td num>{t.bags.length}</Td>
                <Td className="min-w-[130px]">{t.cap ? <UBar u={Math.round((t.wt / t.cap) * 100)} /> : null}<small>{t.wt} kg</small></Td>
                <Td>{t.ready ? <Badge tone="g">Confirmed</Badge> : <Badge tone="y">Pending</Badge>}</Td>
                <Td>{!ok ? <span className="font-semibold text-accent">Overloaded · re-plan</span> : t.ready ? <span className="font-semibold text-ok">Cleared to dispatch</span> : 'Waiting for handover'}</Td>
                <Td>{!readOnly && ok && (t.ready ? <Button small variant="yellow" onClick={() => go(t)}>Dispatch</Button> : <Button small onClick={() => nav(`/hub-operations/warehouse-handover?trip=${encodeURIComponent(t.no)}`)}>Handover</Button>)}</Td>
              </tr>
            )
          })}
        </HT>
      </Card>
      <Kpis
        items={[
          { v: toBag, l: 'To bag', to: '/outbound-dispatch/outbound-overview' },
          { v: waiting.length, l: 'Bags without vehicle', to: '/transport-management/line-haul-and-feeder-trips' },
          { v: planned.length, l: 'Trips to depart', to: '/transport-management/line-haul-and-feeder-trips' },
          { v: data.ridersOut, l: 'Riders out', to: '/lastmile-dispatch/riders-on-run' },
        ]}
      />
      <Grid>
        <Card title="Trips ready to depart">
          <HT cols={['Trip', 'Lane', 'Vehicle', 'Bags#', '']}>
            {planned.map((t) => <tr key={t.no}><Td className="font-mono">{t.no}</Td><Td>{t.w.code || t.w.name} → {t.hub?.name || '—'}</Td><Td className="font-mono">{t.veh}</Td><Td num>{t.bags.length}</Td><Td>{!readOnly && <Button small variant="primary" onClick={() => go(t)}>Depart</Button>}</Td></tr>)}
          </HT>
        </Card>
        <Card title="Bags waiting for a vehicle">
          <HT cols={['Bag / manifest', 'From', 'To', 'Shipments#']}>
            {waiting.map((m) => <tr key={m.no}><Td className="font-mono">{m.manifestNo || m.no}<br /><small className="text-muted">{m.seal}</small></Td><Td>{m.w.code || m.w.name}</Td><Td>{hubLabel(m.hub)}</Td><Td num>{m.n}</Td></tr>)}
          </HT>
        </Card>
      </Grid>
    </>
  )
}

/* ───────────────────────── Hub dashboard / Hub capacity ───────────────────────── */
// Every facility in scope with its counts (server: delivery stations = hubs, fulfilment centres = WMS warehouses).
const getOverview = () => hubOpsApi.overview()
const facsOf = (d) => [...d.fcs, ...d.stations]
// the reference's handling capacity per kind (shipments a facility works at once)
const HCAP = { ds: 40, fc: 120 }
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0)
// Artifact BUS6 sub-line; the businesses that have shipments in the network today
const DESC = { biz: 'B2B and enterprise', exp: 'E-commerce', one: 'D2C courier', now: 'Hyperlocal minutes delivery', ful: 'Stock transfers', spc: 'Specialised services' }
const LIVE_BIZ = ['biz', 'exp', 'one']

export function LiveHubDashboard() {
  const { data, err, load } = useLoad(getOverview)
  const [sel, setSel] = useState(() => sessionStorage.getItem(FAC_KEY) || '')
  if (!data) return <Waiting title="Hub dashboard" err={err} load={load} />
  const facs = facsOf(data)
  const f = facs.find((x) => x.key === sel) || data.stations.find((x) => x.stats.in + x.stats.sort + x.stats.stg + x.stats.out > 0) || facs[0]
  if (!f) return <><PageHead title="Hub dashboard" /><Empty>Nothing to show in this scope</Empty></>
  const pickF = (v) => { sessionStorage.setItem(FAC_KEY, v); setSel(v) }
  const s = f.stats
  const tiles = [['Inbound', s.in, 'inbound-and-outbound-scanning'], ['Sorting', s.sort, 'sorting'], ['Staged', s.stg, 'staging'], ['Outbound', s.out, 'outbound'], ['Returns', s.ret, 'returns'], ['Discrepancies', s.dis, 'hub-discrepancies', s.dis > 0]]
  // secure zone and cold chain come from Hub master, which is not kept for live hubs yet
  const zones = [
    ['Inbound', 'Receiving', s.in, 'inbound-and-outbound-scanning'],
    ['Sorting', 'Zone A–D', s.sort, 'sorting'],
    ['Staging', 'Dispatch ready', s.stg, 'staging'],
    ['Returns', 'Reverse flow', s.ret, 'returns'],
    ['Secure zone', 'Not at this hub', '—', '/specialized-services/service-catalogue'],
    ['Cold chain', 'Not at this hub', '—', '/specialized-services/service-catalogue'],
  ]
  const to = (x) => (x.startsWith('/') ? x : `/hub-operations/${x}`)
  const act = s.in + s.sort + s.stg + s.out
  const bars = [
    ['Handling capacity', Math.min(100, pct(act, HCAP[f.kind]))],
    ['Staging utilisation', Math.min(100, pct(s.stg, (f.kind === 'ds' ? CAPS.stn.stage : CAPS.fc.stage) * 1.5))],
    ['Dock occupancy', pct(Math.min(f.docks, f.busyDocks), f.docks)],
    ['Crew availability', f.crew ? pct(f.crew.present, f.crew.total) : null],
  ]
  const head = [f.code, HCAT[f.kind], f.hours].filter(Boolean).join(' · ')
  return (
    <>
      <PageHead title={f.name} sub={`${head} · shared facility for every Delivez business, with each business’s own handling rules.`} actions={<select aria-label="Hub" className={selCls} value={f.key} onChange={(e) => pickF(e.target.value)}>{facs.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</select>} />
      <div className="mb-3.5 rounded-[10px] bg-[#111214] p-4 text-[#f1f1ee]">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {tiles.map(([l, v, p, red]) => (
            <Link key={l} to={to(p)} className="grid gap-1 rounded-lg bg-[#222327] px-3 py-2.5">
              <small className="text-[#c9c9c3]">{l}</small>
              <b className={`text-xl ${red ? 'text-[#ff6b6b]' : 'text-brand'}`}>{fmtN(v)}</b>
            </Link>
          ))}
        </div>
        <div className="my-2.5 rounded-lg bg-[#222327] p-3">
          <h3 className="mb-2.5 text-sm font-bold">Facility layout</h3>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {zones.map(([t, sub, n, p]) => {
              const on = typeof n === 'number' && n > 0
              return (
                <Link key={t} to={to(p)} className={`grid gap-0.5 rounded-lg border-[1.5px] px-2.5 py-3.5 text-center ${on ? 'border-[#d4a514] bg-[#3d3620] text-brand' : 'border-[#55565c] bg-[#2a2b30] text-[#9a9a94]'}`}>
                  <b className="text-lg">{t}</b>
                  <small className={on ? 'text-[#d8d8d0]' : ''}>{sub}</small>
                  <span className="font-bold text-[#f1f1ee]">{n}</span>
                </Link>
              )
            })}
            <Link to={to('outbound')} className={`col-span-full grid gap-0.5 rounded-lg border-[1.5px] px-2.5 py-3.5 text-center ${s.out ? 'border-[#d4a514] bg-[#3d3620] text-brand' : 'border-[#55565c] bg-[#2a2b30] text-[#9a9a94]'}`}>
              <b className="text-lg">Outbound docks</b>
              <small className={s.out ? 'text-[#d8d8d0]' : ''}>{f.docks} docks · {s.out} shipments going out</small>
            </Link>
          </div>
        </div>
        <div className="grid gap-2">
          {bars.map(([l, v]) => (
            <div key={l} className="grid grid-cols-[1fr_auto] gap-1 text-[13px]">
              <span>{l}</span><b>{v == null ? '—' : `${v}%`}</b>
              <i className="col-span-2 h-1.5 overflow-hidden rounded-[3px] bg-[#2f3036]"><em className="block h-full bg-brand" style={{ width: `${v || 0}%` }} /></i>
            </div>
          ))}
        </div>
      </div>
      <Card title="Businesses served here">
        <Sub>One shared facility: the same docks, crew and scanners handle every business, while sorting, documents and custody follow each business’s own rules. Change the businesses served in Hub master.</Sub>
        <Table cols={['Business', 'Shipments here#', 'Handling rules', 'Status']}>
          {BUS6.map(([b, n]) => {
            const on = LIVE_BIZ.includes(b)
            return (
              <tr key={b}>
                <Td><b>{n}</b><br /><small className="text-muted">{DESC[b]}</small></Td>
                <Td num>{on ? fmtN(f.biz[b] || 0) : '—'}</Td>
                <Td><small>{BRULE[b]}</small></Td>
                <Td><Badge tone={on ? 'g' : 'n'}>{on ? 'Served' : 'Not served'}</Badge></Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}

function CapRow({ n, k, store, cs, stage, cst, crew, veh }) {
  return (
    <tr>
      <Td><b>{n}</b><br /><small className="font-mono text-muted">{k}</small></Td>
      <Td className="min-w-[120px]"><UBar u={pct(store, cs)} /><small>{store} / {cs}</small></Td>
      <Td className="min-w-[120px]"><UBar u={pct(stage, cst)} /><small>{stage} / {cst}</small></Td>
      <Td>{crew ? `${crew.present} of ${crew.total} present` : '—'}</Td>
      <Td>{veh ? `${veh.free} of ${veh.total} free` : '—'}</Td>
    </tr>
  )
}

export function LiveHubCapacity() {
  const { data, err, load } = useLoad(getOverview)
  const sub = 'Storage, staging, crew and vehicle availability at every facility in scope.'
  if (!data) return <><PageHead title="Hub capacity" sub={sub} /><Card><p className="text-[14.5px] text-muted">{err ? <>{err} <LinkBtn onClick={load}>Try again</LinkBtn></> : 'Loading…'}</p></Card></>
  return (
    <>
      <PageHead title="Hub capacity" sub={sub} />
      <Card title="Delivery stations">
        <HT cols={['Station', 'Storage', 'Sorting bays', 'Crew', 'Vehicles']}>
          {data.stations.map((h) => (
            // sorting bays: the bays the waiting shipments sit on (B01–B12 by PIN code, as on Sorting)
            <CapRow key={h.key} n={h.name} k={h.code || `#${h.id}`} store={h.storage.used} cs={h.storage.cap || CAPS.stn.store} stage={new Set(h.pins.map(bayOf)).size} cst={CAPS.stn.stage} crew={h.crew} veh={h.vehicles} />
          ))}
        </HT>
      </Card>
      <Card title="Fulfilment centres">
        <Sub>FC storage includes inventory held in WMS.</Sub>
        <HT cols={['FC', 'Storage', 'Staging zones', 'Dock crew', 'Trucks']}>
          {data.fcs.map((w) => (
            <CapRow key={w.key} n={w.name} k={w.code || `#${w.id}`} store={w.storage.used} cs={w.storage.cap || CAPS.fc.store} stage={w.zones} cst={CAPS.fc.stage} crew={w.crew} veh={w.vehicles} />
          ))}
        </HT>
      </Card>
    </>
  )
}

/* ───────────────────────── Inbound and outbound scanning ───────────────────────── */
// Inbound: the hub's trips being received (Hub receiving steps). Outbound: the warehouse's WMS trips being loaded.
const scPanel = 'rounded-[10px] bg-[#16171a] p-4 text-[#f1f1ee]'
const scin = 'mb-2 w-full rounded-full border-2 border-[#4a4b52] bg-[#0f1012] px-[18px] py-3.5 text-xl text-white outline-none focus:border-brand'
const scDark = 'min-h-10 rounded-lg border border-[#3a3b40] bg-[#222327] px-2.5 text-white'
const SC_KEYS = <p className="mt-3 text-[13px] text-[#b9b9b2]"><kbd>Enter</kbd> scan · <kbd>F2</kbd> mark last item damaged · <kbd>F8</kbd> close · <kbd>Esc</kbd> clear field · works with USB and Bluetooth barcode scanners</p>
function ScCounters({ items }) {
  return (
    <div className="my-3.5 grid grid-cols-3 gap-2.5">
      {items.map(([v, l, c]) => <div key={l}><b className={`block text-[28px] ${c}`}>{v}</b><small className="text-[#b9b9b2]">{l}</small></div>)}
    </div>
  )
}
function ScRow({ code, sub, state, tone }) {
  const c = { g: ['bg-[#43d18f]', 'text-[#43d18f]'], d: ['bg-brand', 'text-brand'], r: ['bg-[#ff6b6b]', 'text-[#ff6b6b]'] }[tone] ?? ['bg-[#777]', 'text-[#b9b9b2]']
  return (
    <div className="grid grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-x-2.5 py-1.5">
      <i className={`row-span-2 size-3 rounded-full ${c[0]}`} />
      <span className="font-mono text-[15px]">{code}</span>
      <em className={`row-span-2 text-[13px] not-italic ${c[1]}`}>{state}</em>
      <small className="text-[#b9b9b2]">{sub}</small>
    </div>
  )
}
const ScMsg = ({ err, last }) => (err ? <p className="mt-2 rounded-lg bg-[#4a1518] px-3 py-2.5 font-bold text-[#ffd5d5]">{err}</p> : last ? <p className="mt-2 font-bold text-[#43d18f]">✓ {last}</p> : null)
const SndBox = ({ S, set }) => <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={S.snd} onChange={(e) => set({ snd: e.target.checked })} />Sound</label>

export function LiveScanning({ readOnly }) {
  const { data: facs, err: fErr, load: fLoad } = useLoad(getFacs)
  const [sel, setSel] = useState(() => sessionStorage.getItem(FAC_KEY) || '')
  const S = HUB_UI.scn
  const set = (p) => { Object.assign(S, p); bump() }
  const head = (actions) => <PageHead title="Inbound and outbound scanning" sub="Large fields, keyboard shortcuts, scanner support, audible confirmation and clear errors for high-volume docks." actions={actions} />
  const seg = <Segment value={S.tab} onChange={(tab) => set({ tab, err: '', last: null })} items={[['in', 'Inbound receiving'], ['out', 'Outbound loading']]} />
  if (!facs) return <>{head()}{seg}<Card><p className="text-[14.5px] text-muted">{fErr ? <>{fErr} <LinkBtn onClick={fLoad}>Try again</LinkBtn></> : 'Loading…'}</p></Card></>
  const want = S.tab === 'in' ? 'ds' : 'fc'
  const f = facs.find((x) => x.key === sel) || facs.find((x) => x.kind === want) || facs[0]
  const pickF = (v) => { sessionStorage.setItem(FAC_KEY, v); setSel(v); set({ mf: '', trip: '', err: '', last: null }) }
  const picker = f && <select aria-label="Hub" className={selCls} value={f.key} onChange={(e) => pickF(e.target.value)}>{facs.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</select>
  let body
  if (S.tab === 'in') body = f?.kind === 'ds' ? <InScan key={f.key} f={f} S={S} set={set} readOnly={readOnly} /> : <Empty>No bags arriving at this hub. Choose a delivery station or gateway hub.</Empty>
  else body = f?.kind === 'fc' ? <OutScan key={f.key} f={f} S={S} set={set} readOnly={readOnly} /> : <Empty>No trips waiting to load at this hub. Choose a fulfilment centre or gateway hub.</Empty>
  return <>{head(picker)}{seg}{body}</>
}

function useKeys(handler) {
  const h = useRef(handler)
  h.current = handler
  useEffect(() => {
    const key = (e) => h.current(e)
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])
}

function InScan({ f, S, set, readOnly }) {
  const toast = useToast()
  const ref = useRef(null)
  const run = useRef(once()).current
  const [v, setV] = useState('')
  const lastCode = useRef('')
  const getTrips = useCallback(async () => {
    const [a, b] = await Promise.all([receivingApi.list({ view: 'receiving', pageSize: 100 }), receivingApi.list({ view: 'to_receive', pageSize: 100 })])
    return [...a.rows, ...b.rows].filter((t) => t.hub.id === f.id)
  }, [f.id])
  const { data: trips, err, load } = useLoad(getTrips)
  const t = trips?.find((x) => x.dispatchNo === S.mf) ?? trips?.[0]
  const getDet = useCallback(() => (t ? receivingApi.get(t.dispatchNo, f.id) : Promise.resolve(null)), [t?.dispatchNo, f.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const { data: d0, err: dErr, load: reload } = useLoad(getDet)
  // the detail shown is the selected trip's: after switching manifest the last trip's stays off screen
  const d = d0 && t && d0.dispatchNo === t.dispatchNo && String(d0.hub?.id) === String(f.id) ? d0 : null
  const feedback = (ok, msg) => { if (S.snd) beep(ok); set({ err: ok ? '' : msg, last: ok ? msg : null }) }
  const rec = d?.receipt
  const open = rec?.status === 'open'
  const P = d?.shipments || []
  const pend = P.filter((s) => s.state === 'pending')

  // a scanner sends the next code at once: the field clears at once and every code is queued, in order
  const scanQ = useScanQueue()
  scanQ.scan = async (code, at = { no: t.dispatchNo, hub: f.id }) => {
    if (readOnly || !open) return
    try {
      const r = await receivingApi.shipment(at.no, at.hub, { code })
      lastCode.current = r.awb || r.orderId
      feedback(true, `${r.awb || r.orderId} received`)
      await reload()
    } catch (e) { feedback(false, e.message) }
    ref.current?.focus()
  }
  scanQ.onError = (e) => feedback(false, e.message)
  const doScan = () => {
    const code = v.trim()
    if (!code || readOnly || !open) return
    setV('')
    scanQ.push(code, { no: t.dispatchNo, hub: f.id })
  }
  const markLastDamaged = () => run(async () => {
    await scanQ.idle()
    if (!lastCode.current || !open) return
    try {
      await receivingApi.damaged(t.dispatchNo, f.id, { code: lastCode.current })
      if (S.snd) beep(false)
      set({ err: '', last: `${lastCode.current} marked damaged` })
      await reload()
    } catch (e) { feedback(false, e.message) }
  })
  const closeIt = (confirm) => run(async () => {
    await scanQ.idle()
    try {
      const r = await receivingApi.close(t.dispatchNo, f.id, { confirm })
      if (S.snd) beep(true)
      toast(confirm ? `${r.markedMissing ?? pend.length} marked missing` : r.counts.missing ? `Receiving closed, ${r.counts.missing} missing` : 'Receiving closed, all received')
      set({ err: '', last: null })
      await reload()
      load()
    } catch (e) { if (S.snd) beep(false); toast(e.message, true) }
  })
  useKeys((e) => {
    if (readOnly || !open) return
    if (e.key === 'F2') { e.preventDefault(); markLastDamaged() }
    else if (e.key === 'F8') { e.preventDefault(); if (!pend.length) closeIt(false); else if (S.snd) beep(false) }
    else if (e.key === 'Escape' && e.target === ref.current) { setV(''); set({ err: '', last: null }) }
  })

  if (!trips) return <Card><p className="text-[14.5px] text-muted">{err ? <>{err} <LinkBtn onClick={load}>Try again</LinkBtn></> : 'Loading…'}</p></Card>
  if (!t) return <Empty>No bags arriving at this hub. Choose a delivery station or gateway hub.</Empty>
  const scanned = P.filter((s) => s.state !== 'pending' && s.state !== 'missing')
  return (
    <div className={scPanel}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h3 className="font-display text-xl font-bold">Inbound receiving</h3><small className="text-[#b9b9b2]">Trip {t.dispatchNo} · {plural(t.bags, 'bag')} · {f.name}</small></div>
        <div className="flex items-center gap-3">
          <select aria-label="Manifest" className={scDark} value={t.dispatchNo} onChange={(e) => set({ mf: e.target.value, err: '', last: null })}>{trips.map((y) => <option key={y.dispatchNo} value={y.dispatchNo}>{y.dispatchNo} · {plural(y.bags, 'bag')}</option>)}</select>
          <SndBox S={S} set={set} />
        </div>
      </div>
      {!d ? <p className="mt-3 text-[#b9b9b2]">{dErr ? <>{dErr} <LinkBtn onClick={reload}>Try again</LinkBtn></> : 'Loading…'}</p> : !rec ? (
        <p className="mt-3 rounded-lg bg-[#4a1518] px-3 py-2.5 font-bold text-[#ffd5d5]">Record the vehicle arrival first. <Link className="underline" to="/hub-operations/inbound-receiving">Inbound receiving</Link></p>
      ) : (
        <>
          <ScCounters items={[[P.length, 'Expected', ''], [scanned.length, 'Scanned', 'text-[#43d18f]'], [pend.length, 'Pending', 'text-brand']]} />
          <div className="mb-3 h-2 overflow-hidden rounded bg-[#3a3b40]"><i className="block h-full bg-[#43d18f]" style={{ width: `${(scanned.length / Math.max(1, P.length)) * 100}%` }} /></div>
          {!open ? (
            <p className="font-bold text-[#43d18f]">Receiving closed {fT(rec.closedAt)} · {rec.received} received{rec.missing ? `, ${rec.missing} missing` : ''}</p>
          ) : !readOnly && (
            <>
              <input ref={ref} autoFocus className={`${scin} ${S.err ? 'border-[#ff6b6b]' : ''}`} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && doScan()} placeholder={`Scan or type a package barcode, e.g. ${(pend[0] || P[0])?.awb || (pend[0] || P[0])?.orderId || ''}`} aria-label="Package barcode" />
              <Button className="min-h-[46px] w-full !rounded-full text-base" onClick={doScan}>Scan package</Button>
            </>
          )}
          {open && <ScMsg err={S.err} last={S.last} />}
          <h4 className="mb-1 mt-4 font-bold">Ready to scan</h4>
          <div className="grid max-h-[360px] gap-0.5 overflow-auto">
            {P.map((s) => {
              const dm = s.condition === 'damaged'
              const ok = s.state !== 'pending' && s.state !== 'missing'
              return <ScRow key={s.orderId} code={s.awb || s.orderId} sub={`${s.payment}${s.bagNo ? ` · ${s.bagNo}` : ''}`} state={dm ? 'Damaged' : ok ? 'Received' : s.state === 'missing' ? 'Missing' : 'Awaiting scan'} tone={dm ? 'd' : ok ? 'g' : s.state === 'missing' ? 'r' : ''} />
            })}
          </div>
          {open && !readOnly && (pend.length ? (
            <>
              <p className="mt-3 border-t border-[#3a3b40] pt-3 text-brand">Receiving closure blocked until all required packages are reconciled</p>
              <div className="mt-2 flex gap-2"><Button small onClick={() => closeIt(true)}>Mark {pend.length} pending as missing</Button><Button small onClick={() => { set({ err: '', last: null }); reload() }}>Reset</Button></div>
            </>
          ) : (
            <div className="mt-3 flex gap-2"><Button variant="yellow" onClick={() => closeIt(false)}>Close receiving (F8)</Button><Button onClick={() => { set({ err: '', last: null }); reload() }}>Reset</Button></div>
          ))}
        </>
      )}
      {SC_KEYS}
    </div>
  )
}

function OutScan({ f, S, set, readOnly }) {
  const toast = useToast()
  const nav = useNavigate()
  const ref = useRef(null)
  const run = useRef(once()).current
  const [v, setV] = useState('')
  const [drv, setDrv] = useState('')
  const getBoard = useCallback(() => hubOpsApi.loading(f.id), [f.id])
  const { data, err, load } = useLoad(getBoard)
  const feedback = (ok, msg) => { if (S.snd) beep(ok); set({ err: ok ? '' : msg, last: ok ? msg : null }) }
  const ts = data?.trips || []
  const t = ts.find((x) => x.no === S.trip) ?? ts[0]
  const allOk = !!t && t.checks.every((c) => c[1])
  // a scanner sends the next code at once: the field clears at once and every code is queued, in order
  const scanQ = useScanQueue()
  scanQ.scan = async (code, no = t?.no) => {
    if (readOnly || !no) return
    // a scan WMS refuses (bag of another trip, package inside a bag, already loaded) comes back as { refused }: an error
    try { const r = await hubOpsApi.loadScan(no, code); if (r?.refused) feedback(false, r.refused.message || `${code} refused`); else feedback(true, r.message) } catch (e) { feedback(false, e.message) }
    await load()
    ref.current?.focus()
  }
  scanQ.onError = (e) => feedback(false, e.message)
  const doScan = () => {
    const code = v.trim()
    if (!code || readOnly || !t) return
    setV('')
    scanQ.push(code, t.no)
  }
  const custody = (on) => run(async () => {
    if (!on) return
    await scanQ.idle()
    try { await hubOpsApi.custody(t.no, drv); await load() } catch (e) { if (S.snd) beep(false); toast(e.message, true) }
  })
  const depart = () => run(async () => {
    await scanQ.idle()
    if (!allOk) { if (S.snd) beep(false); return toast('Departure blocked', true) }
    try {
      await hubOpsApi.approve(t.no)
      if (S.snd) beep(true)
      set({ trip: '' })
      toast(`${t.no} approved`)
      nav(`/outbound-dispatch/dispatch-execution?trip=${encodeURIComponent(t.no)}`)
    } catch (e) { if (S.snd) beep(false); toast(e.message, true) }
  })
  useKeys((e) => {
    if (readOnly) return
    if (e.key === 'F8') { e.preventDefault(); if (t && allOk) depart(); else if (S.snd) beep(false) }
    else if (e.key === 'Escape' && e.target === ref.current) { setV(''); set({ err: '', last: null }) }
  })
  if (!data) return <Card><p className="text-[14.5px] text-muted">{err ? <>{err} <LinkBtn onClick={load}>Try again</LinkBtn></> : 'Loading…'}</p></Card>
  if (!t) return <Empty>No trips waiting to load at this hub. Choose a fulfilment centre or gateway hub.</Empty>
  const dest = t.hubs.map((h) => h.name).join(', ') || '—'
  return (
    <div className={scPanel}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h3 className="font-display text-xl font-bold">Outbound loading</h3><small className="text-[#b9b9b2]">Trip {t.no} · {t.veh} · {t.drv}</small></div>
        <div className="flex items-center gap-3">
          <select aria-label="Trip" className={scDark} value={t.no} onChange={(e) => set({ trip: e.target.value, err: '', last: null })}>{ts.map((y) => <option key={y.no} value={y.no}>{y.no} · {y.hubs.map((h) => h.name).join(', ') || '—'}</option>)}</select>
          <SndBox S={S} set={set} />
        </div>
      </div>
      <ScCounters items={[[t.bags.length, 'Bags', ''], [t.bags.filter((b) => b.loaded).length, 'Scanned', 'text-[#43d18f]'], [t.bags.filter((b) => b.sealChecked).length, 'Seals checked', 'text-brand']]} />
      {!readOnly && (
        <>
          <input ref={ref} autoFocus className={`${scin} ${S.err ? 'border-[#ff6b6b]' : ''}`} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && doScan()} placeholder={`Scan bag ID (e.g. ${t.bags[0]?.no ?? 'BG3101'}) or bag seal (e.g. ${t.bags[0]?.seal ?? ''})`} aria-label="Bag or seal barcode" />
          <Button className="min-h-[46px] w-full !rounded-full text-base" onClick={doScan}>Scan</Button>
        </>
      )}
      <ScMsg err={S.err} last={S.last} />
      <div className="mt-3 grid gap-0.5">
        {t.bags.map((b) => <ScRow key={b.no} code={b.no} sub={`${b.hub?.name || dest} · ${b.kg} kg · seal ${b.seal || '—'}`} state={b.loaded && b.sealChecked ? 'Loaded and sealed' : b.loaded ? 'Seal not checked' : b.sealChecked ? 'Bag not scanned' : 'Awaiting scan'} tone={b.loaded && b.sealChecked ? 'g' : b.loaded || b.sealChecked ? 'd' : ''} />)}
        {t.loose.map((p) => <ScRow key={p.code} code={p.code} sub={dest} state={p.loaded ? 'Loaded and sealed' : 'Awaiting scan'} tone={p.loaded ? 'g' : ''} />)}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm text-[#b9b9b2]">Driver crew ID<input className={scDark} disabled={readOnly || !!t.custody} placeholder={t.crewHint ? `e.g. ${t.crewHint}` : ''} value={t.custody ? '' : drv} onChange={(e) => setDrv(e.target.value)} /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={readOnly || !!t.custody} checked={!!t.custody} onChange={(e) => custody(e.target.checked)} />Driver accepts custody of the sealed load</label>
      </div>
      <ul className="my-3 grid gap-1 text-sm">
        {t.checks.map(([l, ok, dd]) => <li key={l}><b className={ok ? 'text-[#43d18f]' : 'text-[#ff6b6b]'}>{ok ? '✓' : '✕'} {l}</b> <small className="text-[#b9b9b2]">{dd}</small></li>)}
      </ul>
      {allOk ? !readOnly && <Button variant="yellow" onClick={depart}>Approve departure (F8)</Button> : <p className="text-brand">Departure blocked until every check passes</p>}
      {SC_KEYS}
    </div>
  )
}

/* ───────────────────────── WMS–DMS handover ───────────────────────── */
// The trip's packages (WMS), the scan reconciliation on this device until the warehouse releases it, then custody.
const HOV_FLOW = [['Delivez OMS — Confirmed order', 1], ['Delivez WMS — Pick, pack and quality check', 0], ['WMS staging and package details', 0], ['DMS handover — Scan and reconcile', 1], ['DMS dispatch — Assign and execute', 1], ['POD → OMS / Vault / WMS where applicable', 0]]
const hovTick = (ok) => <Badge tone={ok ? 'g' : 'r'}>{ok ? '✓' : '✗'}</Badge>
const hovKey = (no) => `dms_hov_${no}`
const hovGet = (no) => { try { return { sc: [], unx: [], op: '', ...JSON.parse(sessionStorage.getItem(hovKey(no)) || '{}') } } catch { return { sc: [], unx: [], op: '' } } }
const hovPut = (no, x) => sessionStorage.setItem(hovKey(no), JSON.stringify(x))
const HOV_WH = 'dms_hov_wh'

export function LiveWarehouseHandover({ readOnly }) {
  const toast = useToast()
  const nav = useNavigate()
  const run = useRef(once()).current
  const [params] = useSearchParams()
  const qTrip = params.get('trip') || ''
  const [sel, setSel] = useState(qTrip)
  const [seenQ, setSeenQ] = useState(qTrip)
  if (qTrip !== seenQ) { setSeenQ(qTrip); if (qTrip) setSel(qTrip) }
  const [wh, setWh] = useState(() => sessionStorage.getItem(HOV_WH) || '')
  const [code, setCode] = useState('')
  const [disc, setDisc] = useState({ ty: 'Quantity', p: '', n: '' })
  const [, setTick] = useState(0)
  const getList = useCallback(() => hubOpsApi.handovers(wh || undefined), [wh])
  const { data: list, err, load } = useLoad(getList)
  const trips = list?.trips || []
  const no = trips.find((x) => x.no === sel)?.no || (sel && sel === qTrip ? sel : '') || trips.find((x) => !x.done)?.no || trips[0]?.no || ''
  const getDet = useCallback(() => (no ? hubOpsApi.handover(no) : Promise.resolve(null)), [no])
  const { data: t, err: dErr, load: reload } = useLoad(getDet)

  const head = (
    <PageHead
      title="WMS–DMS handover"
      sub="The warehouse releases packages and DMS accepts physical custody. Inventory and product stock remain authoritative in WMS; DMS manages transport custody after handover."
      actions={list && (
        <div className="flex min-w-0 max-w-full flex-wrap gap-2">
          {list.warehouses.length > 1 && <select className={selCls} aria-label="Warehouse" value={list.warehouseId ?? ''} onChange={(e) => { sessionStorage.setItem(HOV_WH, e.target.value); setWh(e.target.value); setSel('') }}>{list.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>}
          {trips.length > 0 && <select className={selCls} value={no} onChange={(e) => setSel(e.target.value)} aria-label="Trip">{trips.map((x) => <option key={x.no} value={x.no}>{x.no} · {list.warehouses.find((w) => w.id === list.warehouseId)?.code || ''} → {x.hubs.map((h) => h.name).join(', ') || '—'}{x.done ? ' · done' : ''}</option>)}</select>}
        </div>
      )}
    />
  )
  const chain = (
    <div className="flex flex-wrap items-center gap-1.5 text-sm">
      {HOV_FLOW.map(([l, y], i) => (
        <span key={l} className="contents">
          {i > 0 && <i className="h-[3px] w-[18px] bg-[#c9a227]" />}
          <span className={`rounded-xl border-2 px-3 py-2 text-center ${y ? 'border-brand bg-[rgba(255,204,0,0.14)]' : 'border-[#999] bg-[#ecebe4]'}`}>{l}</span>
        </span>
      ))}
    </div>
  )
  if (!list) return <>{head}<Card><p className="text-[14.5px] text-muted">{err ? <>{err} <LinkBtn onClick={load}>Try again</LinkBtn></> : 'Loading…'}</p></Card></>
  if (!no) {
    return (
      <>
        {head}
        <Card title="Flow">{chain}</Card>
        <Card title="No trips waiting at a warehouse">
          {list.waitingBags ? (
            <>
              <p className="mb-2">{plural(list.waitingBags, 'sealed bag')} waiting for a vehicle.</p>
              {!readOnly && <Button variant="yellow" onClick={() => nav('/hub-operations/outbound')}>Plan a trip for the waiting bags</Button>}
            </>
          ) : <Empty>Nothing is staged for handover right now</Empty>}
        </Card>
      </>
    )
  }
  if (!t || t.no !== no) return <>{head}<Card><p className="text-[14.5px] text-muted">{dErr ? <>{dErr} <LinkBtn onClick={reload}>Try again</LinkBtn></> : 'Loading…'}</p></Card></>

  const x = hovGet(t.no)
  const save = (p) => { hovPut(t.no, { ...x, ...p }); setTick((n) => n + 1) }
  const Pk = t.packages
  const rel = t.released
  const done = !!t.accepted
  const ed = !done && !readOnly
  // after the release the server's count stands; before it, the scans on this device
  const isSc = (p) => (rel ? !rel.missing.includes(p.bc) && !p.blocked : x.sc.includes(p.bc))
  const sc = Pk.filter(isSc)
  const mi = Pk.filter((p) => !isSc(p))
  const unx = rel ? rel.unexpected : x.unx
  const os = [...new Map(Pk.map((p) => [p.orderId, p])).values()]

  const scan = () => {
    const v = code.trim().toUpperCase()
    if (!v || rel) return
    const p = Pk.find((y) => y.bc === v || y.packageNo.toUpperCase() === v)
    if (p && x.sc.includes(p.bc)) { beep(false); toast('Duplicate scan: already recorded', true) }
    else if (p) {
      if (p.blocked) { beep(false); setCode(''); return toast('Blocked by WMS inventory discrepancy', true) }
      save({ sc: [...x.sc, p.bc] })
      beep(true)
    } else {
      if (!x.unx.includes(v)) save({ unx: [...x.unx, v] })
      beep(false)
      toast('Unexpected package: not on this trip', true)
    }
    setCode('')
  }
  const scanAll = () => save({ sc: Pk.filter((p) => !p.blocked).map((p) => p.bc) })
  const recordDisc = () => run(async () => {
    try {
      await hubOpsApi.discrepancy(t.no, { type: disc.ty, code: disc.p || Pk[0]?.bc || '', note: disc.n.trim() })
      setDisc({ ty: 'Quantity', p: '', n: '' })
      await reload()
    } catch (e) { toast(e.message, true) }
  })
  const release = () => run(async () => {
    if (!x.op.trim()) return toast('Enter the warehouse operator first', true)
    try {
      await hubOpsApi.release(t.no, { operator: x.op.trim(), scanned: x.sc, unexpected: x.unx })
      toast('Released from warehouse')
      await reload()
    } catch (e) { toast(e.message, true) }
  })
  const accept = () => run(async () => {
    if (!rel) return toast('The warehouse must release first', true)
    try {
      await hubOpsApi.accept(t.no)
      sessionStorage.removeItem(hovKey(t.no))
      toast(`${t.no}: DMS has custody`)
      await Promise.all([reload(), load()])
    } catch (e) { toast(e.message, true) }
  })
  const step = (ok, label, sub, btn) => (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <b className={ok ? 'text-ok' : ''}>{ok ? '✓' : '○'} {label}</b> <small className="text-muted">{sub}</small>
      {btn}
    </li>
  )
  const six = (L) => <><span className="font-mono">{L.slice(0, 6).join(', ') || '—'}</span>{L.length > 6 ? ` +${L.length - 6}` : ''}</>

  return (
    <>
      {head}
      <Card title="Fulfilment to delivery flow">{chain}</Card>
      <Grid>
        <Card title="1 · Warehouse reference">
          <KV rows={[
            ['Warehouse ID', <><span className="font-mono">{t.warehouse.code || `#${t.warehouse.id}`}</span> · {t.warehouse.name}</>],
            ['Fulfilment IDs', six([...new Set(Pk.map((p) => p.packNo).filter(Boolean))])],
            ['OMS orders', six(os.map((p) => p.orderId))],
          ]} />
        </Card>
        <Card title="6 · Handover">
          <KV rows={[
            ['Warehouse operator', ed && !rel ? <input className={`${inputCls} !min-h-9`} value={x.op} onChange={(e) => save({ op: e.target.value })} placeholder="Name of WMS operator" aria-label="Warehouse operator" /> : rel?.by || x.op || '—'],
            ['Driver', <>{t.drv} <small className="font-mono">{t.crew}</small></>],
            ['Vehicle', <><span className="font-mono">{t.veh}</span> · {t.vt}</>],
            ['Timestamp', done ? fT(t.accepted.t) : 'Recorded on custody acceptance'],
          ]} />
        </Card>
      </Grid>
      <Card title="2 · Package information and 3 · Readiness">
        <Table cols={['Barcode', 'Shipment', 'Weight#', 'Dimensions', 'Package type', 'Picked', 'Packed', 'QC passed', 'Staged', 'Scanned']}>
          {Pk.map((p) => {
            const s = isSc(p)
            return (
              <tr key={p.bc} className={s ? '' : '[&>td]:bg-brand-soft'}>
                <Td className="font-mono">{p.bc}</Td>
                <Td><AwbLink o={{ id: p.orderId, awb: p.bc }} /></Td>
                <Td num>{p.wt} kg</Td>
                <Td>{p.dim}</Td>
                <Td>{p.ty}</Td>
                <Td>{hovTick(p.picked)}</Td>
                <Td>{hovTick(p.packed)}</Td>
                <Td>{hovTick(p.qc && !p.blocked)}</Td>
                <Td>{hovTick(p.staged)}</Td>
                <Td>{s ? <Badge tone="g">Yes</Badge> : '—'}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
      <Grid>
        <Card title="4 · Staging information">
          <KV rows={[
            ['Staging zones', t.staging.zones.join(', ') || '—'],
            ['Bins', t.staging.bins.slice(0, 6).join(', ') || '—'],
            ['Dock', t.staging.dock || '—'],
            ['Readiness time', t.staging.readyAt ? fT(t.staging.readyAt) : '—'],
          ]} />
        </Card>
        <Card title="5 · Scan reconciliation">
          <div className="grid grid-cols-4 gap-2 text-center">
            {[[Pk.length, 'Expected'], [sc.length, 'Scanned'], [mi.length, 'Missing', mi.length > 0], [unx.length, 'Unexpected', unx.length > 0]].map(([v, l, r]) => (
              <div key={l}><b className={`block text-2xl ${r ? 'text-accent' : ''}`}>{v}</b><small className="text-muted">{l}</small></div>
            ))}
          </div>
          {ed && !rel && (
            <div className="mt-2 flex flex-wrap gap-2">
              <input className={`${inputCls} min-w-[180px] flex-1`} placeholder="Scan or type a package barcode" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && scan()} aria-label="Package barcode" />
              <Button small variant="primary" onClick={scan}>Scan</Button>
              <Button small onClick={scanAll}>Scan all available</Button>
            </div>
          )}
          {unx.length > 0 && <p className="mt-2 text-[13.5px] text-accent">Unexpected: {unx.join(', ')}</p>}
          {mi.length > 0 && mi.length <= 8 && <p className="mt-2 text-[13.5px] text-muted">Missing: {mi.map((p) => p.bc).join(', ')}</p>}
        </Card>
      </Grid>
      <Grid>
        <Card title="7 · Discrepancies">
          {t.disc.length ? (
            <Table cols={['Type', 'Package', 'Note', 'By']}>
              {t.disc.map((d, i) => <tr key={i}><Td><Badge tone="r">{d.ty}</Badge></Td><Td className="font-mono">{d.p}</Td><Td>{d.n}</Td><Td>{d.by}<br /><small className="text-muted">{fT(d.t)}</small></Td></tr>)}
            </Table>
          ) : <p className="text-[13.5px] text-muted">No discrepancies recorded.</p>}
          {ed && (
            <>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <label className="flex flex-col gap-1 text-[13.5px] text-muted">Type<select className={inputCls} value={disc.ty} onChange={(e) => setDisc({ ...disc, ty: e.target.value })} aria-label="Discrepancy type">{['Quantity', 'Damage', 'Incorrect package'].map((d) => <option key={d}>{d}</option>)}</select></label>
                <label className="flex flex-col gap-1 text-[13.5px] text-muted">Package<select className={inputCls} value={disc.p || Pk[0]?.bc || ''} onChange={(e) => setDisc({ ...disc, p: e.target.value })} aria-label="Package">{Pk.map((p) => <option key={p.bc}>{p.bc}</option>)}</select></label>
                <label className="flex flex-col gap-1 text-[13.5px] text-muted">Note<input className={inputCls} placeholder="What was found" value={disc.n} onChange={(e) => setDisc({ ...disc, n: e.target.value })} /></label>
              </div>
              <Button small className="mt-2" onClick={recordDisc}>Record discrepancy</Button>
            </>
          )}
        </Card>
        <Card title="8 · Final approval">
          <Sub>{done ? 'Handover complete; trip can start.' : 'Both approvals are required before dispatch.'}</Sub>
          <ul className="grid gap-2 text-sm">
            {step(!!rel, 'Warehouse release', rel ? `${rel.by} · ${fT(rel.t)}` : 'WMS confirms packages leave warehouse stock', !rel && ed && <Button small onClick={release}>Release from warehouse</Button>)}
            {step(done, 'DMS custody acceptance', done ? `${t.accepted.by} · ${fT(t.accepted.t)}` : 'Driver and DMS accept physical custody', !done && ed && <Button small variant="primary" onClick={accept}>Accept custody</Button>)}
          </ul>
          {t.disc.some((d) => !d.ok) && <p className="mt-2 text-[13.5px] text-accent">Open discrepancies must be acknowledged by the warehouse before release.</p>}
        </Card>
      </Grid>
    </>
  )
}

/* ───────────────────────── Returns receiving ───────────────────────── */
// Live from WMS returns (and a DMS RTO that WMS has no return for). Receiving, QC and segregation are done in WMS.
const RBINS_LIVE = ['Restock', 'Refurbish', 'Damaged / scrap', 'Return to merchant']
const getReturns = () => hubOpsApi.returns()
const retText = (x, rcv) => (x.type === 'RTO' ? (rcv ? 'RTO' : `RTO · ${x.reason || 'Returned'}`) : `${x.type} · ${x.reason}`)

export function LiveHubReturns() {
  const { data, err, load } = useLoad(getReturns)
  const head = <PageHead title="Returns receiving" sub="Reverse shipments are received at the hub, then sorted into bins so each item goes to the right place." />
  if (!data) return <>{head}<Card><p className="text-[14.5px] text-muted">{err ? <>{err} <LinkBtn onClick={load}>Try again</LinkBtn></> : 'Loading…'}</p></Card></>
  return (
    <>
      {head}
      <Kpis items={[{ v: data.arriving.length, l: 'Arriving' }, { v: data.toSegregate.length, l: 'To segregate' }, ...RBINS_LIVE.map((b) => ({ v: data.bins[b] || 0, l: b }))]} />
      <Card title="Receive">
        <HT cols={['Reference', 'Item', 'Status', '']}>
          {data.arriving.map((x) => <tr key={x.returnNo || x.ref}><Td className="font-mono">{x.ref}</Td><Td>{retText(x)}</Td><Td>{x.status}</Td><Td><small className="text-muted">{x.warehouse}</small></Td></tr>)}
        </HT>
      </Card>
      <Card title="Segregate">
        <Sub>The suggested bin comes from the return reason. Change it if the item says otherwise.</Sub>
        <HT cols={['Reference', 'Item', 'Bin', '']}>
          {data.toSegregate.map((x) => <tr key={x.returnNo}><Td className="font-mono">{x.ref}</Td><Td>{retText(x, true)}</Td><Td>{x.bin}</Td><Td><small className="text-muted">{x.status}</small></Td></tr>)}
        </HT>
      </Card>
    </>
  )
}

/* ───────────────────────── Warehouse-to-warehouse transfers ───────────────────────── */
// Live WMS transfer orders. Creating, dispatching and the GRN are done in WMS.
const getTransfers = () => hubOpsApi.transfers()
const toTone = (st) => (['Received', 'Closed'].includes(st) ? 'g' : st === 'Draft' ? 'n' : st === 'In Transit' ? 'b' : 'r')

export function LiveStockTransfers() {
  const { data, err, load } = useLoad(getTransfers)
  const head = <PageHead title="Warehouse-to-warehouse transfers" sub="Stock transfer orders (STO) between Delivez fulfilment centres: plan the load, generate the delivery challan and e-way bill, dispatch with a sealed vehicle, and post the GRN back to WMS at the receiving FC." />
  return (
    <>
      {head}
      <Grid>
        <Card title="How a transfer moves">
          <KV rows={[['Draft', 'Created from WMS replenishment or by planner'], ['Dispatch', 'Vehicle, driver and seal captured; challan, AWB and e-way bill (value over ₹50,000) issued'], ['In transit', 'Tracked like line-haul, ETA from lane distance'], ['Receive', 'Seal check, then GRN with received and damaged quantity per SKU; any shortfall raises a variance']]} />
        </Card>
      </Grid>
      <Card title="Transfer orders">
        {!data ? <p className="text-[14.5px] text-muted">{err ? <>{err} <LinkBtn onClick={load}>Try again</LinkBtn></> : 'Loading…'}</p> : (
          <Table cols={['STO', 'Lane', 'Lines', 'Value#', 'Vehicle', 'E-way bill', 'Status', '']}>
            {data.rows.map((s) => (
              <tr key={s.no}>
                <Td className="font-mono">{s.no}<br /><small>{s.lr}</small></Td>
                <Td>{s.from.name} → {s.to.name}</Td>
                <Td>{s.lines.map((l, k) => <div key={`${l.sku}-${k}`}>{l.sku} × {l.q}{l.rq != null && l.rq !== l.q ? <span className="text-accent"> (got {l.rq})</span> : ''}</div>)}</Td>
                <Td num>{inr(s.value)}<br /><small>{s.wt} kg</small></Td>
                <Td>{s.veh ? <><span className="font-mono">{s.veh}</span><br /><small>{[s.vt, s.drv].filter(Boolean).join(' · ')}</small></> : s.vt || '—'}</Td>
                <Td className="font-mono">{s.ewb || '—'}</Td>
                <Td><Badge tone={toTone(s.status)}>{s.status}</Badge>{s.status === 'In Transit' && s.eta && <><br /><small>ETA {fT(s.eta)}</small></>}</Td>
                <Td>{!['Draft', 'Awaiting Approval', 'Approved', 'On Hold', 'Cancelled'].includes(s.status) && <Link to={`/delivery-management/labels-and-documents?doc=sto&id=${encodeURIComponent(s.no)}`} className="font-semibold text-info">Challan</Link>}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  )
}

/* ───────────────────────── Trip manifest ───────────────────────── */
// The DMS manifest of a WMS trip: approvals, closure, approved reopens and amendments (server rules).
const TM_REASONS = ['Bag added after closure', 'Bag offloaded for space', 'Wrong destination on a bag', 'Vehicle changed']
// WMS vehicle types → the reference's vehicle classes
const TM_CLS = { Bike: 'Two-wheeler', '3 Wheeler': 'Cargo three-wheeler', 'Tata Ace': 'Mini-truck', Pickup: 'Mini-truck', '14 FT': '8–14 ft truck', Reefer: 'Refrigerated vehicle' }
const tmCls = (vt) => TM_CLS[vt] ?? (/FT|Container|Trailer/.test(vt || '') ? '17–32 ft truck' : 'Truck')
const tmDoc = (doc, id, l) => <Link to={`/delivery-management/labels-and-documents?doc=${encodeURIComponent(doc)}&id=${encodeURIComponent(id)}`} className="font-semibold text-info">{l}</Link>
const getTms = () => hubOpsApi.tripManifests()

export function LiveTripManifest({ readOnly }) {
  const toast = useToast()
  const run = useRef(once()).current
  const [params] = useSearchParams()
  const qTrip = params.get('trip') || ''
  const [sel, setSel] = useState(qTrip)
  const [seenQ, setSeenQ] = useState(qTrip)
  if (qTrip !== seenQ) { setSeenQ(qTrip); if (qTrip) setSel(qTrip) }
  const [dlg, setDlg] = useState('')
  const [err2, setErr2] = useState('')
  const [f, setF] = useState({ reason: TM_REASONS[0], text: '' })
  const { data: list, err, load } = useLoad(getTms)
  const L = list?.rows || []
  const no = L.find((x) => x.no === sel)?.no || L.find((x) => ['Planned', 'Loading', 'Loaded'].includes(x.wmsStatus))?.no || L[0]?.no || ''
  const getOne = useCallback(() => (no ? hubOpsApi.tripManifest(no) : Promise.resolve(null)), [no])
  const { data: t0, err: dErr, load: reload } = useLoad(getOne)
  const [fresh, setFresh] = useState(null)
  const t = fresh?.no === no ? fresh : t0
  const head = (
    <PageHead
      title="Trip manifest"
      sub="Header, vehicle, contents, reconciliation, documents, approvals, closure and history for each manifest."
      actions={L.length > 0 && <select aria-label="Trip" className="min-h-10 w-auto rounded-lg border-[1.5px] border-line bg-white px-2.5" value={no} onChange={(e) => setSel(e.target.value)}>{L.map((x) => <option key={x.no} value={x.no}>MNF-{x.no} · {x.wmsStatus}</option>)}</select>}
    />
  )
  if (!list) return <>{head}<Card><p className="text-[14.5px] text-muted">{err ? <>{err} <LinkBtn onClick={load}>Try again</LinkBtn></> : 'Loading…'}</p></Card></>
  if (!no) return <>{head}<Empty>No trips</Empty></>
  if (!t || t.no !== no) return <>{head}<Card><p className="text-[14.5px] text-muted">{dErr ? <>{dErr} <LinkBtn onClick={reload}>Try again</LinkBtn></> : 'Loading…'}</p></Card></>

  // every step answers with the manifest as it now stands
  const step = (fn, msg, after) => run(async () => {
    try {
      setFresh(await fn())
      toast(msg)
      after?.()
      load()
    } catch (e) {
      if (dlg) setErr2(e.message)
      else toast(e.message, true)
    }
  })
  const close = () => { setDlg(''); setErr2('') }
  const ap = t.approvals
  const rows = [['disp', 'Dispatcher'], ['load', 'Loading supervisor'], ['recv', 'Receiving confirmation']]
  const cap = t.vehicle.capKg
  const st = t.closure.status
  const both = !!(ap.disp.done && ap.load.done)
  return (
    <>
      {head}
      <Grid>
        <Card title="Manifest header">
          <KV rows={[['Manifest ID', <span className="font-mono">{t.manifestId}</span>], ['Trip', <><span className="font-mono">{t.no}</span> · {t.type}</>], ['Source', t.source], ['Destination', t.destinations.join(' → ') || '—'], ['Planned departure', t.etd ? fT(t.etd) : '—']]} />
        </Card>
        <Card title="Vehicle">
          <KV rows={[['Registration', <span className="font-mono">{t.vehicle.no}</span>], ['Vehicle class', `${t.vehicle.type} · ${tmCls(t.vehicle.type)}`], ['Driver', <>{t.driver.name} · <span className="font-mono">{t.driver.id || '—'}</span></>], ['Capacity', `${cap ? cap.toLocaleString('en-IN') : '—'} kg · — m³`]]} />
        </Card>
        <Card title="Shipment summary">
          <KV rows={[['Total shipments', t.summary.shipments], ['Bags', t.summary.bags], ['Loose cargo', t.summary.loose ? plural(t.summary.loose, 'piece') : 'None'], ['Weight', <>{t.summary.weightKg} of {cap ? cap.toLocaleString('en-IN') : '—'} kg {cap ? <UBar u={Math.round((t.summary.weightKg / cap) * 100)} /> : null}</>], ['Volume', '—']]} />
        </Card>
        <Card title="Scan reconciliation">
          <div className="mb-2 grid grid-cols-3 gap-2 text-center">
            {[[t.recon.expected, 'Expected', ''], [t.recon.scanned, 'Scanned', 'text-ok'], [t.recon.missing, 'Missing', t.recon.missing ? 'text-accent' : '']].map(([v, l, c]) => <div key={l}><small className="block text-muted">{l}</small><b className={`block text-2xl ${c}`}>{v}</b></div>)}
          </div>
          <p className="text-[13.5px] text-muted">Unexpected: {t.recon.unexpected} · received at destination: {t.recon.received} of {t.recon.bags} bags. <Link to="/hub-operations/inbound-and-outbound-scanning" className="font-semibold text-info">Open scanning</Link></p>
        </Card>
        <Card title="Documents">
          <ul>
            <li className="border-b border-line py-2 text-sm"><b>Transport references</b> <small className="text-muted">{t.documents.lr ? `LR ${t.documents.lr}` : 'LR not generated'} · {t.documents.ewb || 'No e-way bill needed'}</small></li>
            <li className="border-b border-line py-2 text-sm"><b>Loading sheet</b> <small>{tmDoc('trip', t.no, 'Print loading sheet')}</small></li>
            <li className="py-2 text-sm"><b>Handover sheet</b> <small>{t.closure.custodyAt ? `Signed ${fT(t.closure.custodyAt)} · ` : ''}{t.documents.firstManifest && tmDoc('mf', t.documents.firstManifest, 'Print handover manifest')}</small></li>
          </ul>
        </Card>
        <Card title="Approvals">
          <ul>
            {rows.map(([k, l]) => (
              <li key={k} className={`border-b border-line py-2 text-sm last:border-0 ${ap[k].done ? 'text-ok' : 'text-accent'}`}>
                <b>{ap[k].done ? '✓' : '○'} {l}</b> <small className="text-muted">{ap[k].done ? `${ap[k].done.by} · ${fT(ap[k].done.at)}` : ap[k].why}</small>{' '}
                {!ap[k].done && ap[k].can && !readOnly && <Button small onClick={() => step(() => hubOpsApi.tmApprove(t.no, k), 'Approval recorded')}>Approve</Button>}
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Closure">
          <KV rows={[['Manifest status', <Badge tone={st === 'Closed' ? 'g' : st === 'Reopened' ? 'y' : 'b'}>{st}</Badge>], ['Departure time', t.closure.departedAt ? fT(t.closure.departedAt) : 'Not departed'], ['Trip seal', <><span className="font-mono">{t.closure.seal || '—'}</span>{t.closure.sealAtArrival ? <> · {t.closure.sealAtArrival === 'mismatch' ? <span className="font-semibold text-accent">mismatch at arrival</span> : 'intact at arrival'}</> : ''}</>], ['Custody', t.closure.custodyAt ? `${t.driver.name} accepted ${fT(t.closure.custodyAt)}` : 'Not handed over']]} />
          {!readOnly && (
            <div className="mt-3 flex gap-2">
              {st !== 'Closed' ? <Button small variant="yellow" disabled={!both} onClick={() => (both ? step(() => hubOpsApi.tmClose(t.no), `${t.manifestId} closed`) : toast('Dispatcher and loading supervisor must approve first', true))}>Close manifest</Button> : <Button small onClick={() => setDlg('reopen')}>Request reopen</Button>}
              {st === 'Reopened' && <Button small onClick={() => setDlg('amend')}>Record amendment</Button>}
            </div>
          )}
        </Card>
        <Card title="History">
          <Sub>Amendments are only allowed on a reopened manifest; every reopen needs approval.</Sub>
          {t.history.length ? (
            <ul>
              {t.history.map((h, i) => <li key={i} className="border-b border-line py-1.5 text-sm last:border-0"><b>{h.kind}</b> · <small className="text-muted">{fT(h.at)}</small><br />{h.text}<br /><small className="text-muted">{h.by}</small></li>)}
            </ul>
          ) : <Empty>No amendments or reopens</Empty>}
        </Card>
      </Grid>
      {dlg === 'reopen' && (
        <Modal title="Reopen manifest" onClose={close} footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" onClick={() => step(() => hubOpsApi.tmReopen(t.no, f.reason), `${t.manifestId} reopened`, close)}>Approve reopen</Button></>}>
          <p className="mb-3 text-[13.5px] text-muted">A closed manifest can only be changed after an approved reopen.</p>
          <Field label="Reason"><select className={inputCls} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })}>{TM_REASONS.map((r) => <option key={r}>{r}</option>)}</select></Field>
          {err2 && <p role="alert" className="text-sm font-semibold text-accent">{err2}</p>}
        </Modal>
      )}
      {dlg === 'amend' && (
        <Modal title="Record amendment" onClose={close} footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" onClick={() => {
          if (!f.text.trim()) return setErr2('Describe the change')
          step(() => hubOpsApi.tmAmend(t.no, f.text.trim()), 'Amendment recorded and manifest closed', () => { setF({ ...f, text: '' }); close() })
        }}>Save</Button></>}>
          <Field label="What changed"><input className={inputCls} placeholder="e.g. BG3120 offloaded, moved to LH911" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} autoFocus /></Field>
          {err2 && <p role="alert" className="text-sm font-semibold text-accent">{err2}</p>}
        </Modal>
      )}
    </>
  )
}

/* ───────────────────────── Hub discrepancies ───────────────────────── */
// Raised by hub receiving (close, damaged, a scan not on the trip, a bad vehicle seal); resolved here (server rules).
const HD_TONE = { Missing: 'r', Extra: 'b', Damaged: 'y', Misrouted: 'n' }
const HD_OUT = ['Found and reconciled', 'Re-routed to correct hub', 'Claim raised', 'Written off with approval', 'Reported to merchant']
const hdHub = () => { const v = sessionStorage.getItem(FAC_KEY) || ''; return /^h\d+$/.test(v) ? v.slice(1) : '' }

export function LiveHubDiscrepancies({ readOnly }) {
  const toast = useToast()
  const [hubId, setHubId] = useState(hdHub)
  const get = useCallback(() => hubOpsApi.discrepancies(hubId).catch((e) => (hubId ? hubOpsApi.discrepancies('') : Promise.reject(e))), [hubId])
  const { data, err, load } = useLoad(get)
  const tab = HUB_UI.hdf ?? ''
  const setTab = (v) => { HUB_UI.hdf = v; bump() }
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({ out: HD_OUT[0], note: '' })
  const [busy, setBusy] = useState(false)
  const title = 'Hub discrepancies'
  const sub = 'Missing, extra, damaged and misrouted shipments found at the hub, from scans, unloading and manifest reconciliation.'
  if (!data) return <><PageHead title={title} sub={sub} /><Card><p className="text-[14.5px] text-muted">{err ? <>{err} <LinkBtn onClick={load}>Try again</LinkBtn></> : 'Loading…'}</p></Card></>
  const pick = (v) => { sessionStorage.setItem(FAC_KEY, `h${v}`); setHubId(v) }
  const c = data.counts || {}
  const rows = data.rows.filter((d) => !tab || d.type === tab)
  const resolve = async () => {
    setBusy(true)
    try {
      await hubOpsApi.resolveDiscrepancy(dlg.ref, f.out, f.note.trim())
      toast(`${dlg.ref} resolved`)
      setDlg(null)
      load()
    } catch (e) { toast(e.message, true) } finally { setBusy(false) }
  }
  const sel = data.hubs.length > 0 && <select aria-label="Hub" className={selCls} value={data.hubId ?? ''} onChange={(e) => pick(e.target.value)}>{data.hubs.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select>
  return (
    <>
      <PageHead title={title} sub={sub} actions={sel} />
      <Kpis items={[{ v: c.Missing || 0, l: 'Missing', tone: c.Missing ? 'r' : '' }, { v: c.Extra || 0, l: 'Extra' }, { v: c.Damaged || 0, l: 'Damaged' }, { v: c.Misrouted || 0, l: 'Misrouted' }, { v: c.resolved || 0, l: 'Resolved' }]} />
      <Segment value={tab} onChange={setTab} items={[['', 'All'], ['Missing', 'Missing'], ['Extra', 'Extra'], ['Damaged', 'Damaged'], ['Misrouted', 'Misrouted']]} />
      <Card title="Discrepancies">
        {rows.length ? (
          <Table cols={['Ref', 'Type', 'Shipment', 'Found by', 'Raised', 'Status', '']}>
            {rows.map((d) => (
              <tr key={d.ref}>
                <Td className="font-mono">{d.ref}</Td>
                <Td><Badge tone={HD_TONE[d.type]}>{d.type}</Badge></Td>
                <Td>{d.orderId ? <AwbLink o={{ id: d.orderId, awb: d.awb }} /> : d.code || '—'}{d.type === 'Misrouted' && d.belongsTo && <><br /><small className="text-muted">Belongs to {d.belongsTo}</small></>}</Td>
                <Td><small>{d.source}</small></Td>
                <Td className="whitespace-nowrap">{fT(d.raisedAt)}</Td>
                <Td>{d.status === 'Open' ? <Badge tone="r">Open</Badge> : <Badge tone="g">{d.status}</Badge>}{d.note && <><br /><small className="text-muted">{d.note}</small></>}</Td>
                <Td>{!readOnly && d.status === 'Open' && <Button small onClick={() => { setF({ out: HD_OUT[0], note: '' }); setDlg(d) }}>Resolve</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No discrepancies</Empty>}
      </Card>
      {dlg && (
        <Modal title="Resolve discrepancy" onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" disabled={busy} onClick={resolve}>Resolve</Button></>}>
          <Field label="Outcome"><select className={inputCls} value={f.out} onChange={(e) => setF({ ...f, out: e.target.value })}>{HD_OUT.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Note"><input className={inputCls} placeholder="What was found" maxLength={400} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
        </Modal>
      )}
    </>
  )
}
