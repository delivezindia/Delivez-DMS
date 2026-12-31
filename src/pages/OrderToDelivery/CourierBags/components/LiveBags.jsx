// Courier bags on live data (api mode): the WMS bags, worked on through the DMS server with the WMS bagging rules
// (Backend src/dms/services/bags.js). Same screens, wording and flow as the reference, except as agreed with the owner
// (2026-12-25): WMS bag types (no volume, shown as —), a scale weight at sealing, and sealing does not manifest (the
// manifest is made in Outbound dispatch). Build board sends a closed bag to Bag sealing instead of a random seal.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { bagApi, bagCaseApi } from '@/services/dmsApi.js'
import { Badge, Button, Card, Empty, Field, Grid, Kpis, LinkBtn, PageHead, Td, inputCls, useToast } from '@/components/ui'
import { HT, KV, Sub, beep } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { once } from '@/pages/OrderToDelivery/LastMileDispatch/components/LiveLastMile.jsx'
import { fT, plural } from '@/utils/format.js'
import { useScanQueue } from '@/hooks/useScanQueue.js'
import { BagSvg, P, Timeline, UBar, useName } from './parts.jsx'

// screen state kept while moving between the bag screens (the reference's BAG_UI)
const UI = { fill: '', seal: '', sel: '', mf: '', cust: '', sealF: null, fz: {} }
const SEAL = /^[A-Z]{2}\d{6}$/
const NA = '—'
const hubN = (h) => (h ? `${h.name || h.code}${h.city ? `, ${h.city}` : ''}` : NA)
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0)
const ms = (t) => (t ? new Date(t).getTime() : 0)
const useRun = () => useRef(once()).current

/* the bag list, reloadable; put() swaps in a bag the server sent back after a step */
function useBagList() {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const seq = useRef(0)
  const load = useCallback(async () => {
    const my = ++seq.current
    setErr('')
    try {
      const x = await bagApi.list()
      if (my === seq.current) setD(x.rows)
    } catch (e) { if (my === seq.current) setErr(e.message || 'Could not load bags') }
  }, [])
  useEffect(() => { load() }, [load])
  const put = (b) => setD((L) => (L ? (b.wmsStatus === 'Cancelled' ? L.filter((x) => x.no !== b.no) : L.some((x) => x.no === b.no) ? L.map((x) => (x.no === b.no ? b : x)) : [b, ...L]) : L))
  return { rows: d, err, load, put }
}
function useAsync(fn, deps) {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const load = useCallback(async () => {
    setErr('')
    try { setD(await fn()) } catch (e) { setErr(e.message || 'Could not load') }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => { load() }, [load])
  return { d, err, load }
}
const ErrCard = ({ err, load }) => <Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card>
const Loading = () => <Card><p className="text-[14.5px] text-muted">Loading…</p></Card>

/* where a bag is in the reference's dashboard words */
const s2 = (m) => (m.st === 'Received' ? 'Received' : m.st === 'In transit' ? 'In transit' : m.st === 'Arrived' ? 'Arrived' : ['Sealed', 'Loaded'].includes(m.st) ? 'Sealed' : 'Active')
/* the reference's ageing limits on the WMS times: open 12 h, waiting to seal 2 h, sealed not loaded 6 h, arrived not de-bagged 4 h */
export function bagAge(m) {
  const L = m.st === 'Open' ? [ms(m.createdAt), 12, 'Open over 12 h']
    : m.st === 'Ready to seal' ? [ms(m.updatedAt), 2, 'Waiting to be sealed over 2 h']
      : m.st === 'Sealed' ? [ms(m.sealedAt), 6, 'Sealed, not loaded over 6 h']
        : m.st === 'Arrived' ? [ms(m.trip?.arr), 4, 'Arrived, not de-bagged over 4 h'] : null
  if (!L || !L[0]) return null
  const h = (Date.now() - L[0]) / 3600e3
  return h > L[1] ? { h, why: L[2] } : null
}
/* open a bag on Bag filling or Bag sealing from another screen (Outbound › Bag management) */
export const pickBag = (screen, no) => { if (screen === 'seal') { UI.seal = no; UI.sealF = null } else UI.fill = no }
const custodian = (m) => (m.rec ? `Receiving supervisor, ${hubN(m.hub)}` : m.st === 'In transit' ? m.trip?.drv || NA : m.st === 'Arrived' ? `Receiving hub, ${hubN(m.hub)}` : `Hub supervisor, ${m.wh.name}`)

/* ───────────────────────── Create bag ───────────────────────── */
export function LiveCreateBag({ readOnly }) {
  const toast = useToast()
  const navigate = useNavigate()
  const run = useRun()
  const [wh, setWh] = useState(0)
  const [f, setF] = useState({ to: '', bt: '', bc: '' })
  const o = useAsync(() => bagApi.options(wh || undefined), [wh])
  if (o.err) return <><PageHead title="Create bag" sub="Register a reusable bag for a lane: bag barcode, bag type, source hub and destination hub." /><ErrCard err={o.err} load={o.load} /></>
  if (!o.d) return <><PageHead title="Create bag" sub="Register a reusable bag for a lane: bag barcode, bag type, source hub and destination hub." /><Loading /></>
  const O = o.d
  const bt = O.bagTypes.find((t) => t.name === f.bt) || O.bagTypes[0]
  const waiting = (id) => O.waiting[id] || 0
  const hubs = [...O.hubs].sort((a, b) => waiting(b.id) - waiting(a.id))
  const to = O.hubs.find((h) => String(h.id) === String(f.to))
  const create = () => run(async () => {
    if (!to || !O.warehouseId || !bt) return
    try {
      const r = await bagApi.create({ warehouseId: O.warehouseId, hubId: to.id, bagType: bt.name, asset: f.bc.trim() })
      UI.fill = r.bag.no
      setF({ to: '', bt: f.bt, bc: '' })
      toast(`${r.bag.no} created for ${hubN(r.bag.hub)}${r.bag.asset ? ` · asset ${r.bag.asset}` : ''}`)
      navigate(`${P}bag-filling`)
    } catch (e) { toast(e.message, true) }
  })
  return (
    <>
      <PageHead title="Create bag" sub="Register a reusable bag for a lane: bag barcode, bag type, source hub and destination hub." />
      <Grid>
        <Card title="New bag">
          <div className="grid gap-x-3 sm:grid-cols-2">
            <Field label="Bag barcode"><input className={inputCls} value={f.bc} onChange={(e) => setF({ ...f, bc: e.target.value })} placeholder="Scan the reusable bag tag or leave blank" /></Field>
            <Field label="Bag type"><select className={inputCls} value={bt?.name || ''} onChange={(e) => setF({ ...f, bt: e.target.value })}>{O.bagTypes.map((b) => <option key={b.name}>{b.name}</option>)}</select></Field>
            <Field label="Source hub"><select className={inputCls} value={O.warehouseId || ''} onChange={(e) => { setWh(Number(e.target.value)); setF({ ...f, to: '', bt: '' }) }}>{O.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></Field>
            <Field label="Destination hub">
              <select className={inputCls} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })}>
                <option value="">Select</option>
                {hubs.map((h) => <option key={h.id} value={h.id}>{hubN(h)}{waiting(h.id) ? ' · shipments waiting' : ''}</option>)}
              </select>
            </Field>
          </div>
          <div className="mb-3">
            <KV rows={[['Capacity', bt ? `${bt.maxShipments} shipments · ${bt.maxKg} kg` : NA], ['Shipments waiting for this lane', to ? waiting(to.id) : NA], ['Next hub', to ? hubN(to) : NA]]} />
          </div>
          {!readOnly && <Button variant="primary" disabled={!to || !O.warehouseId} onClick={create}>Create bag</Button>}
        </Card>
        <Card title="Bag types">
          <Sub>B2B pallets act as master containers that can hold other bags.</Sub>
          <HT cols={['Type', 'Shipments#', 'Weight#', 'Volume#']}>
            {O.bagTypes.map((v) => <tr key={v.name}><Td><b>{v.name}</b></Td><Td num>{v.maxShipments}</Td><Td num>{v.maxKg} kg</Td><Td num>{NA}</Td></tr>)}
          </HT>
        </Card>
      </Grid>
    </>
  )
}

