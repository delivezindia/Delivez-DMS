// All deliveries: the central record of every delivery, with views, filters, column groups,
// bulk actions and a row menu. /all-deliveries/:id opens the shipment details.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, Route, Routes, useNavigate } from 'react-router-dom'
import { MoreHorizontal } from 'lucide-react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { BUSINESSES, STATIONS } from '@/config/scope.js'
import { CH_TO_BIZ, HOUR, SLA_H, ST } from '@/data/network.js'
import { Button, Card, Empty, LinkBtn, Modal, PageHead, Td, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { LC, assignRider, addNote, bestRider, blockOf, isTerminal, lastEventAt, lcStage, reschedule } from './services/lifecycle.js'
import { slotsOf } from '@/pages/OrderToDelivery/NetworkPlanning/services/networkPlan.js'
import { DEFAULT_GROUPS, GROUPS, syncState } from './components/deliveryColumns.jsx'
import { Check } from './components/parts.jsx'
import { actionsFor, useRecordActions } from './components/RecordActions.jsx'
import ShipmentDetails from './ShipmentDetails.jsx'
import { useAuth } from '@/context/AuthContext.jsx'

const VIEWS = [['', 'All'], ['exc', 'Exceptions'], ['due4', 'Due in 4 h'], ['codofd', 'COD out for delivery'], ['nosync', 'Not in sync'], ['unasg', 'Waiting for a rider']]
const SORTS = [['created', 'Created'], ['sla', 'Promised delivery'], ['updated', 'Last updated'], ['stage', 'Lifecycle stage'], ['cod', 'COD amount'], ['wt', 'Weight']]
const EMPTY = { q: '', biz: '', st: '', stg: '', stn: '', svc: '', pay: '', sla: '', src: '', sort: 'created', dir: -1 }
const PAGE = 25
const sortVal = { created: (o) => o.created, sla: (o) => o.sla, updated: lastEventAt, stage: lcStage, cod: (o) => o.cod, wt: (o) => o.wt }

const RESCHED = ['DS', 'NDR', 'OFD', 'INB', 'LH', 'MAN', 'RTD', 'HOLD'] // same statuses as the row menu
// Filters read the clock when they run, so "breached" and "due in 4 h" never go stale.
const viewOK = {
  '': () => true,
  exc: (o) => ['NDR', 'RTO'].includes(o.st) || !!o.hold || !!o.blk,
  due4: (o, now) => !isTerminal(o) && o.sla >= now && o.sla < now + 4 * HOUR,
  codofd: (o) => o.st === 'OFD' && o.pay === 'COD',
  nosync: (o) => syncState(o)[0] !== 'Synced',
  unasg: (o) => o.st === 'DS',
}
const slaOK = {
  '': () => true,
  breached: (o, now) => !isTerminal(o) && o.sla < now,
  due4: (o, now) => !isTerminal(o) && o.sla >= now && o.sla < now + 4 * HOUR,
  today: (o, now) => !isTerminal(o) && new Date(o.sla).toDateString() === new Date(now).toDateString(),
}
const squash = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, '')

function Sel({ label, value, onChange, options }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-[13.5px] text-muted">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className="min-h-[42px] rounded-lg border-[1.5px] border-line bg-white px-2 text-[15px] text-ink">
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  )
}

