/* Live Hub operations screens for the Delivez hubs' own records: Hub master, docks, gate and yard, unloading,
   cross-docking and hub inventory (see Backend src/dms/services/hubYard.js). Text and flow follow the sample screens. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { hubOpsApi } from '@/services/dmsApi.js'
import { Badge, Button, Card, Chip, Empty, Field, Kpis, LinkBtn, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD, fT, plural } from '@/utils/format.js'
import { ago } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { HT, Sub } from './parts.jsx'
import { BUS6, HCAT } from '@/data/hub.js'

export function useLoad(fn) {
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
  // data loaded for another hub is not shown while the new one loads
  return { data: data?.fn === fn ? data.d : null, err, load, setData: (d) => setData({ fn, d }) }
}
export const Waiting = ({ title, err, load }) => <><PageHead title={title} /><Card><p className="text-[14.5px] text-muted">{err ? <>{err} <LinkBtn onClick={load}>Try again</LinkBtn></> : 'Loading…'}</p></Card></>

/* ───────── Hub master ───────── */
const getMaster = () => hubOpsApi.hubMaster()

export function LiveHubMaster({ readOnly }) {
  const toast = useToast()
  const { data, err, load, setData } = useLoad(getMaster)
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({})
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  if (!data) return <Waiting title="Hub master" err={err} load={load} />
  const L = data.hubs
  const open = (h) => {
    setF({ code: h.code, cat: h.category, hours: h.hours, docks: h.docks ?? '', biz: [...h.businesses], secure: h.secure, cold: h.cold })
    setMsg('')
    setDlg(h)
  }
  const save = async () => {
    if (!f.biz.length) return setMsg('A hub must serve at least one business')
    setBusy(true)
    try {
      const h = await hubOpsApi.saveHubProfile(dlg.id, { category: f.cat, hours: f.hours.trim(), businesses: BUS6.map(([b]) => b).filter((b) => f.biz.includes(b)), secure: !!f.secure, cold: !!f.cold })
      setData({ ...data, hubs: data.hubs.map((x) => (x.id === h.id ? h : x)) })
      setDlg(null)
      toast('Hub master updated')
    } catch (e) {
      setMsg(e.message || 'Could not save')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHead title="Hub master" sub="Every Delivez facility with its code, location, category, operating hours and the businesses it serves." />
      <Card title={L.length === 1 ? '1 facility' : `${L.length} facilities`}>
        {L.length ? (
          <Table cols={['Hub code', 'Name and location', 'Category', 'Operating hours', 'Area#', 'Docks#', 'Supported businesses', '']}>
            {L.map((h) => (
              <tr key={h.id}>
                <Td className="font-mono">{h.code || '—'}</Td>
                <Td><b>{h.name}</b><br /><small className="text-muted">{[h.address, h.lat != null && h.lng != null ? `${h.lat.toFixed(2)}, ${h.lng.toFixed(2)}` : ''].filter(Boolean).join(' · ') || '—'}</small></Td>
                <Td>{h.category}{h.secure && <> <Chip>Secure</Chip></>}{h.cold && <> <Chip>Cold</Chip></>}</Td>
                <Td>{h.hours || '—'}</Td>
                <Td num>{h.area != null ? `${h.area.toLocaleString('en-IN')} sq ft` : '—'}</Td>
                <Td num>{h.docks ?? '—'}</Td>
                <Td><small>{BUS6.filter((b) => h.businesses.includes(b[0])).map((b) => b[1].replace('Delivez ', '')).join(', ')}</small></Td>
                <Td>{!readOnly && <Button small onClick={() => open(h)}>Edit</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>Nothing to show in this scope</Empty>}
      </Card>
      {dlg && (
        <Modal title={`Edit ${dlg.name}`} onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={save} disabled={busy}>Save</Button></>}>
          <div className="grid grid-cols-2 gap-x-3">
            {/* hub code and dock doors are kept in Hub Management */}
            <Field label="Hub code"><input className={inputCls} value={f.code} readOnly disabled /></Field>
            <Field label="Category"><select className={inputCls} value={f.cat} onChange={(e) => setF({ ...f, cat: e.target.value })}>{Object.values(HCAT).map((c) => <option key={c}>{c}</option>)}</select></Field>
            <Field label="Operating hours"><input className={inputCls} maxLength={40} value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} /></Field>
            <Field label="Docks"><input type="number" className={inputCls} value={f.docks} readOnly disabled /></Field>
          </div>
          <p className="mb-1 text-[13.5px] text-muted">Supported businesses</p>
          <div className="mb-3 grid grid-cols-2 gap-1">
            {BUS6.map(([b, n]) => (
              <label key={b} className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-ink" checked={f.biz.includes(b)} onChange={(e) => setF({ ...f, biz: e.target.checked ? [...f.biz, b] : f.biz.filter((x) => x !== b) })} />{n}</label>
            ))}
          </div>
          <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-ink" checked={!!f.secure} onChange={(e) => setF({ ...f, secure: e.target.checked })} />Secure zone</label>
          <label className="mt-1 flex items-center gap-2"><input type="checkbox" className="size-4 accent-ink" checked={!!f.cold} onChange={(e) => setF({ ...f, cold: e.target.checked })} />Cold chain room</label>
          {msg && <p className="mt-2 font-semibold text-accent">{msg}</p>}
        </Modal>
      )}
    </>
  )
}

/* ───────── hub picker (Delivez hubs in scope); Dock management keeps its own choice, Gate and yard share one ───────── */
const selCls = 'min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px]'
const DOCK_KEY = 'dms_hub_dock_fac'
const YARD_KEY = 'dms_hub_yard_fac'
export function useHubBoard(key, fetcher) {
  const [sel, setSel] = useState(() => sessionStorage.getItem(key) || '')
  const fn = useCallback(async () => {
    try {
      return await fetcher(sel || undefined)
    } catch (e) {
      // a hub kept from an earlier scope: fall back to the first hub in scope
      if (sel && e.status === 404) { sessionStorage.removeItem(key); return fetcher(undefined) }
      throw e
    }
  }, [sel, key, fetcher])
  const r = useLoad(fn)
  const pick = (v) => { sessionStorage.setItem(key, v); setSel(v) }
  return { ...r, pick }
}
export function HubPick({ hubs, value, onPick, bare }) {
  const sel = <select aria-label="Facility" className={selCls} value={value} onChange={(e) => onPick(e.target.value)}>{hubs.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select>
  if (bare) return sel
  return <label className="mb-3.5 flex max-w-[320px] flex-col gap-1 text-[13.5px] text-muted">Facility{sel}</label>
}
export const NoHub = ({ title, sub }) => <><PageHead title={title} sub={sub} /><Card><Empty>Nothing to show in this scope</Empty></Card></>

/* ───────── Dock management ───────── */
const getDocks = (hubId) => hubOpsApi.docks(hubId)
const BLK = { Loading: 'bg-[#6edb9c]', Receiving: 'bg-brand' }
const hm = (t) => new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })
const dayStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() }
const DOCK_SUB = 'Loading and unloading appointments per dock, booked in 15-minute steps without overlaps.'

export function LiveDockManagement({ readOnly }) {
  const toast = useToast()
  const { data, err, load, pick } = useHubBoard(DOCK_KEY, getDocks)
  const [busy, setBusy] = useState(false)
  if (!data) return <Waiting title="Dock management" err={err} load={load} />
  if (!data.hub) return <NoHub title="Dock management" sub={DOCK_SUB} />
  const mine = data.appts
  const docks = data.docks
  const day0 = dayStart()
  // Board window: 5 hours from max(6, now - 1)
  const h0 = Math.max(6, new Date().getHours() - 1)
  const w0 = day0 + h0 * 36e5
  const h1 = h0 + 5
  const w1 = w0 + 5 * 36e5
  const hh = (h) => `${String(h % 24).padStart(2, '0')}:00`
  const pct = (t) => ((Math.min(Math.max(t, w0), w1) - w0) / (w1 - w0)) * 100
  const blocks = mine.map((a) => ({ dock: Math.max(0, docks.indexOf(a.dock)), s: a.s, e: a.e, k: a.kind === 'Loading' ? 'Loading' : 'Receiving', label: a.trip })).filter((b) => b.e > w0 && b.s < w1)
  // The board keeps 5 rows: docks with a booking in the window first, then the lowest free docks.
  // Occupied and Available count every dock of the hub.
  const busyIdx = [...new Set(blocks.map((b) => b.dock))].sort((a, b) => a - b)
  const rows = [...busyIdx, ...docks.map((_, i) => i).filter((i) => !busyIdx.includes(i))].slice(0, Math.min(5, docks.length)).sort((a, b) => a - b)
  const nowX = pct(Date.now())
  const occupied = docks.filter((_, d) => blocks.some((b) => b.dock === d && b.s <= Date.now() && b.e > Date.now())).length
  const run = async (p, ok) => {
    setBusy(true)
    try { const r = await p; if (ok) toast(ok(r)) } catch (e) { toast(e.message || 'Could not save', true) } finally { setBusy(false); load() }
  }
  const book = (t) => run(hubOpsApi.bookDock(data.hub.id, t.ref, t.kind), (a) => `${a.no}: dock ${a.dock} · ${fT(a.s)}`)

  return (
    <>
      <PageHead title="Dock management" sub={DOCK_SUB} />
      <HubPick hubs={data.hubs} value={data.hub.id} onPick={pick} />
      <div className="mb-3.5 rounded-[10px] bg-[#111214] p-4 text-[#f1f1ee]">
        <h3 className="font-display text-lg font-bold">Dock scheduling board</h3>
        <small className="text-[#b9b9b2]">{data.hub.name} · {h1 > 24 ? 'today and tomorrow' : 'today'} · {hh(h0)}–{hh(h1)}</small>
        <div className="my-3.5 grid grid-cols-[80px_1fr] items-center gap-2.5">
          <span />
          <div className="relative h-5">{[0, 1, 2, 3, 4].map((i) => <span key={i} className="absolute text-xs text-[#b9b9b2]" style={{ left: `${i * 20}%` }}>{hh(h0 + i)}</span>)}</div>
          {rows.map((d) => (
            <div key={d} className="contents">
              <b className="text-sm">Dock {String(d + 1).padStart(2, '0')}</b>
              <div className="relative h-10 rounded-lg bg-[#222327]">
                {[0, 1, 2, 3, 4].map((i) => <i key={i} className="absolute -bottom-1.5 -top-1.5 border-l border-[#3a3b40]" style={{ left: `${i * 20}%` }} />)}
                {blocks.filter((b) => b.dock === d).map((b, i) => (
                  <span key={i} title={`${b.k} ${hm(b.s)}–${hm(b.e)}${b.label ? ` · ${b.label}` : ''}`} className={`absolute bottom-[3px] top-[3px] flex items-center justify-center overflow-hidden whitespace-nowrap rounded-[7px] px-1 text-xs text-ink ${BLK[b.k] ?? 'bg-brand'}`} style={{ left: `${pct(b.s)}%`, width: `${Math.max(2, pct(b.e) - pct(b.s))}%` }}>{b.label ?? b.k}</span>
                ))}
                {nowX > 0 && nowX < 100 && <em className="absolute -bottom-2 -top-2 border-l-2 border-[#ff6b6b]" style={{ left: `${nowX}%` }} />}
              </div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-3">
          <div><small className="block text-[#b9b9b2]">Occupied</small><b className="text-xl text-brand">{occupied}</b></div>
          <div><small className="block text-[#b9b9b2]">Available</small><b className="text-xl text-[#6edb9c]">{docks.length - occupied}</b></div>
          <div><small className="block text-[#b9b9b2]">Waiting</small><b className="text-xl">{data.waiting}</b></div>
        </div>
      </div>
      <Card title={`Needs an appointment · ${data.need.length}`}>
        <HT cols={['Trip', 'Type', 'Vehicle', 'Ready / ETA', '']}>
          {data.need.map((t) => <tr key={t.ref + t.kind}><Td className="font-mono">{t.ref}</Td><Td>{t.kind}</Td><Td>{[t.veh, t.vt].filter(Boolean).join(' · ') || '—'}</Td><Td>{t.at ? fT(t.at) : '—'}</Td><Td>{!readOnly && <Button small variant="primary" disabled={busy} onClick={() => book(t)}>Book dock</Button>}</Td></tr>)}
        </HT>
      </Card>
      <Card title="Today">
        <div className="overflow-x-auto">
          <table className="border-collapse text-xs">
            <thead><tr><th className="border border-line p-1">Dock</th>{Array.from({ length: 17 }, (_, i) => <th key={i} className="min-w-[34px] border border-line p-1">{String(6 + i).padStart(2, '0')}</th>)}</tr></thead>
            <tbody>
              {docks.map((d) => (
                <tr key={d}>
                  <td className="border border-line p-1 font-bold">{d}</td>
                  {Array.from({ length: 17 }, (_, i) => {
                    const s = day0 + (6 + i) * 36e5
                    const a = mine.find((x) => x.dock === d && x.s < s + 36e5 && x.e > s)
                    const start = a && a.s >= s && a.s < s + 36e5
                    return <td key={i} title={a ? `${a.kind} ${a.trip}` : ''} className={`border border-line p-1 text-center ${a ? (a.kind === 'Loading' ? 'bg-brand-soft' : 'bg-[#dbe8ff]') : ''}`}>{start && <small className="font-mono">{a.trip}</small>}</td>
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[13.5px]"><span className="rounded-md border border-line bg-brand-soft px-1.5 text-xs font-semibold">Loading</span> <span className="rounded-md border border-line bg-[#dbe8ff] px-1.5 text-xs font-semibold">Unloading</span></p>
      </Card>
      <Card title="Appointments">
        <HT cols={['Ref', 'Dock', 'Type', 'Trip', 'Window', 'Status', '']}>
          {mine.slice().sort((a, b) => a.s - b.s).map((a) => (
            <tr key={a.no}>
              <Td className="font-mono">{a.no}</Td><Td><b>{a.dock}</b></Td><Td>{a.kind}</Td><Td className="font-mono">{a.trip}</Td>
              <Td>{hm(a.s)}–{hm(a.e)}{new Date(a.s).toDateString() !== new Date().toDateString() && ` · ${fD(a.s)}`}</Td>
              <Td><Badge tone={a.st === 'Done' ? 'g' : a.st === 'Checked in' ? 'b' : 'y'}>{a.st}</Badge></Td>
              <Td>{!readOnly && (a.st === 'Booked' ? <Button small disabled={busy} onClick={() => run(hubOpsApi.apptCheckIn(a.no))}>Check in</Button> : a.st === 'Checked in' ? <Button small disabled={busy} onClick={() => run(hubOpsApi.apptDone(a.no))}>Done</Button> : null)}</Td>
            </tr>
          ))}
        </HT>
      </Card>
    </>
  )
}

/* ───────── Gate and yard workflow ───────── */
const getYard = (hubId) => hubOpsApi.yard(hubId)
const GATE_BTN = ['Record gate entry', 'Security check', 'Add to queue', 'Allocate parking', 'Assign dock', 'Mark loading or unloading done', 'Clear for exit']
const GATE_ACT = ['gate-in', 'security', 'queue', 'park', 'dock', 'done', 'exit']
const avg = (L) => (L.length ? Math.round(L.reduce((a, b) => a + b, 0) / L.length) : 0)
const vehOf = (t) => t.visit?.vehicle || t.veh || t.ref
const GATE_SUB = 'Gate entry, security verification, queue, parking, dock assignment, loading or unloading, waiting-time analysis and gate exit clearance.'

export function LiveGateYard({ readOnly }) {
  const toast = useToast()
  const { data, err, load, pick } = useHubBoard(YARD_KEY, getYard)
  const [dlg, setDlg] = useState(null)
  const [ck, setCk] = useState([])
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  if (!data) return <Waiting title="Gate and yard workflow" err={err} load={load} />
  if (!data.hub) return <NoHub title="Gate and yard workflow" sub={GATE_SUB} />
  const list = data.trips
  const hist = data.history
  const m = (a, b) => Math.round((b - a) / 6e4)
  const stepOf = (t) => t.visit?.step ?? 0
  const steps = list.map(stepOf)
  const send = async (t, action, checks) => {
    setBusy(true)
    try {
      const r = await hubOpsApi.yardStep({ hubId: data.hub.id, tripRef: t.ref, direction: t.dir, action, checks })
      toast(r.message)
      setDlg(null)
    } catch (e) {
      // a checklist not complete stays in the dialog; anything else closes it
      if (checks && e.status === 422) { setBusy(false); return setMsg(e.message) }
      setDlg(null)
      toast(e.message || 'Could not save', true)
    }
    setBusy(false)
    load()
  }
  const next = (t) => {
    const s = stepOf(t)
    if (s === 1 || s === 6) { setCk([]); setMsg(''); return setDlg({ k: s === 1 ? 'sec' : 'exit', t }) }
    send(t, GATE_ACT[s])
  }
  const L = dlg ? (dlg.k === 'sec' ? data.security : data.exit) : []

  return (
    <>
      <PageHead title="Gate and yard workflow" sub={GATE_SUB} actions={<HubPick bare hubs={data.hubs} value={data.hub.id} onPick={pick} />} />
      <Kpis items={[
        { v: steps.filter((s) => s <= 1).length, l: 'At the gate' }, { v: steps.filter((s) => s >= 2 && s <= 4).length, l: 'Queued or parked' }, { v: steps.filter((s) => s === 5).length, l: 'At a dock' },
        { v: `${avg(hist.map((h) => m(h.gin, h.dk)))} min`, l: 'Average wait for a dock' }, { v: `${avg(hist.map((h) => m(h.dk, h.ld)))} min`, l: 'Average dock time' }, { v: `${avg(hist.map((h) => m(h.gin, h.out)))} min`, l: 'Average turnaround' },
      ]} />
      <Card title="Vehicles">
        {list.length ? list.map((t) => {
          const y = t.visit
          const s = stepOf(t)
          const qn = y?.qt && !y.dock ? list.filter((x) => x.visit?.qt && !x.visit.dock && x.visit.qt <= y.qt).length : 0
          return (
            <div key={t.dir + t.ref} className="border-b border-line py-3">
              <div className="flex flex-wrap items-center gap-2">
                <b className="font-mono">{vehOf(t)}</b>
                <small className="text-muted">{[t.vt, t.drv, t.ref, t.dir].filter(Boolean).join(' · ')}</small>
                {qn > 0 && <Badge tone="y">Queue #{qn}</Badge>}
                {y?.bay && <Chip>Bay {y.bay}</Chip>}
                {y?.dock && <Chip>Dock {y.dock}</Chip>}
              </div>
              <div className="my-2 flex flex-wrap gap-1">
                {data.steps.map((g, i) => <span key={g} className={`rounded-full px-2 py-0.5 text-xs ${i < s ? 'bg-[#e1f4ea] text-ok' : i === s ? 'bg-brand-soft font-bold' : 'bg-panel-2 text-muted'}`}>{g}</span>)}
              </div>
              {!readOnly && s < 7 && <Button small variant={s === 1 || s === 6 ? 'yellow' : 'primary'} disabled={busy} onClick={() => next(t)}>{GATE_BTN[s]}</Button>}
            </div>
          )
        }) : <Empty>No vehicles expected or inside</Empty>}
      </Card>
      <Card title="Waiting-time analysis">
        <Sub>Waits over an hour for a dock are highlighted.</Sub>
        <HT cols={['Vehicle', 'Direction', 'Gate in', 'Wait for dock#', 'At dock#', 'Turnaround#']}>
          {hist.slice(0, 20).map((h, i) => (
            <tr key={i}><Td className="font-mono"><small>{h.veh}</small></Td><Td>{h.dir}</Td><Td className="whitespace-nowrap">{fT(h.gin)}</Td><Td num className={m(h.gin, h.dk) > 60 ? 'font-semibold text-accent' : ''}>{m(h.gin, h.dk)} min</Td><Td num>{m(h.dk, h.ld)} min</Td><Td num>{m(h.gin, h.out)} min</Td></tr>
          ))}
        </HT>
      </Card>
      {dlg && (
        <Modal
          title={dlg.k === 'sec' ? `Security check · ${vehOf(dlg.t)}` : `Gate exit clearance · ${vehOf(dlg.t)}`}
          onClose={() => setDlg(null)}
          footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" disabled={busy} onClick={() => {
            if (ck.length < L.length) return setMsg(dlg.k === 'sec' ? 'Every security check must pass. Hold the vehicle at the gate if any fails.' : 'Complete every exit check')
            send(dlg.t, dlg.k === 'sec' ? 'security' : 'exit', ck)
          }}>{dlg.k === 'sec' ? 'Pass security' : 'Clear for exit'}</Button></>}
        >
          {L.map((c) => (
            <label key={c} className="flex cursor-pointer items-center gap-2.5 py-1"><input type="checkbox" className="size-4 accent-ink" checked={ck.includes(c)} onChange={(e) => setCk(e.target.checked ? [...ck, c] : ck.filter((x) => x !== c))} />{c}</label>
          ))}
          {msg && <p role="alert" className="mt-2 text-sm font-semibold text-accent">{msg}</p>}
        </Modal>
      )}
    </>
  )
}

/* ───────── Yard management ───────── */
const YARD_SUB = 'Vehicles at the gate, in the yard, on parking bays and at docks, with entry and exit times.'
const tOnly = (t) => fT(t).split(', ')[1] ?? fT(t)

export function LiveYardManagement({ readOnly }) {
  const toast = useToast()
  const { data, err, load, pick } = useHubBoard(YARD_KEY, getYard)
  const [busy, setBusy] = useState(false)
  if (!data) return <Waiting title="Yard management" err={err} load={load} />
  if (!data.hub) return <NoHub title="Yard management" sub={YARD_SUB} />
  const list = data.trips
  const occ = list.filter((t) => t.visit?.bay && !t.visit.out && !t.visit.dock).map((t) => ({ t, bay: t.visit.bay }))
  const state = (t) => {
    const y = t.visit
    if (y?.dock) return `At dock ${y.dock}`
    if (y?.bay) return `Parked ${y.bay}`
    if (y?.in) return 'Inside gate'
    return t.dir === 'Inbound' && t.st === 'Departed' ? 'Expected' : 'At gate'
  }
  const send = async (t, action) => {
    setBusy(true)
    try { toast((await hubOpsApi.yardStep({ hubId: data.hub.id, tripRef: t.ref, direction: t.dir, action })).message) } catch (e) { toast(e.message || 'Could not save', true) }
    setBusy(false)
    load()
  }

  return (
    <>
      <PageHead title="Yard management" sub={YARD_SUB} />
      <HubPick hubs={data.hubs} value={data.hub.id} onPick={pick} />
      <Kpis items={[{ v: list.filter((t) => !t.visit?.in).length, l: 'At gate or expected' }, { v: list.filter((t) => t.visit?.in).length, l: 'Inside' }, { v: `${occ.length} / ${data.bays.length}`, l: 'Parking bays used' }, { v: data.atDocks, l: 'At docks' }]} />
      <Card title="Vehicles">
        <Sub>Outbound vehicles leave through the trip dispatch; inbound vehicles gate out after unloading.</Sub>
        <HT cols={['Vehicle', 'Trip', 'Direction', 'Gate in', 'Location', '']}>
          {list.map((t) => {
            const y = t.visit
            return (
              <tr key={t.dir + t.ref}>
                <Td className="font-mono">{vehOf(t)}<br /><small className="font-sans text-muted">{[t.vt, t.drv].filter(Boolean).join(' · ') || '—'}</small></Td>
                <Td className="font-mono">{t.ref}</Td>
                <Td>{t.dir}</Td>
                <Td>{y?.in ? tOnly(y.in) : '—'}</Td>
                <Td>{state(t)}</Td>
                <Td>
                  {!readOnly && (
                    <div className="flex flex-nowrap gap-1.5">
                      {!y?.in && !(t.dir === 'Inbound' && t.st === 'Departed') && <Button small variant="primary" disabled={busy} onClick={() => send(t, 'yard-in')}>Gate in</Button>}
                      {y?.in && !y.dock && <Button small disabled={busy} onClick={() => send(t, 'send-dock')}>Send to dock</Button>}
                      {y?.in && (t.dir === 'Inbound' || t.st !== 'Planned') && <Button small disabled={busy} onClick={() => send(t, 'gate-out')}>Gate out</Button>}
                    </div>
                  )}
                </Td>
              </tr>
            )
          })}
        </HT>
      </Card>
      <Card title="Parking bays">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-1.5">
          {data.bays.map((b) => {
            const y = occ.find((x) => x.bay === b)
            return <div key={b} className={`rounded-lg border-[1.5px] px-2 py-1.5 text-xs ${y ? 'border-ink bg-brand-soft' : 'border-dashed border-line'}`}><b className="block font-mono">{b}</b>{y ? vehOf(y.t) : 'Free'}</div>
          })}
        </div>
      </Card>
    </>
  )
}

/* ───────── Unloading (WMS trips coming to the hub) ───────── */
const getUnload = (hubId) => hubOpsApi.unloading(hubId)
const UNL_SUB = 'Dock allocation, unload sequence and package condition for every vehicle arriving at the hub.'

export function LiveUnloading({ readOnly }) {
  const toast = useToast()
  const { data, err, load, pick } = useHubBoard('dms_hub_unl_fac', getUnload)
  const [busy, setBusy] = useState(false)
  if (!data) return <Waiting title="Unloading" err={err} load={load} />
  if (!data.hub) return <NoHub title="Unloading" sub={UNL_SUB} />
  const run = async (p, msg) => {
    setBusy(true)
    try { const r = await p; if (msg) toast(msg(r)) } catch (e) { toast(e.message || 'Could not save', true) }
    setBusy(false)
    load()
  }
  const save = (t, body) => run(hubOpsApi.saveUnload(t.ref, { hubId: data.hub.id, ...body }))

  return (
    <>
      <PageHead title="Unloading" sub={UNL_SUB} actions={<HubPick bare hubs={data.hubs} value={data.hub.id} onPick={pick} />} />
      {data.trips.length ? data.trips.map((t) => {
        const arrived = t.st === 'Arrived'
        return (
          <Card key={t.ref} title={<><span className="font-mono">{t.ref}</span>{t.veh && <> · {t.veh}</>}</>} action={
            <div className="flex items-center gap-2">
              <select aria-label="Dock" disabled={readOnly || !!t.done || busy} className="min-h-9 rounded-lg border border-line px-2" value={t.dock} onChange={(e) => save(t, { dock: e.target.value })}>
                <option value="">Allocate dock</option>
                {data.docks.map((d) => <option key={d}>{d}</option>)}
              </select>
              {t.done ? <Badge tone="g">Unloaded</Badge> : !readOnly && <Button small variant="primary" disabled={!t.dock || !arrived || busy} onClick={() => run(hubOpsApi.completeUnload(t.ref, data.hub.id), (r) => `${r.trip} unloaded at ${r.dock}`)}>Unloading complete</Button>}
            </div>
          }>
            <p className="-mt-1.5 mb-2 text-[13.5px] text-muted">{arrived ? `Arrived ${t.arr ? fT(t.arr) : '—'}` : `Dispatched ${t.dep ? fT(t.dep) : '—'}`} · {plural(t.bags.length, 'bag')} · {t.wt} kg · seal {t.sealOk === false ? <span className="text-accent">exception</span> : arrived ? 'intact' : 'to check'}</p>
            <HT cols={['Order', 'Bag', 'Destination', 'Weight#', 'Condition']}>
              {t.bags.map((b, i) => (
                <tr key={b.no}>
                  <Td num>{i + 1}</Td>
                  <Td className="font-mono">{b.no} {b.exp && <Badge tone="y">Express</Badge>}</Td>
                  <Td>{b.dest || '—'}</Td>
                  <Td num>{b.wt} kg</Td>
                  <Td>
                    <select aria-label="Condition" className="min-h-8 rounded-md border border-line px-1.5 text-sm" disabled={readOnly || !!t.done || busy} value={t.cond[b.no] ?? 'Good'} onChange={(e) => save(t, { bagNo: b.no, condition: e.target.value })}>
                      {data.conditions.map((c) => <option key={c}>{c}</option>)}
                    </select>
                  </Td>
                </tr>
              ))}
            </HT>
            <p className="mt-2 text-[13px] text-muted">Express bags come off first, then heaviest first.{!arrived && ' Unloading starts when the vehicle arrives.'}</p>
          </Card>
        )
      }) : <Empty>No vehicles arriving at this hub. Choose a delivery station or gateway hub.</Empty>}
    </>
  )
}

/* ───────── Cross-docking ───────── */
const getCross = () => hubOpsApi.crossDock()

export function LiveCrossDocking({ readOnly }) {
  const toast = useToast()
  const { data, err, load } = useLoad(getCross)
  const [busy, setBusy] = useState(false)
  if (!data) return <Waiting title="Cross-docking" err={err} load={load} />
  const k = data.kpis
  const go = async (r) => {
    setBusy(true)
    try { await hubOpsApi.crossDockBag(r.bag); toast(`${r.bag} moved to outbound shuttle unopened`) } catch (e) { toast(e.message || 'Could not save', true) }
    setBusy(false)
    load()
  }

  return (
    <>
      <PageHead title="Cross-docking" sub="Bags arriving at a gateway that are already built for a single station move straight to the outbound shuttle without being opened or re-sorted." />
      <Kpis items={[{ v: k.eligible, l: 'Eligible bags' }, { v: k.done, l: 'Cross-docked' }, { v: k.avgDwell != null ? `${k.avgDwell} min` : '—', l: 'Average dwell' }, { v: k.sort, l: 'Need sorting' }]} />
      <Card title="Inbound to outbound">
        <HT cols={['Bag', 'Arrived on', 'At', 'To station', 'Outbound shuttle', 'Status', '']}>
          {data.rows.map((r) => (
            <tr key={`${r.at.id}-${r.bagId}`}>
              <Td className="font-mono">{r.bag}</Td>
              <Td className="font-mono">{r.trip}<br /><small className="font-sans text-muted">{r.arr ? fT(r.arr) : '—'}</small></Td>
              <Td>{r.at.name}</Td>
              <Td>{r.to ? r.to.name : <small className="text-muted">Mixed stations</small>}</Td>
              <Td className="font-mono">{(r.eligible || r.xd) && r.shuttle ? r.shuttle : '—'}</Td>
              <Td>{r.xd ? <Badge tone="g">Cross-docked · {r.xd.dw} min</Badge> : r.eligible ? <Badge tone="y">Eligible</Badge> : <Badge>Sort at hub</Badge>}</Td>
              <Td>{!readOnly && r.eligible && !r.xd && <Button small variant="primary" disabled={busy} onClick={() => go(r)}>Transfer to shuttle</Button>}</Td>
            </tr>
          ))}
        </HT>
      </Card>
    </>
  )
}

/* ───────── Hub inventory ───────── */
const getInv = (hubId) => hubOpsApi.hubInventory(hubId)
const INV_SUB = 'Reusable bags, pallets, cages, seals and scanning equipment held at the hub, with minimum stock and replenishment.'

export function LiveHubInventory({ readOnly }) {
  const toast = useToast()
  const { data, err, load, pick } = useHubBoard('dms_hub_inv_fac', getInv)
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({})
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  if (!data) return <Waiting title="Hub inventory" err={err} load={load} />
  if (!data.hub) return <NoHub title="Hub inventory" sub={INV_SUB} />
  const A = new Map(data.assets.map((a) => [a.type, a]))
  const avail = (x) => x.total - x.inUse - x.damaged
  const free = (x) => Math.round(x.minimum * 0.4)
  const low = (x) => avail(x) < free(x)
  const replenish = async (c) => {
    setBusy(true)
    try { await hubOpsApi.replenishAsset(data.hub.id, c); toast('Replenishment requested from the regional pool') } catch (e) { toast(e.message || 'Could not save', true) }
    setBusy(false)
    load()
  }
  const open = (c, n) => {
    const x = A.get(c)
    // a replenishment on its way is counted in when it arrives
    setF({ total: String(x.total + x.requested), inUse: String(x.inUse), damaged: String(x.damaged) })
    setMsg('')
    setDlg({ c, n })
  }
  const save = async () => {
    const num = (v) => (v === '' ? NaN : Number(v))
    const [t, u, d] = [num(f.total), dlg.c === 'bag' ? 0 : num(f.inUse), num(f.damaged)]
    if (![t, u, d].every((v) => Number.isInteger(v) && v >= 0)) return setMsg('Enter whole numbers, 0 or more.')
    setBusy(true)
    try {
      await hubOpsApi.countAsset({ hubId: data.hub.id, type: dlg.c, total: t, inUse: u, damaged: d })
      setDlg(null)
      toast('Count recorded')
      load()
    } catch (e) {
      setMsg(e.message || 'Could not save')
    }
    setBusy(false)
  }

  return (
    <>
      <PageHead title="Hub inventory" sub={INV_SUB} actions={<HubPick bare hubs={data.hubs} value={data.hub.id} onPick={pick} />} />
      <Kpis items={[{ v: data.assets.filter(low).length, l: 'Below minimum', tone: 'r' }, { v: data.assets.reduce((a, x) => a + x.damaged, 0), l: 'Damaged items' }, { v: data.linked, l: 'Courier bags linked to this hub', to: '/courier-bags/bag-inventory' }]} />
      <Card title="Assets">
        <Sub>Available = total − in use − damaged. Replenishment requests go to the regional asset pool.</Sub>
        <HT cols={['Asset', 'Total#', 'In use#', 'Available#', 'Damaged#', 'Minimum free#', 'Status', '']}>
          {data.types.map(([c, n, , unit]) => {
            const x = A.get(c)
            return (
              <tr key={c}>
                <Td><b>{n}</b>{x.countedAt && <><br /><small className="text-muted">Counted {ago(x.countedAt)} ago</small></>}</Td>
                <Td num>{x.total} {unit}</Td>
                <Td num>{x.inUse}</Td>
                <Td num className={low(x) ? 'font-semibold text-accent' : ''}>{avail(x)}</Td>
                <Td num>{x.damaged}</Td>
                <Td num>{free(x)}</Td>
                <Td>{x.requested ? <Badge tone="b">{x.requested} requested</Badge> : low(x) ? <Badge tone="r">Low</Badge> : <Badge tone="g">OK</Badge>}</Td>
                <Td>
                  {!readOnly && (
                    <div className="flex gap-1.5">
                      {low(x) && !x.requested && <Button small variant="primary" disabled={busy} onClick={() => replenish(c)}>Replenish</Button>}
                      <Button small disabled={busy} onClick={() => open(c, n)}>Count</Button>
                    </div>
                  )}
                </Td>
              </tr>
            )
          })}
        </HT>
      </Card>
      {dlg && (
        <Modal title={`Count · ${dlg.n}`} onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" disabled={busy} onClick={save}>Save</Button></>}>
          <div className="grid grid-cols-3 gap-x-3">
            <Field label="Total"><input type="number" min={0} inputMode="numeric" className={inputCls} value={f.total} onChange={(e) => setF({ ...f, total: e.target.value })} /></Field>
            {/* courier bags in use are the WMS bags of the hub */}
            <Field label="In use"><input type="number" min={0} inputMode="numeric" className={inputCls} value={f.inUse} readOnly={dlg.c === 'bag'} disabled={dlg.c === 'bag'} onChange={(e) => setF({ ...f, inUse: e.target.value })} /></Field>
            <Field label="Damaged"><input type="number" min={0} inputMode="numeric" className={inputCls} value={f.damaged} onChange={(e) => setF({ ...f, damaged: e.target.value })} /></Field>
          </div>
          {msg && <p role="alert" className="mt-2 text-sm font-semibold text-accent">{msg}</p>}
        </Modal>
      )}
    </>
  )
}