/* ───────────────────────── Bag filling ───────────────────────── */
export function LiveBagFilling({ readOnly }) {
  const L = useBagList()
  const toast = useToast()
  const run = useRun()
  const scanQ = useScanQueue()
  const ref = useRef(null)
  const [v, setV] = useState('')
  const [, setTick] = useState(0)
  const OB = (L.rows || []).filter((x) => x.st === 'Open')
  const m = OB.find((x) => x.no === UI.fill) ?? OB[0]
  const E = useAsync(() => (m ? bagApi.eligible(m.no) : Promise.resolve({ rows: [] })), [m?.no, m?.n])
  const head = <PageHead title="Bag filling" sub="Scan package barcodes into an open bag; destination and capacity are checked on every scan." />
  if (L.err) return <>{head}<ErrCard err={L.err} load={L.load} /></>
  if (!L.rows) return <>{head}<Loading /></>
  if (!m) return <>{head}<Empty>No open bags. Create one first.</Empty></>
  UI.fill = m.no
  const el = E.d?.rows || []
  const z = UI.fz || {}
  // a scanner sends the next code at once: the field clears at once and every code is queued, in order
  scanQ.scan = async (raw, no = m.no) => {
    const val = String(raw || '').trim().toUpperCase()
    UI.fz = {}
    if (val) {
      try {
        const r = await bagApi.scan(no, val)
        L.put(r.bag)
        UI.fz = { ok: `${r.item?.trackingNo || val} added · ${r.bag.wt} kg` }
        beep(true)
      } catch (e) {
        UI.fz = { err: e.message }
        beep(false)
      }
    }
    setTick((t) => t + 1)
    setTimeout(() => ref.current?.focus(), 0)
  }
  scanQ.onError = (e) => { UI.fz = { err: e.message }; setTick((t) => t + 1) }
  const scan = (raw) => {
    setV('')
    scanQ.push(raw, m.no)
  }
  // remove and close wait for the scans still queued, so nothing lands in the bag after it
  const remove = (code) => run(async () => {
    await scanQ.idle()
    try { L.put((await bagApi.remove(m.no, code)).bag) } catch (e) { toast(e.message, true) }
  })
  const close = () => run(async () => {
    await scanQ.idle()
    try {
      L.put((await bagApi.close(m.no)).bag)
      // the last scan message belonged to this bag: the next open bag starts clean
      UI.fz = {}
      toast(`${m.no} closed · ready to seal`)
    } catch (e) { toast(e.message, true) }
  })
  return (
    <>
      {head}
      <Card>
        <Field label="Bag">
          <select className={inputCls} value={m.no} onChange={(e) => { UI.fill = e.target.value; UI.fz = {}; setTick((t) => t + 1) }}>
            {OB.map((x) => <option key={x.no} value={x.no}>{x.no} · {x.type} · {x.wh.name} → {hubN(x.hub)}</option>)}
          </select>
        </Field>
      </Card>
      <Kpis items={[{ v: `${m.n} / ${m.capN}`, l: 'Shipments' }, { v: `${m.wt} / ${m.capKg} kg`, l: 'Weight' }, { v: NA, l: 'Volume' }, { v: el.length, l: 'Can still go in' }]} />
      <Grid>
        <Card title="Scan">
          {!readOnly && <input ref={ref} autoFocus aria-label="Package barcode" autoComplete="off" className={`${inputCls} mb-2 !min-h-[52px] font-mono text-lg ${z.err ? '!border-accent' : ''}`} placeholder={`Package barcode, e.g. ${el[0] ? el[0].awb : 'DZ…'}`} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); scan(v) } }} />}
          {z.err ? <p className="font-semibold text-accent" role="alert"><b>{z.err}</b></p> : z.ok ? <p className="font-semibold text-ok"><b>✓ {z.ok}</b></p> : null}
          <p className="my-2 text-[13.5px] text-muted">Can go in: {el.length ? el.slice(0, 12).map((o) => <LinkBtn key={o.pkg} className="mr-2 font-mono" disabled={readOnly} onClick={() => scan(o.awb)}>{o.awb}</LinkBtn>) : 'none'}</p>
          <div className="my-2 grid gap-3 sm:grid-cols-3">
            <div>Weight <UBar u={pct(m.wt, m.capKg)} /></div>
            <div>Volume <b className="block text-[13px]">{NA}</b></div>
            <div>Count <UBar u={pct(m.n, m.capN)} /></div>
          </div>
          {!readOnly && <Button variant="primary" disabled={!m.n} onClick={close}>Close bag for sealing</Button>}
        </Card>
        <Card title="In this bag">
          {m.items.length ? (
            <HT cols={['Shipment', 'Packages', 'Destination', 'Weight#', '']}>
              {m.items.map((o) => <tr key={o.pkg}><Td><span className="font-mono text-[.88em] font-semibold">{o.awb}</span></Td><Td className="font-mono"><small>{o.pkg}</small></Td><Td>{o.city || NA}</Td><Td num>{o.wt} kg</Td><Td>{!readOnly && <LinkBtn onClick={() => remove(o.pkg)}>Remove</LinkBtn>}</Td></tr>)}
            </HT>
          ) : <Empty>Empty</Empty>}
        </Card>
      </Grid>
    </>
  )
}