// Row menu rendered in a portal with fixed position, so the scrolling table never clips it.
function RowMenu({ o, onRun, readOnly }) {
  const [pos, setPos] = useState(null) // { top, right } or { bottom, right }
  const btn = useRef(null)
  const menu = useRef(null)
  const items = actionsFor(o, readOnly)
  useEffect(() => {
    if (!pos) return
    const down = (e) => !btn.current?.contains(e.target) && !menu.current?.contains(e.target) && setPos(null)
    const away = () => setPos(null)
    document.addEventListener('mousedown', down)
    window.addEventListener('scroll', away, true)
    window.addEventListener('resize', away)
    return () => {
      document.removeEventListener('mousedown', down)
      window.removeEventListener('scroll', away, true)
      window.removeEventListener('resize', away)
    }
  }, [pos])
  const toggle = () => {
    if (pos) return setPos(null)
    const r = btn.current.getBoundingClientRect()
    const h = items.length * 38 + 14
    const right = Math.max(8, window.innerWidth - r.right)
    setPos(r.bottom + h > window.innerHeight - 8 ? { bottom: window.innerHeight - r.top + 4, right } : { top: r.bottom + 4, right })
  }
  return (
    <>
      <button ref={btn} onClick={toggle} aria-label={`Actions for ${o.id}`} aria-expanded={!!pos} className="grid size-8 place-items-center rounded-lg border border-line bg-white hover:border-ink">
        <MoreHorizontal className="size-4" />
      </button>
      {pos &&
        createPortal(
          <div ref={menu} style={pos} className="fixed z-[80] flex min-w-[210px] flex-col rounded-lg border-[1.5px] border-line bg-white p-1.5 shadow-[0_10px_30px_rgba(0,0,0,.18)]">
            {items.map(([k, l]) => (
              <button key={k} onClick={() => { setPos(null); onRun(k, o) }} className="rounded-md px-2.5 py-2 text-left hover:bg-panel-2">
                {l}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}

function DeliveryList({ readOnly }) {
  const { orders, stations } = useNetwork()
  const toast = useToast()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { run, modal } = useRecordActions({ readOnly })
  const [f, setF] = useState(EMPTY)
  const [view, setView] = useState('')
  const [groups, setGroups] = useState(DEFAULT_GROUPS)
  const [page, setPage] = useState(0)
  const [sel, setSel] = useState(() => new Set())
  const [csv, setCsv] = useState('')
  const set = (k) => (v) => {
    setF((x) => ({ ...x, [k]: v }))
    setPage(0)
  }

  const list = useMemo(() => {
    const now = Date.now()
    const q = f.q.trim().toLowerCase()
    const qs = squash(q)
    return orders
      .filter((o) =>
        viewOK[view](o, now) &&
        (!f.biz || CH_TO_BIZ[o.ch] === f.biz) &&
        (!f.st || o.st === f.st) &&
        (!f.stg || String(lcStage(o)) === f.stg) &&
        (!f.stn || o.stn === f.stn) &&
        (!f.svc || o.opt === f.svc) &&
        (!f.pay || o.pay === f.pay) &&
        slaOK[f.sla](o, now) &&
        (!f.src || o.src === f.src) &&
        (!q || ((hay) => hay.toLowerCase().includes(q) || squash(hay).includes(qs))([o.id, o.awb, o.ref, o.inv, o.cust, o.phone, o.pin, o.city, o.rider].join(' '))),
      )
      .sort((a, b) => (sortVal[f.sort](a) - sortVal[f.sort](b)) * f.dir)
  }, [orders, f, view])

  const pages = Math.max(1, Math.ceil(list.length / PAGE))
  const pg = Math.min(page, pages - 1)
  const shown = list.slice(pg * PAGE, pg * PAGE + PAGE)
  const cols = GROUPS.filter(([k]) => groups.includes(k))
  const selected = orders.filter((o) => sel.has(o.id)) // only what is in the current scope
  const stnOpts = [...new Set([...stations, ...orders.map((o) => o.stn)])].filter((k) => STATIONS[k])
  const now = Date.now()
  const pageAllOn = shown.length > 0 && shown.every((o) => sel.has(o.id))

  const toCsv = (rows) => {
    const head = cols.flatMap(([, , c]) => c.map((x) => x[0]))
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
    return [head, ...rows.map((o) => cols.flatMap(([, , c]) => c.map((x) => x[2](o))))].map((r) => r.map(esc).join(',')).join('\n')
  }
  const exportCsv = async (rows) => {
    const text = toCsv(rows)
    try {
      await navigator.clipboard.writeText(text)
      toast(`${plural(rows.length, 'row')} copied as CSV`)
    } catch {
      setCsv(text)
    }
  }
  const bulk = {
    assign: () => {
      const L0 = selected.filter((o) => o.st === 'DS')
      const n = L0.filter((o) => assignRider(o, bestRider(o)[0])).length
      const skip = selected.length - n
      toast(n ? `${plural(n, 'shipment')} assigned to riders${skip ? ` · ${skip} skipped (not at the station or on hold)` : ''}` : 'None of the selected are at the station waiting for a rider', !n)
    },
    labels: () => {
      const w = selected.filter((o) => o.awb)
      if (!w.length) return toast('None of the selected have an AWB', true)
      toast(`Opening ${plural(w.length, 'shipment')} for labels${w.length < selected.length ? ` · ${selected.length - w.length} without an AWB skipped` : ''}`)
      navigate(`/delivery-management/labels-and-documents?doc=label&id=${w.map((o) => o.id).join(',')}`)
    },
    resched: () => {
      // Moves each slotted shipment to the same slot tomorrow; unslotted ones keep their promise.
      let n = 0
      const why = []
      selected.forEach((o) => {
        if (!RESCHED.includes(o.st)) return why.push(`${o.awb || o.id}: ${ST[o.st][0].toLowerCase()}`)
        if (!o.slot || !slotsOf(o.stn).includes(o.slot)) return why.push(`${o.awb || o.id}: no delivery slot`)
        const e = reschedule(o, 1, o.slot)
        if (e) why.push(`${o.awb || o.id}: ${e}`)
        else n++
      })
      toast(`${plural(n, 'shipment')} moved to tomorrow${why.length ? ` · ${why.length} skipped (${why.slice(0, 2).join('; ')}${why.length > 2 ? '…' : ''})` : ''}`, !n)
    },
    note: () => {
      selected.forEach((o) => addNote(o, 'Bulk review done', user?.roleLabel ?? 'Ops user'))
      toast(`Note added to ${plural(selected.length, 'shipment')}`)
    },
  }

  return (
    <>
      <PageHead
        title={`All deliveries · ${plural(list.length, 'record')}`}
        sub="The central record of every delivery from OMS and WMS: who, where, when, how it is paid, its sync state and audit history."
        actions={
          <>
            <Button onClick={() => exportCsv(list)}>Export CSV</Button>
            {!readOnly && (
              <Link to="/delivery-management/create-delivery" className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-transparent bg-ink px-3.5 font-semibold text-white">
                Create delivery
              </Link>
            )}
          </>
        }
      />
      <div className="scroll-thin mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b-[1.5px] border-line">
        {VIEWS.map(([k, l]) => (
          <button key={k} onClick={() => { setView(k); setPage(0) }} className={`-mb-[1.5px] shrink-0 border-b-[3px] px-3.5 py-2.5 font-semibold ${view === k ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink'}`}>
            {l}
          </button>
        ))}
      </div>

      <Card>
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 lg:grid-cols-6">
          <label className="col-span-2 flex flex-col gap-1 text-[13.5px] text-muted">
            Search
            <input value={f.q} onChange={(e) => set('q')(e.target.value)} placeholder="ID, AWB, order, name, phone, PIN, rider" className="min-h-[42px] rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" />
          </label>
          <Sel label="Business" value={f.biz} onChange={set('biz')} options={[['', 'All'], ...BUSINESSES.slice(1, 4)]} />
          <Sel label="Status" value={f.st} onChange={set('st')} options={[['', 'All'], ...Object.entries(ST).map(([k, v]) => [k, v[0]])]} />
          <Sel label="Lifecycle stage" value={f.stg} onChange={set('stg')} options={[['', 'All'], ...LC.map((x, i) => [String(i), `${i + 1}. ${x[0]}`]), ['9', 'Closed']]} />
          <Sel label="Station" value={f.stn} onChange={set('stn')} options={[['', 'All'], ...stnOpts.map((k) => [k, STATIONS[k].name])]} />
          <Sel label="Service" value={f.svc} onChange={set('svc')} options={[['', 'All'], ...Object.keys(SLA_H).map((k) => [k, k])]} />
          <Sel label="Payment" value={f.pay} onChange={set('pay')} options={[['', 'All'], ['Prepaid', 'Prepaid'], ['COD', 'COD'], ['Credit', 'Credit']]} />
          <Sel label="SLA" value={f.sla} onChange={set('sla')} options={[['', 'All'], ['breached', 'Breached'], ['due4', 'Due in 4 h'], ['today', 'Due today']]} />
          <Sel label="Source" value={f.src} onChange={set('src')} options={[['', 'All'], ['OMS', 'OMS'], ['WMS', 'WMS']]} />
          <Sel label="Sort" value={f.sort} onChange={set('sort')} options={SORTS} />
          <Sel label="Order" value={String(f.dir)} onChange={(v) => set('dir')(+v)} options={[['-1', 'High → low'], ['1', 'Low → high']]} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-sm">
          <span className="text-muted">Columns:</span>
          {GROUPS.map(([k, l]) => (
            <label key={k} className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-0.5 ${groups.includes(k) ? 'border-ink bg-white' : 'border-line text-muted'}`}>
              <input type="checkbox" className="accent-ink" checked={groups.includes(k)} onChange={(e) => setGroups((g) => (e.target.checked ? GROUPS.map((x) => x[0]).filter((x) => g.includes(x) || x === k) : g.filter((x) => x !== k)))} />
              {l}
            </label>
          ))}
          <LinkBtn onClick={() => { setF(EMPTY); setView(''); setPage(0) }} className="ml-2">Reset filters</LinkBtn>
        </div>
      </Card>

      {selected.length > 0 && (
        <div className="sticky top-16 z-[5] mb-2.5 flex flex-wrap items-center gap-2 rounded-lg bg-ink px-3 py-2 text-white">
          <b>{selected.length} selected</b>
          <Button small className="!border-[#444] !bg-[#222] !text-white" onClick={bulk.labels}>Print labels</Button>
          {!readOnly && (
            <>
              <Button small className="!border-[#444] !bg-brand !text-ink" onClick={bulk.assign}>Auto-assign riders</Button>
              <Button small className="!border-[#444] !bg-[#222] !text-white" onClick={bulk.resched}>Reschedule +1 day</Button>
              <Button small className="!border-[#444] !bg-[#222] !text-white" onClick={bulk.note}>Add note</Button>
            </>
          )}
          <Button small className="!border-[#444] !bg-[#222] !text-white" onClick={() => exportCsv(selected)}>Export selected</Button>
          <button onClick={() => setSel(new Set())} className="font-semibold text-brand">Clear</button>
        </div>
      )}

      {shown.length ? (
        <div className="overflow-auto rounded-lg border border-line">
          <table className="w-full border-collapse whitespace-nowrap text-[13.5px]">
            <thead>
              <tr>
                <th className="border-b border-line bg-panel-2 p-2" />
                {cols.map(([k, l, c]) => (
                  <th key={k} colSpan={c.length} className="border-b border-l-2 border-line border-l-white bg-panel-2 px-2 py-1.5 text-left text-[12.5px] uppercase tracking-[.04em]">{l}</th>
                ))}
                <th className="border-b border-line bg-panel-2" />
              </tr>
              <tr>
                <th className="border-b-[1.5px] border-line p-2 text-left">
                  <Check checked={pageAllOn} onChange={(on) => setSel((p) => { const n = new Set(p); shown.forEach((o) => (on ? n.add(o.id) : n.delete(o.id))); return n })} label="Select page" />
                </th>
                {cols.flatMap(([k, , c]) => c.map(([l]) => <th key={k + l} className="border-b-[1.5px] border-line p-2 text-left text-[13px] font-semibold text-muted">{l}</th>))}
                <th className="border-b-[1.5px] border-line" />
              </tr>
            </thead>
            <tbody className="[&>tr:hover>td]:bg-[#fbfaf5]">
              {shown.map((o) => (
                <tr key={o.id} className={!isTerminal(o) && o.sla < now ? '[&>td]:bg-[#fde8ea]' : ''} title={blockOf(o) || undefined}>
                  <Td><Check checked={sel.has(o.id)} onChange={(on) => setSel((p) => { const n = new Set(p); if (on) n.add(o.id); else n.delete(o.id); return n })} label={`Select ${o.id}`} /></Td>
                  {cols.flatMap(([k, , c]) => c.map(([l, cell]) => <Td key={k + l}>{cell(o)}</Td>))}
                  <Td><RowMenu o={o} onRun={run} readOnly={readOnly} /></Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No deliveries match these filters</Empty>
      )}

      {list.length > PAGE && (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <span>{pg * PAGE + 1}–{Math.min(list.length, pg * PAGE + PAGE)} of {list.length}</span>
          <Button small disabled={pg === 0} onClick={() => setPage(pg - 1)}>Previous</Button>
          <Button small disabled={pg >= pages - 1} onClick={() => setPage(pg + 1)}>Next</Button>
          <span className="text-muted">Page {pg + 1} of {pages}</span>
        </div>
      )}

      {modal}
      {csv && (
        <Modal title="CSV" onClose={() => setCsv('')}>
          <textarea readOnly value={csv} className="h-72 w-full rounded-lg border border-line p-2 font-mono text-xs" />
        </Modal>
      )}
    </>
  )
}

export default function AllDeliveries(props) {
  return (
    <Routes>
      <Route index element={<DeliveryList {...props} />} />
      <Route path=":id" element={<ShipmentDetails {...props} />} />
    </Routes>
  )
}
