// All deliveries: the central record of every delivery, with views, filters, column groups,
// bulk actions and a row menu. /all-deliveries/:id opens the shipment details.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Route, Routes, useNavigate } from 'react-router-dom'
import { MoreHorizontal } from 'lucide-react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { BUSINESSES, STATIONS } from '@/config/scope.js'
import { CH_TO_BIZ, HOUR, NOW, SLA_H, ST } from '@/data/network.js'
import { Button, Card, Empty, LinkBtn, Modal, PageHead, Td, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { LC, assignRider, addNote, bestRider, isTerminal, lastEventAt, lcStage, reschedule } from './services/lifecycle.js'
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

const viewOK = {
  '': () => true,
  exc: (o) => ['NDR', 'RTO'].includes(o.st) || o.hold,
  due4: (o) => !isTerminal(o) && o.sla >= NOW && o.sla < NOW + 4 * HOUR,
  codofd: (o) => o.st === 'OFD' && o.pay === 'COD',
  nosync: (o) => syncState(o)[0] !== 'Synced',
  unasg: (o) => o.st === 'DS',
}
const slaOK = {
  '': () => true,
  breached: (o) => !isTerminal(o) && o.sla < NOW,
  due4: (o) => !isTerminal(o) && o.sla >= NOW && o.sla < NOW + 4 * HOUR,
  today: (o) => !isTerminal(o) && new Date(o.sla).toDateString() === new Date(NOW).toDateString(),
}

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

function RowMenu({ o, onRun }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const down = (e) => !ref.current?.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', down)
    return () => document.removeEventListener('mousedown', down)
  }, [open])
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((x) => !x)} aria-label={`Actions for ${o.id}`} aria-expanded={open} className="grid size-8 place-items-center rounded-lg border border-line bg-white hover:border-ink">
        <MoreHorizontal className="size-4" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-20 flex min-w-[210px] flex-col rounded-[10px] border-[1.5px] border-line bg-white p-1.5 shadow-[0_10px_30px_rgba(0,0,0,.18)]">
          {actionsFor(o).map(([k, l]) => (
            <button key={k} onClick={() => { setOpen(false); onRun(k, o) }} className="rounded-md px-2.5 py-2 text-left hover:bg-panel-2">
              {l}
            </button>
          ))}
        </div>
      )}
    </div>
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
    const q = f.q.trim().toLowerCase()
    return orders
      .filter((o) =>
        viewOK[view](o) &&
        (!f.biz || CH_TO_BIZ[o.ch] === f.biz) &&
        (!f.st || o.st === f.st) &&
        (!f.stg || String(lcStage(o)) === f.stg) &&
        (!f.stn || o.stn === f.stn) &&
        (!f.svc || o.opt === f.svc) &&
        (!f.pay || o.pay === f.pay) &&
        slaOK[f.sla](o) &&
        (!f.src || o.src === f.src) &&
        (!q || [o.id, o.awb, o.ref, o.inv, o.cust, o.phone.replace(/\s/g, ''), o.pin, o.city, o.rider].join(' ').toLowerCase().includes(q.replace(/\s/g, ''))),
      )
      .sort((a, b) => (sortVal[f.sort](a) - sortVal[f.sort](b)) * f.dir)
  }, [orders, f, view])

  const pages = Math.max(1, Math.ceil(list.length / PAGE))
  const pg = Math.min(page, pages - 1)
  const shown = list.slice(pg * PAGE, pg * PAGE + PAGE)
  const cols = GROUPS.filter(([k]) => groups.includes(k))
  const selected = orders.filter((o) => sel.has(o.id))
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
      L0.forEach((o) => assignRider(o, bestRider(o)[0]))
      toast(`${L0.length} assigned`)
    },
    labels: () => {
      const w = selected.filter((o) => o.awb)
      if (!w.length) return toast('None of the selected have an AWB', true)
      toast(`Opening ${plural(w.length, 'label')}`)
      navigate(`/delivery-management/labels-and-documents?doc=label&id=${w[0].id}`)
    },
    resched: () => {
      selected.filter((o) => !isTerminal(o)).forEach((o) => reschedule(o, 1, o.slot || '10:00–13:00'))
      toast(`${selected.length} rescheduled`)
    },
    note: () => {
      selected.forEach((o) => addNote(o, 'Bulk review done', user?.roleLabel ?? 'Ops user'))
      toast(`Note added to ${selected.length}`)
    },
  }

  return (
    <>
      <PageHead
        title={`All deliveries · ${list.length} records`}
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
      <div className="mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b-[1.5px] border-line">
        {VIEWS.map(([k, l]) => (
          <button key={k} onClick={() => { setView(k); setPage(0) }} className={`-mb-[1.5px] shrink-0 border-b-[3px] px-3.5 py-2.5 font-semibold ${view === k ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink'}`}>
            {l}
          </button>
        ))}
      </div>

      <Card>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5">
          <label className="col-span-2 flex flex-col gap-1 text-[13.5px] text-muted">
            Search
            <input value={f.q} onChange={(e) => set('q')(e.target.value)} placeholder="ID, AWB, order, name, phone, PIN, rider" className="min-h-[42px] rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" />
          </label>
          <Sel label="Business" value={f.biz} onChange={set('biz')} options={[['', 'All'], ...BUSINESSES.slice(1, 4)]} />
          <Sel label="Status" value={f.st} onChange={set('st')} options={[['', 'All'], ...Object.entries(ST).map(([k, v]) => [k, v[0]])]} />
          <Sel label="Lifecycle stage" value={f.stg} onChange={set('stg')} options={[['', 'All'], ...LC.map((x, i) => [String(i), `${i + 1}. ${x[0]}`]), ['9', 'Closed']]} />
          <Sel label="Station" value={f.stn} onChange={set('stn')} options={[['', 'All'], ...stations.map((k) => [k, STATIONS[k].name])]} />
          <Sel label="Service" value={f.svc} onChange={set('svc')} options={[['', 'All'], ...Object.keys(SLA_H).map((k) => [k, k])]} />
          <Sel label="Payment" value={f.pay} onChange={set('pay')} options={[['', 'All'], ['Prepaid', 'Prepaid'], ['COD', 'COD'], ['Credit', 'Credit']]} />
          <Sel label="SLA" value={f.sla} onChange={set('sla')} options={[['', 'All'], ['breached', 'Breached'], ['due4', 'Due in 4 h'], ['today', 'Due today']]} />
          <Sel label="Source" value={f.src} onChange={set('src')} options={[['', 'All'], ['OMS', 'OMS'], ['WMS', 'WMS']]} />
          <Sel label="Sort" value={f.sort} onChange={set('sort')} options={SORTS} />
          <Sel label="Order" value={String(f.dir)} onChange={(v) => set('dir')(+v)} options={[['-1', 'Newest / highest first'], ['1', 'Oldest / lowest first']]} />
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

      {sel.size > 0 && (
        <div className="sticky top-16 z-[5] mb-2.5 flex flex-wrap items-center gap-2 rounded-[10px] bg-ink px-3 py-2 text-white">
          <b>{sel.size} selected</b>
          {!readOnly && (
            <>
              <Button small className="!border-[#444] !bg-brand !text-ink" onClick={bulk.assign}>Auto-assign riders</Button>
              <Button small className="!border-[#444] !bg-[#222] !text-white" onClick={bulk.labels}>Print labels</Button>
              <Button small className="!border-[#444] !bg-[#222] !text-white" onClick={bulk.resched}>Reschedule +1 day</Button>
            </>
          )}
          <Button small className="!border-[#444] !bg-[#222] !text-white" onClick={bulk.note}>Add note</Button>
          <Button small className="!border-[#444] !bg-[#222] !text-white" onClick={() => exportCsv(selected)}>Export selected</Button>
          <button onClick={() => setSel(new Set())} className="font-semibold text-brand">Clear</button>
        </div>
      )}

      {shown.length ? (
        <div className="overflow-auto rounded-xl border border-line pb-44 -mb-40">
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
                <tr key={o.id} className={!isTerminal(o) && o.sla < NOW ? '[&>td]:bg-[#fde8ea]' : ''}>
                  <Td><Check checked={sel.has(o.id)} onChange={(on) => setSel((p) => { const n = new Set(p); if (on) n.add(o.id); else n.delete(o.id); return n })} label={`Select ${o.id}`} /></Td>
                  {cols.flatMap(([k, , c]) => c.map(([l, cell]) => <Td key={k + l}>{cell(o)}</Td>))}
                  <Td><RowMenu o={o} onRun={run} /></Td>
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