/* ───────────────────────── Bag sealing ───────────────────────── */
export function LiveBagSealing({ readOnly }) {
  const L = useBagList()
  const toast = useToast()
  const run = useRun()
  const [, setTick] = useState(0)
  const R = (L.rows || []).filter((x) => x.st === 'Ready to seal')
  const m = R.find((x) => x.no === UI.seal) ?? R[0]
  const o = useAsync(() => (m ? bagApi.options(m.wh.id) : Promise.resolve(null)), [m?.wh.id])
  const empty = <><PageHead title="Bag sealing" sub="Seal number, photograph and supervisor approval before a bag is manifested." /><Empty>No bags waiting to be sealed. Close a bag in Bag filling first.</Empty></>
  if (L.err) return <><PageHead title="Bag sealing" sub="Seal number, photograph and supervisor approval before a bag is manifested." /><ErrCard err={L.err} load={L.load} /></>
  if (!L.rows) return <><PageHead title="Bag sealing" sub="Seal number, photograph and supervisor approval before a bag is manifested." /><Loading /></>
  if (!m) return empty
  UI.seal = m.no
  const f = (UI.sealF = UI.sealF?.m === m.no ? UI.sealF : { m: m.no, seal: '', w: '', ph: 0, sup: '', ok: 0 })
  const sups = o.d?.supervisors || []
  const set = (k, val) => {
    f[k] = k === 'seal' ? val.trim().toUpperCase() : val
    if (k === 'sup') f.ok = 0
    setTick((t) => t + 1)
  }
  const w = Number(f.w)
  const chk = [
    ['Seal number', SEAL.test(f.seal), f.seal ? (SEAL.test(f.seal) ? f.seal : 'Format is two letters and six digits, e.g. BS512340') : 'Scan the tamper seal'],
    ['Gross weight', w > 0, w > 0 ? `${w} kg` : 'Weigh the bag — enter the scale weight'],
    ['Photograph', !!f.ph, f.ph ? `Captured ${fT(f.ph)}` : 'Take a photo of the sealed bag and tag'],
    ['Supervisor approval', !!f.ok, f.ok ? `Approved by ${f.sup}` : 'Supervisor checks contents count and seal'],
  ]
  const go = () => run(async () => {
    if (!chk.every((c) => c[1])) return
    try {
      const r = await bagApi.seal(m.no, { sealCode: f.seal, grossWeightKg: w, supervisor: f.sup, photoAt: new Date(f.ph).toISOString() })
      UI.sealF = null
      L.put(r.bag)
      toast(`${r.bag.no} sealed with ${r.bag.seal}`)
    } catch (e) { toast(e.message, true) }
  })
  return (
    <>
      <PageHead title="Bag sealing" sub="Seal number, photograph and supervisor approval before a bag is manifested. Once sealed, nothing can be added without an approved reopen." />
      <Card>
        <Field label="Bag">
          <select className={inputCls} value={m.no} onChange={(e) => { UI.seal = e.target.value; setTick((t) => t + 1) }}>
            {R.map((x) => <option key={x.no} value={x.no}>{x.no} · {x.n} shipments · {hubN(x.hub)}</option>)}
          </select>
        </Field>
      </Card>
      <Grid>
        <Card title={`${m.no} · ${plural(m.n, 'shipment')} · ${m.wt} kg`}>
          <div className="grid gap-x-3 sm:grid-cols-2">
            <Field label="Seal number"><input className={inputCls} placeholder="e.g. BS512340" value={f.seal} onChange={(e) => set('seal', e.target.value)} /></Field>
            <Field label="Gross weight (kg)"><input className={inputCls} type="number" min="0" step="0.01" inputMode="decimal" value={f.w} onChange={(e) => set('w', e.target.value)} /></Field>
            <Field label="Supervisor">
              <select className={inputCls} value={f.sup} onChange={(e) => set('sup', e.target.value)}>
                <option value="">Select</option>
                {sups.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          </div>
          {o.err && <p className="text-[13.5px] text-accent">{o.err} <LinkBtn onClick={o.load}>Try again</LinkBtn></p>}
          {o.d?.seal?.requireOperatorPin && <p className="text-[13.5px] text-accent">This warehouse needs an operator PIN to seal. Seal this bag in WMS.</p>}
          {!readOnly && (
            <div className="my-2 flex flex-wrap gap-2">
              <Button small onClick={() => { f.ph = Date.now(); setTick((t) => t + 1) }}>{f.ph ? 'Retake photo' : 'Take photo'}</Button>
              <Button small disabled={!(f.sup && f.ph && !f.ok)} onClick={() => { if (!f.sup || !f.ph) return; f.ok = Date.now(); setTick((t) => t + 1); toast(`Approved by ${f.sup}`) }}>Supervisor approves</Button>
            </div>
          )}
          {!!f.ph && <div className="my-2 rounded-lg bg-[#1b1b1b] p-3 font-mono text-sm text-white">📷 {m.no} · seal {f.seal || NA} · {fT(f.ph)}</div>}
          <ul className="my-2">
            {chk.map(([l, ok, d]) => <li key={l} className="border-b border-line py-1.5 text-sm"><b className={ok ? 'text-ok' : 'text-accent'}>{ok ? '✓' : '✕'} {l}</b> <small className="text-muted">{d}</small></li>)}
          </ul>
          {!readOnly && <Button variant="yellow" disabled={!chk.every((c) => c[1])} onClick={go}>Seal</Button>}
        </Card>
        <Card title="Contents">
          <HT cols={['Shipment', 'Destination', 'Weight#']}>
            {m.items.map((x) => <tr key={x.pkg}><Td><span className="font-mono text-[.88em] font-semibold">{x.awb}</span></Td><Td>{x.city || NA}</Td><Td num>{x.wt} kg</Td></tr>)}
          </HT>
        </Card>
      </Grid>
    </>
  )
}

/* ───────────────────────── Build board ───────────────────────── */
function BoardBag({ m, readOnly, put, run }) {
  const toast = useToast()
  const navigate = useNavigate()
  const E = useAsync(() => (m.st === 'Open' ? bagApi.eligible(m.no) : Promise.resolve({ rows: [] })), [m.no, m.n, m.st])
  const el = E.d?.rows || []
  const step = (fn, msg) => run(async () => {
    try {
      const r = await fn()
      put(r.bag)
      if (msg) toast(msg(r))
    } catch (e) { toast(e.message, true) }
  })
  const add = (code) => step(() => bagApi.scan(m.no, code), (r) => `${r.item?.trackingNo || code} added · ${r.bag.wt} kg`)
  // a scanner sends the next code at once: each card queues its own scans, in order, none dropped
  const scanQ = useScanQueue()
  scanQ.scan = async (code) => {
    if (!code) return
    const r = await bagApi.scan(m.no, code)
    put(r.bag)
    toast(`${r.item?.trackingNo || code} added · ${r.bag.wt} kg`)
  }
  scanQ.onError = (e) => toast(e.message, true)
  return (
    <Card title={`${m.no} · ${m.type} · ${m.st} · to ${hubN(m.hub)}`}>
      <div className="mb-3 grid gap-3 sm:grid-cols-3">
        <div>Weight <UBar u={pct(m.wt, m.capKg)} /><small>{m.wt} of {m.capKg} kg</small></div>
        <div>Volume <b className="block text-[13px]">{NA}</b></div>
        <div>Count <UBar u={pct(m.n, m.capN)} /><small>{m.n} of {m.capN}</small></div>
      </div>
      {m.st === 'Open' && (
        <>
          {!readOnly && <Field label={`Scan shipment AWB into ${m.no}`}><input className={inputCls} autoComplete="off" placeholder="Scan, then Enter" onKeyDown={(e) => { if (e.key === 'Enter') { scanQ.push(e.currentTarget.value.trim()); e.currentTarget.value = '' } }} /></Field>}
          <p className="mb-2 text-[13.5px] text-muted">Can go in: {el.length ? el.map((o) => <LinkBtn key={o.pkg} className="mr-2 font-mono" disabled={readOnly} onClick={() => add(o.awb)}>{o.awb}</LinkBtn>) : 'none'}</p>
        </>
      )}
      <HT cols={['Shipment', 'Destination', 'Weight#', '']}>
        {m.items.map((o) => <tr key={o.pkg}><Td><span className="font-mono text-[.88em] font-semibold">{o.awb}</span></Td><Td>{o.city || NA}</Td><Td num>{o.wt} kg</Td><Td>{m.st === 'Open' && !readOnly && <LinkBtn onClick={() => step(() => bagApi.remove(m.no, o.pkg))}>Remove</LinkBtn>}</Td></tr>)}
      </HT>
      {!readOnly && (
        <div className="mt-3 flex flex-wrap gap-2">
          {m.st === 'Open' ? (
            <>
              <Button variant="primary" disabled={!m.n} onClick={() => step(() => bagApi.close(m.no), () => `${m.no} closed · ready to seal`)}>Close bag</Button>
              <Button onClick={() => step(() => bagApi.discard(m.no))}>Discard empty bag</Button>
            </>
          ) : (
            <>
              <Button onClick={() => step(() => bagApi.reopen(m.no))}>Reopen</Button>
              <Button variant="yellow" onClick={() => { UI.seal = m.no; UI.sealF = null; navigate(`${P}bag-sealing`) }}>Bag sealing</Button>
            </>
          )}
        </div>
      )}
    </Card>
  )
}
export function LiveBuildBoard({ readOnly }) {
  const L = useBagList()
  const toast = useToast()
  const run = useRun()
  const [bt, setBt] = useState({})
  // lanes with shipments waiting, and each warehouse's bag types
  const o = useAsync(async () => {
    const base = await bagApi.options()
    const ids = [...new Set(base.lanes.map((l) => l.warehouseId))]
    const types = {}
    for (const id of ids) types[id] = (await bagApi.options(id)).bagTypes
    return { ...base, types }
    // the waiting counts change with every scan / remove, not only when a bag is added
  }, [L.rows?.length, (L.rows || []).reduce((a, x) => a + (['Open', 'Ready to seal'].includes(x.st) ? x.n : 0), 0)])
  const OB = (L.rows || []).filter((x) => ['Open', 'Ready to seal'].includes(x.st))
  const head = <PageHead title={`${OB.length} bags being built`} sub="Create a bag for a destination, scan shipments in (destination and capacity are checked on every scan), then close, seal and manifest." />
  if (L.err) return <>{head}<ErrCard err={L.err} load={L.load} /></>
  if (!L.rows) return <>{head}<Loading /></>
  const W = Object.fromEntries((o.d?.warehouses || []).map((w) => [w.id, w]))
  const H = Object.fromEntries((o.d?.hubs || []).map((h) => [h.id, h]))
  const lanes = (o.d?.lanes || []).filter((l) => W[l.warehouseId])
  const create = (l) => run(async () => {
    const k = `${l.warehouseId}>${l.hubId}`
    const type = bt[k] ?? o.d.types[l.warehouseId]?.[0]?.name
    try {
      const r = await bagApi.create({ warehouseId: l.warehouseId, hubId: l.hubId, bagType: type })
      L.put(r.bag)
      toast(`${r.bag.no} created${r.bag.asset ? ` · reusable bag ${r.bag.asset}` : ''}`)
    } catch (e) { toast(e.message, true) }
  })
  return (
    <>
      {head}
      <Card title="Create a courier bag">
        {o.err ? <p className="text-[14.5px] text-muted">{o.err} <LinkBtn onClick={o.load}>Try again</LinkBtn></p> : !o.d ? <p className="text-[14.5px] text-muted">Loading…</p> : lanes.length ? (
          <HT cols={['From', 'Destination', 'Waiting#', 'Bag type', '']}>
            {lanes.map((l) => {
              const k = `${l.warehouseId}>${l.hubId}`
              const types = o.d.types[l.warehouseId] || []
              return (
                <tr key={k}>
                  <Td>{W[l.warehouseId].name}</Td><Td>{hubN(H[l.hubId])}<br /><small>Next hub: {hubN(H[l.hubId])}</small></Td><Td num>{l.n}</Td>
                  <Td><select aria-label="Bag type" className="min-h-9 rounded-md border border-line px-2" value={bt[k] ?? types[0]?.name ?? ''} onChange={(e) => setBt({ ...bt, [k]: e.target.value })}>{types.map((b) => <option key={b.name}>{b.name}</option>)}</select></Td>
                  <Td>{!readOnly && <Button small variant="primary" disabled={!types.length} onClick={() => create(l)}>Create bag</Button>}</Td>
                </tr>
              )
            })}
          </HT>
        ) : <Empty>No shipments are waiting to be bagged</Empty>}
      </Card>
      {OB.map((m) => <BoardBag key={m.no} m={m} readOnly={readOnly} put={L.put} run={run} />)}
    </>
  )
}

/* ───────────────────────── Bag dashboard ───────────────────────── */
const TONE = { Active: 'y', Sealed: 'b', 'In transit': 'b', Arrived: 'g' }
export function LiveBagDashboard() {
  const L = useBagList()
  const [, setTick] = useState(0)
  const head = <PageHead title="Bag dashboard" sub="Every courier bag by state, with the active bag, its seal, load and current custodian." actions={<Link to={`${P}create-bag`} className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-brand px-3.5 font-semibold">Create bag</Link>} />
  if (L.err) return <>{head}<ErrCard err={L.err} load={L.load} /></>
  if (!L.rows) return <>{head}<Loading /></>
  const M = L.rows.filter((m) => m.n || m.st === 'Open')
  const c = (s) => M.filter((m) => s2(m) === s).length
  const over = (m) => !!bagAge(m)
  const act = M.filter((m) => s2(m) !== 'Received')
  const m = act.find((x) => x.no === UI.sel) ?? act.find((x) => s2(x) === 'Sealed') ?? act[0]
  if (m) UI.sel = m.no
  return (
    <>
      {head}
      <Kpis items={[
        { v: NA, l: 'Available empty bags', to: `${P}bag-inventory` },
        { v: c('Active'), l: 'Active (filling)', to: `${P}bag-filling` },
        { v: c('Sealed'), l: 'Sealed, waiting', to: `${P}bag-manifest` },
        { v: c('In transit'), l: 'In transit', to: `${P}bag-transfer` },
        { v: M.filter(over).length, l: 'Overdue', tone: M.some(over) ? 'r' : '', to: `${P}bag-ageing` },
      ]} />
      <Grid>
        {m ? (
          <div className="mb-4 rounded-[10px] bg-[#111214] p-4 text-[#f1f1ee]">
            <small className="block text-[#b9b9b2]">BAG MANAGEMENT / ACTIVE BAG</small>
            <h2 className="mb-3 mt-0.5 font-mono text-2xl font-bold text-white">{m.no}</h2>
            <div className="mb-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
              {[['Origin hub', m.wh.name], ['Destination hub', hubN(m.hub)], ['Bag status', s2(m), 'y'], ['Seal number', m.seal || 'Not sealed', 'mono']].map(([l, v, k]) => <div key={l}><small className="block text-[#b9b9b2]">{l}</small><b className={k === 'y' ? 'text-brand' : k === 'mono' ? 'font-mono text-white' : 'text-white'}>{v}</b></div>)}
            </div>
            <div className="rounded-lg bg-[#222327] p-2.5 text-center">
              <BagSvg m={{ id: m.no }} label={m.no} sealed={s2(m) !== 'Active'} />
              <small className="text-[#b9b9b2]">{m.type} bag{m.asset ? ` · reusable asset ${m.asset}` : ''}{m.trip ? ` · trip ${m.trip.no}` : ''}</small>
            </div>
            <div className="my-3 grid grid-cols-[1fr_auto] gap-1">
              <span>Package capacity</span><b>{m.n} / {m.capN}</b>
              <i className="col-span-2 h-2 overflow-hidden rounded bg-[#2f3036]"><em className="block h-full bg-brand" style={{ width: `${Math.min(100, pct(m.n, m.capN))}%` }} /></i>
            </div>
            <div className="mb-3 grid grid-cols-2 gap-x-4">
              <div><small className="block text-[#b9b9b2]">Bag weight</small><b>{m.wt} kg of {m.capKg}</b></div>
              <div><small className="block text-[#b9b9b2]">Custodian</small><b>{custodian(m)}</b></div>
            </div>
            <label className="mt-2.5 flex flex-col gap-1 text-sm text-[#b9b9b2]"><span>Show bag</span>
              <select className="min-h-10 rounded-lg bg-[#222327] px-2 text-white" value={m.no} onChange={(e) => { UI.sel = e.target.value; setTick((t) => t + 1) }}>
                {act.slice(0, 40).map((x) => <option key={x.no} value={x.no}>{x.no} · {s2(x)} · {hubN(x.hub)}</option>)}
              </select>
            </label>
          </div>
        ) : <Empty>No active bags</Empty>}
        <Card title="Bags">
          <Sub>Nested bags and master containers are managed in Nested bags.</Sub>
          <HT cols={['Bag', 'Route', 'Shipments#', 'Status', '']}>
            {act.slice(0, 20).map((x) => (
              <tr key={x.no} className={x === m ? '[&>td]:bg-brand-soft' : ''}>
                <Td className="font-mono">{x.no}<br /><small className="font-sans text-muted">{x.type}</small></Td>
                <Td><small>{x.wh.name} → {hubN(x.hub)}</small></Td>
                <Td num>{x.n}</Td>
                <Td><Badge tone={TONE[s2(x)] ?? 'n'}>{s2(x)}</Badge>{over(x) && <> <Badge tone="r">Overdue</Badge></>}</Td>
                <Td><Button small onClick={() => { UI.sel = x.no; setTick((t) => t + 1) }}>View</Button></Td>
              </tr>
            ))}
          </HT>
        </Card>
      </Grid>
    </>
  )
}

/* ───────────────────────── Bag manifest ───────────────────────── */
export function LiveBagManifest() {
  const L = useBagList()
  const name = useName()
  const [sel, setSel] = useState(UI.mf)
  const M = (L.rows || []).filter((x) => x.seal && x.n).slice(0, 30)
  const m = M.find((x) => x.no === sel) ?? M[0]
  const D = useAsync(() => (m ? bagApi.get(m.no) : Promise.resolve(null)), [m?.no])
  const head = <PageHead title="Bag manifest" sub="Each sealed bag with its contained shipments and the trip that carries it." />
  if (L.err) return <>{head}<ErrCard err={L.err} load={L.load} /></>
  if (!L.rows) return <>{head}<Loading /></>
  if (!m) return <>{head}<Empty>No sealed bags</Empty></>
  const d = D.d
  return (
    <>
      {head}
      <Grid>
        <Card title="Sealed bags">
          <HT cols={['Bag ID', 'Seal', 'Shipments#', 'Trip', '']}>
            {M.map((x) => (
              <tr key={x.no} className={x === m ? '[&>td]:bg-brand-soft' : ''}>
                <Td className="font-mono">{x.no}</Td><Td className="font-mono"><small>{x.seal}</small></Td><Td num>{x.n}</Td>
                <Td className="font-mono">{x.trip?.no || <small className="font-sans">Not loaded</small>}</Td>
                <Td><Button small onClick={() => { UI.mf = x.no; setSel(x.no) }}>Open</Button></Td>
              </tr>
            ))}
          </HT>
        </Card>
        <Card title={`${m.no} manifest`}>
          <div className="mb-3">
            <KV rows={[
              ['Bag ID', <><span className="font-mono">{m.no}</span>{m.asset ? ` · asset ${m.asset}` : ''}</>],
              ['Route', `${m.wh.name} → ${hubN(m.hub)}`],
              ['Seal', m.seal],
              ['Trip ID', m.trip ? <><span className="font-mono">{m.trip.no}</span> · {m.trip.st}</> : 'Not yet loaded'],
              ['Sealed', m.sealedAt ? fT(ms(m.sealedAt)) : NA],
            ]} />
          </div>
          {D.err ? <p className="text-[14.5px] text-muted">{D.err} <LinkBtn onClick={D.load}>Try again</LinkBtn></p> : !d ? <p className="text-[14.5px] text-muted">Loading…</p> : (
            <HT cols={['Shipment', 'Consignee', 'Destination', 'Pieces#', 'Weight#']}>
              {d.items.map((o) => <tr key={o.pkg}><Td><span className="font-mono text-[.88em] font-semibold">{o.awb}</span></Td><Td>{name({ id: o.orderId, cust: o.cust })}</Td><Td>{o.city} {o.pincode}</Td><Td num>{o.pcs}</Td><Td num>{o.wt} kg</Td></tr>)}
            </HT>
          )}
        </Card>
      </Grid>
    </>
  )
}

/* ───────────────────────── Lifecycle ───────────────────────── */
const BOX = { y: 'border-[#c9a227] bg-brand', g: 'border-[#2a9d4b] bg-[#e3f4e8]', r: 'border-[#d64545] bg-[#fbe7e7]', '': 'border-[#c9a227] bg-[#fbf6dd]' }
const Box = ({ n, t, s, to, c = '' }) => (
  <Link to={`${P}${to}`} className={`block w-full max-w-[380px] rounded-lg border-2 px-4 py-2.5 text-center text-ink ${BOX[c]}`}>
    <b className="block font-display text-[26px] font-extrabold leading-none">{n}</b><span className="block font-bold">{t}</span>{s && <small className="text-[#444]">{s}</small>}
  </Link>
)
const Arrow = () => <i className="h-[18px] w-[3px] bg-[#b8962e]" />
export function LiveBagLifecycle() {
  const L = useBagList()
  const head = <PageHead title="Courier bag lifecycle" sub="Every bag from creation to de-bagging, with the checks at each step and discrepancies sent for investigation." />
  if (L.err) return <>{head}<ErrCard err={L.err} load={L.load} /></>
  if (!L.rows) return <>{head}<Loading /></>
  const M = L.rows.filter((m) => m.n || m.st === 'Open')
  const c = {
    open: M.filter((m) => ['Open', 'Held', 'Ready to seal'].includes(m.st)).length,
    seal: M.filter((m) => m.st === 'Sealed').length,
    tr: M.filter((m) => ['Loaded', 'In transit'].includes(m.st)).length,
    rcv: M.filter((m) => m.st === 'Arrived').length,
    done: M.filter((m) => m.st === 'Received').length,
  }
  return (
    <>
      {head}
      <div className="mb-[18px] flex flex-col items-center">
        <Box n={c.open} t="Create courier bag" s="Open or waiting to seal" to="build-board" c="y" /><Arrow />
        <Box n={c.open} t="Scan and consolidate shipments" s="Destination and capacity checked on every scan" to="build-board" /><Arrow />
        <Box n={c.seal} t="Close, seal and manifest" s="Sealed, waiting for a vehicle" to="dynamic-routing" /><Arrow />
        <Box n={c.tr} t="Hub transfer" s="On a trip" to="custody-trail" c="y" /><Arrow />
        <div className="grid w-full max-w-[760px] grid-cols-2 gap-4 border-t-[3px] border-[#b8962e] pt-[18px]">
          <div className="flex justify-center"><Box n={c.rcv} t="Receive and de-bag" s={`${c.done} completed`} to="de-bagging" c="g" /></div>
          <div className="flex justify-center"><Box n={NA} t="Discrepancy investigation" s="Open cases" to="bag-investigation" c="r" /></div>
        </div>
      </div>
      <Card title="Bag register">
        <HT cols={['Bag', 'Type', 'Seal', 'From → to', 'Shipments#', 'Weight#', 'Trip', 'Status']}>
          {M.slice(0, 30).map((m) => {
            const bad = m.rec && (m.rec.seal !== 'intact' || m.rec.got !== m.rec.exp)
            return (
              <tr key={m.no}>
                <Td className="font-mono">{m.no}{m.asset && <><br /><small>{m.asset}</small></>}</Td><Td>{m.type}</Td><Td className="font-mono">{m.seal || NA}</Td>
                <Td>{m.wh.name} → {hubN(m.hub)}</Td><Td num>{m.n}</Td><Td num>{m.wt} kg</Td><Td className="font-mono">{m.trip?.no || NA}</Td>
                <Td><Badge tone={bad ? 'r' : m.st === 'Received' ? 'g' : 'y'}>{bad ? 'Discrepancy' : m.st}</Badge></Td>
              </tr>
            )
          })}
        </HT>
      </Card>
    </>
  )
}

/* ───────────────────────── Ageing ───────────────────────── */
export function LiveBagAgeing() {
  const L = useBagList()
  const head = (n) => <PageHead title={`${n} bags stuck`} sub="Bags that have stayed at one step longer than the limit: open 12 h, waiting to seal 2 h, sealed but not loaded 6 h, arrived but not de-bagged 4 h, or in transit past ETA." />
  if (L.err) return <>{head(0)}<ErrCard err={L.err} load={L.load} /></>
  if (!L.rows) return <>{head(0)}<Loading /></>
  const A = L.rows.map((m) => [m, bagAge(m)]).filter(([, a]) => a).sort((a, b) => b[1].h - a[1].h)
  return (
    <>
      {head(A.length)}
      <Card title="Ageing bags">
        <HT cols={['Bag', 'Where', 'Problem', 'Stuck for', '']}>
          {A.map(([m, a]) => (
            <tr key={m.no} className={a.h > 24 ? '[&>td]:bg-[#fde8ea]' : ''}>
              <Td className="font-mono">{m.no}</Td>
              <Td>{m.st === 'Arrived' ? hubN(m.hub) : m.wh.name}</Td>
              <Td>{a.why}</Td>
              <Td className={a.h > 24 ? 'font-semibold text-accent' : ''}>{a.h < 48 ? `${Math.round(a.h)} h` : `${Math.round(a.h / 24)} d`}</Td>
              <Td>{m.st === 'Sealed' ? <Link to="/transport-management/freight-consolidation" className="font-semibold text-info">Find a vehicle</Link> : null}</Td>
            </tr>
          ))}
        </HT>
      </Card>
    </>
  )
}

/* ───────────────────────── Custody trail ───────────────────────── */
// WMS bag events and the trip / hub receiving, in the reference's custody words and responsible roles
function trail(d) {
  const E = []
  for (const e of d.events) {
    const t = ms(e.t)
    if (e.action === 'CREATED') E.push([t, 'Created', `${d.wh.name}${d.asset ? ` · bag ${d.asset}` : ''}`, 'Dock supervisor'])
    else if (e.action === 'SEALED') E.push([t, 'Sealed', `Seal ${d.seal || e.note}`, 'Dock supervisor'])
    else if (e.action === 'SEAL_APPROVED') {
      const [, who = NA, ph = ''] = e.note.match(/^Approved by (.*?) · photo (.*)$/) || []
      E.push([t, 'Seal approved', `${d.seal} · photo ${ph ? fT(ms(ph)) : NA}`, who])
    }
  }
  if (d.trip?.dep) E.push([ms(d.trip.dep), 'Departed', `${d.trip.veh} · trip seal ${d.trip.seal || NA}`, d.trip.drv || NA])
  if (d.trip?.arr) E.push([ms(d.trip.arr), 'Arrived', `${hubN(d.hub)} · seal ${d.rec?.seal === 'tampered' ? 'MISMATCH' : 'intact'}`, d.trip.drv || NA])
  if (d.rec) E.push([ms(d.rec.at), 'Bag scanned in', hubN(d.hub), 'Hub inbound desk'])
  if (d.rec?.seal === 'tampered') E.push([ms(d.rec.at), 'Seal mismatch at receiving', `Expected ${d.seal}`, 'Receiving supervisor'])
  return E.sort((a, b) => a[0] - b[0])
}
export function LiveCustodyTrail() {
  const L = useBagList()
  const [q, setQ] = useState(UI.cust)
  const pick = (v) => { UI.cust = v; setQ(v) }
  const key = q.trim().toUpperCase()
  const hit = key && (L.rows || []).find((x) => x.no === key || x.asset === key)
  const D = useAsync(() => (hit ? bagApi.get(hit.no) : Promise.resolve(null)), [hit?.no])
  const R = (L.rows || []).filter((x) => x.trip).slice(0, 8)
  return (
    <>
      <PageHead title="Bag custody" sub="Who was responsible for a bag at each handover, from creation to de-bagging." />
      <Card title="Find a bag">
        <Field label="Bag number"><input className={inputCls} placeholder={`e.g. ${R[0]?.no || 'BAG-…'}`} defaultValue={q} key={q} onBlur={(e) => pick(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && pick(e.currentTarget.value)} /></Field>
        {L.err ? <p className="text-[14.5px] text-muted">{L.err} <LinkBtn onClick={L.load}>Try again</LinkBtn></p> : <p className="text-[13.5px] text-muted">Recent: {R.map((x, i) => <span key={x.no}>{i > 0 && ' · '}<LinkBtn className="font-mono" onClick={() => pick(x.no)}>{x.no}</LinkBtn></span>)}</p>}
      </Card>
      {hit && D.d ? (
        <Card title={`${D.d.no}${D.d.asset ? ` · ${D.d.asset}` : ''} · ${hubN(D.d.hub)}`}><Timeline events={trail(D.d)} /></Card>
      ) : hit && D.err ? <p className="font-semibold text-accent">{D.err}</p> : q && L.rows && !hit ? <p className="font-semibold text-accent">No bag found</p> : null}
    </>
  )
}


/* ───────────────────────── Discrepancy investigation ───────────────────────── */
// cases from the server (Backend src/dms/services/bagCases.js): receiving seal / count exceptions and late trips open
// them; Report a lost bag opens one by hand. Same card, owner list and resolutions as the reference.
function CaseTrail({ no }) {
  const [open, setOpen] = useState(false)
  const D = useAsync(() => (open ? bagApi.get(no) : Promise.resolve(null)), [open, no])
  return (
    <details className="mb-2" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer font-semibold">Custody trail</summary>
      <div className="mt-2">{D.d ? <Timeline events={trail(D.d)} /> : D.err ? <p className="text-[13.5px] text-muted">{D.err}</p> : null}</div>
    </details>
  )
}
export function LiveBagInvestigation({ readOnly }) {
  const toast = useToast()
  const run = useRun()
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const [own, setOwn] = useState({})
  const load = useCallback(() => { setErr(''); bagCaseApi.list().then(setD, (e) => setErr(e.message || 'Could not load cases')) }, [])
  useEffect(() => { load() }, [load])
  const C = (d?.rows || []).slice().reverse()
  const owners = d?.owners || []
  const types = d?.types || []
  const lost = (raw) => {
    const v = raw.trim().toUpperCase()
    if (!v) return
    if (readOnly) return toast('Not allowed for this role', true)
    run(async () => {
      try {
        await bagCaseApi.lost(v)
        toast('Lost bag case opened')
        load()
      } catch (e) { toast(e.status === 404 ? 'Bag not found' : e.message, true) }
    })
  }
  const act = (fn, msg) => run(async () => {
    try { await fn(); if (msg) toast(msg); load() } catch (e) { toast(e.message, true); load() }
  })
  return (
    <>
      <PageHead title="Discrepancy investigation" sub="Tamper, missing shipment, misroute and lost bag cases with the custody trail, an owner and a resolution." />
      {err && <Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card>}
      <Kpis items={[
        { v: C.filter((c) => c.st === 'Open').length, l: 'Open', tone: 'r' },
        { v: C.filter((c) => c.st === 'Investigating').length, l: 'Investigating' },
        { v: C.filter((c) => c.st === 'Closed').length, l: 'Closed' },
        ...types.map((t) => ({ v: C.filter((c) => c.type === t).length, l: t })),
      ]} />
      {!readOnly && (
        <div className="mb-3 max-w-[260px]">
          <Field label="Report a lost bag"><input className={inputCls} placeholder="Bag number, e.g. BG3120" onBlur={(e) => { lost(e.target.value); e.target.value = '' }} onKeyDown={(e) => { if (e.key === 'Enter') { lost(e.currentTarget.value); e.currentTarget.value = '' } }} /></Field>
        </div>
      )}
      {C.map((c) => (
        <Card key={c.id} title={`${c.id} · ${c.type} · ${c.bag}`}>
          <p className="mb-2"><Badge tone={c.st === 'Closed' ? 'g' : c.st === 'Open' ? 'r' : 'y'}>{c.st}</Badge> {c.note}{c.own && ` · owner ${c.own}`}</p>
          <CaseTrail no={c.bag} />
          <ul className="mb-2 text-sm">{c.log.map((l, i) => <li key={i} className="border-b border-line py-1"><small className="text-muted">{fT(ms(l.at))}</small> {l.text}</li>)}</ul>
          {c.st !== 'Closed' ? !readOnly && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {!c.own && (
                <>
                  <select aria-label="Owner" className="min-h-9 max-w-[240px] rounded-md border border-line px-2" value={own[c.id] ?? owners[0] ?? ''} onChange={(e) => setOwn({ ...own, [c.id]: e.target.value })}>{owners.map((o) => <option key={o}>{o}</option>)}</select>
                  <Button small onClick={() => act(() => bagCaseApi.assign(c.id, own[c.id] ?? owners[0]))}>Assign</Button>
                </>
              )}
              {(d?.resolutions || []).map((r) => <Button key={r} small onClick={() => act(() => bagCaseApi.close(c.id, r), `${c.id} closed`)}>{r}</Button>)}
            </div>
          ) : <p className="mt-1.5 font-semibold text-ok">{c.res}</p>}
        </Card>
      ))}
    </>
  )
}
