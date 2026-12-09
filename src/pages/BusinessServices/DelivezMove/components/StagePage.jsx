import { useState } from 'react'
import { Link } from 'react-router-dom'
import { bump } from '@/data/store.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { Badge, Button, Card, Field, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD, fT, inr } from '@/utils/format.js'
import { EXC_TYPES, MOVES, MVST, MV_UI, RN, SKILLS, SUPS, VLS, damaged, etaOf, getMove, heavy, missing, mv, mvKg, mvMats, mvPath, mvVol, vehRec } from '../services/move.js'

const KV = ({ rows }) => (
  <dl className="grid grid-cols-[180px_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 text-[14.5px]">
    {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="min-w-0">{v}</dd></div>)}
  </dl>
)
const sel = 'min-h-9 rounded-lg border-[1.5px] border-line bg-white px-2 text-[14px] text-ink'
const ymd = (t) => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 10)

function Panel({ m, st, ro, toast, by }) {
  const [f, setF] = useState({ n: '', q: 1, dims: '' })
  const [exc, setExc] = useState(null)
  const say = (r) => r?.err ? toast(r.err, true) : typeof r === 'string' ? toast(r) : r?.msg && toast(r.msg)

  if (st === 'survey')
    return (
      <>
        <KV rows={[
          ['Property type', m.sv.prop], ['Floors', m.sv.fl], ['Lift', m.sv.lift ? 'Yes' : 'No, stairs only'], ['Access', m.sv.acc],
          ['Photos', <span key="p">{m.sv.ph} uploaded {!ro && <Button small className="ml-2" onClick={() => mv.photo(m)}>Add photo</Button>}</span>],
          ['Status', <Badge key="s" tone={m.sv.st === 'Approved' ? 'g' : 'y'}>{m.sv.st}</Badge>],
        ]} />
        {m.sv.st !== 'Approved' && !ro && (
          <div className="mt-3"><Button variant="primary" disabled={m.sv.ph < 3} onClick={() => say(mv.survey(m, by))}>Review and approve survey</Button>{m.sv.ph < 3 && <p className="mt-1 text-[13.5px] text-muted">At least 3 photos are needed.</p>}</div>
        )}
      </>
    )

  if (st === 'inv')
    return (
      <>
        <Table cols={['Item', 'Qty#', 'Condition', 'Dimensions (cm)', 'Barcode', 'Verified']}>
          {m.items.map((x) => (
            <tr key={x.id}>
              <Td>{x.n}</Td><Td num>{x.q}</Td>
              <Td><select className={sel} disabled={ro} value={x.cond} onChange={(e) => mv.set(m, x.id, 'cond', e.target.value)}>{['Good', 'Scratched', 'Damaged'].map((c) => <option key={c}>{c}</option>)}</select></Td>
              <Td className="font-mono text-[13px]">{x.dims}</Td><Td className="font-mono text-[13px]">{x.bc || '—'}</Td>
              <Td>{x.ver ? <span className="font-semibold text-ok">Yes</span> : !ro && <Button small disabled={!x.bc} onClick={() => mv.verify(m, x.id)}>Verify</Button>}</Td>
            </tr>
          ))}
        </Table>
        {!ro && (
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[13px] text-muted">New item<input className={inputCls} placeholder="e.g. Study table" value={f.n} onChange={(e) => setF({ ...f, n: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Qty<input type="number" min="1" className={`${inputCls} w-20`} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Dimensions<input className={`${inputCls} w-32`} placeholder="120×60×75" value={f.dims} onChange={(e) => setF({ ...f, dims: e.target.value })} /></label>
            <Button onClick={() => { const r = mv.addItem(m, f); if (r.err) return toast(r.err, true); setF({ n: '', q: 1, dims: '' }) }}>Add item</Button>
            <Button onClick={() => say(mv.barcodes(m))}>Generate barcodes</Button>
          </div>
        )}
        <p className="mt-2 text-[13.5px] text-muted">{mvKg(m)} kg · {mvVol(m).toFixed(1)} m³ estimated</p>
      </>
    )

  if (st === 'pack') {
    const M = mvMats(m)
    return (
      <>
        <Table cols={['Material', 'Quantity#', 'Allocated']}>{M.map(([t, q, a]) => <tr key={t}><Td>{t}</Td><Td num>{q}</Td><Td>{a ? <span className="font-semibold text-ok">Allocated</span> : '—'}</Td></tr>)}</Table>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-[13px] text-muted">Packing team lead
            <select className={sel} disabled={ro} value={m.team} onChange={(e) => mv.team(m, e.target.value)}><option value="">Select</option>{m.team && !RN.slice(0, 10).includes(m.team) && <option>{m.team}</option>}{RN.slice(0, 10).map((r) => <option key={r}>{r}</option>)}</select>
          </label>
          {!ro && <Button variant="primary" disabled={M.every((x) => x[2])} onClick={() => say(mv.materials(m))}>Allocate materials</Button>}
        </div>
      </>
    )
  }

  if (st === 'labour') {
    const L = m.lab
    return (
      <>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-[13px] text-muted">Team size<input type="number" min="2" max="12" className={inputCls} disabled={ro} value={L.size || 4} onChange={(e) => mv.lab(m, 'size', e.target.value)} /></label>
          <label className="flex flex-col gap-1 text-[13px] text-muted">Supervisor<select className={inputCls} disabled={ro} value={L.sup} onChange={(e) => mv.lab(m, 'sup', e.target.value)}><option value="">Select</option>{L.sup && !SUPS().includes(L.sup) && <option>{L.sup}</option>}{SUPS().map((s) => <option key={s}>{s}</option>)}</select></label>
          <label className="flex flex-col gap-1 text-[13px] text-muted">Move date<input type="date" className={inputCls} disabled={ro} value={ymd(m.date)} onChange={(e) => mv.lab(m, 'date', e.target.value)} /></label>
        </div>
        <fieldset className="mt-3"><legend className="mb-1 text-[13.5px] text-muted">Skills</legend>
          <div className="flex flex-wrap gap-x-4">{SKILLS.map((s) => <label key={s} className="flex items-center gap-1.5 text-[14px]"><input type="checkbox" disabled={ro} checked={L.sk.includes(s)} onChange={(e) => mv.skill(m, s, e.target.checked)} />{s}</label>)}</div>
        </fieldset>
        {L.st && <p className="mt-3 text-[14.5px]"><Badge tone="g">{L.st}</Badge> {L.size || 4} people led by {L.sup || '—'} on {fD(m.date)}</p>}
        {!ro && (
          <div className="mt-3 flex gap-2">
            <Button variant="primary" disabled={!L.sup || !L.sk.length} onClick={() => say(mv.assign(m))}>Assign</Button>
            {L.st && <Button onClick={() => { mv.reschedule(m); toast(`Move rescheduled to ${fD(m.date)}`) }}>Reschedule +1 day</Button>}
          </div>
        )}
      </>
    )
  }

  if (st === 'veh') return <VehPanel m={m} ro={ro} say={say} />

  if (st === 'load') {
    const n = m.items.filter((x) => x.ld).length
    return (
      <>
        <p className="mb-2 text-[14.5px]"><b>{n}</b> of {m.items.length} items loaded</p>
        <Table cols={['Item', 'Barcode', 'Condition', 'Handling', 'Loaded']}>
          {m.items.map((x) => (
            <tr key={x.id}>
              <Td>{x.n}</Td><Td className="font-mono text-[13px]">{x.bc || '—'}</Td><Td>{x.cond}</Td><Td>{heavy(x) ? 'Upright, blanket wrapped' : 'Standard'}</Td>
              <Td><input type="checkbox" className="size-4" disabled={ro || !x.bc} checked={x.ld} onChange={(e) => mv.set(m, x.id, 'ld', e.target.checked)} aria-label={`${x.n} loaded`} /></Td>
            </tr>
          ))}
        </Table>
        {!ro && <Button variant="primary" className="mt-3" disabled={n < m.items.length || !m.veh} onClick={() => say(mv.loadVerify(m))}>Verify loading</Button>}
        {!m.veh && <p className="mt-1 text-[13.5px] text-muted">Allocate a vehicle first.</p>}
      </>
    )
  }

  if (st === 'transit') {
    const ev = [...m.tr.cust, ...m.tr.exc].sort((a, b) => a[0] - b[0])
    return (
      <>
        <KV rows={[['Route', `${m.from} → ${m.to} · ${m.km} km`], ['Vehicle', m.veh ? `${m.veh.id} · ${m.veh.cat}` : '—'], ['ETA', fT(etaOf(m))], ['Shipment custody', m.lv ? `Sealed load with ${m.lab.sup || 'supervisor'}` : 'Not loaded yet']]} />
        <div className="mt-3">
          {ev.length ? <Table cols={['Time', 'Custody or exception']}>{ev.map(([t, a], i) => <tr key={i}><Td className="whitespace-nowrap">{fT(t)}</Td><Td className={a.startsWith('Exception') ? 'font-semibold text-accent' : ''}>{a}</Td></tr>)}</Table> : <p className="text-muted">No custody events yet.</p>}
        </div>
        <div className="mt-3 flex gap-2">
          <Link to="/live-tracking/live-map" className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-line px-3.5 font-semibold hover:border-ink">Track</Link>
          {!ro && <Button onClick={() => setExc({ ty: EXC_TYPES[0], n: '' })}>Manage exception</Button>}
        </div>
        {exc && (
          <Modal title="Transit exception" onClose={() => setExc(null)} footer={<><Button onClick={() => setExc(null)}>Cancel</Button><Button variant="primary" onClick={() => { mv.exception(m, exc.ty, exc.n.trim()); setExc(null) }}>Record</Button></>}>
            <Field label="Type"><select className={inputCls} value={exc.ty} onChange={(e) => setExc({ ...exc, ty: e.target.value })}>{EXC_TYPES.map((x) => <option key={x}>{x}</option>)}</select></Field>
            <Field label="Note"><input className={inputCls} value={exc.n} onChange={(e) => setExc({ ...exc, n: e.target.value })} /></Field>
          </Modal>
        )}
      </>
    )
  }

  if (st === 'unload') {
    const n = m.items.filter((x) => x.rc).length
    return (
      <>
        <p className="mb-2 text-[14.5px]"><b>{n}</b> of {m.items.length} received</p>
        <Table cols={['Item', 'Loaded condition', 'Received', 'Condition at delivery']}>
          {m.items.map((x) => (
            <tr key={x.id}>
              <Td>{x.n}</Td><Td>{x.cond}</Td>
              <Td><input type="checkbox" className="size-4" disabled={ro} checked={x.rc} onChange={(e) => mv.set(m, x.id, 'rc', e.target.checked)} aria-label={`${x.n} received`} /></Td>
              <Td><select className={sel} disabled={ro} value={x.dc} onChange={(e) => mv.set(m, x.id, 'dc', e.target.value)}><option value="">—</option>{['Good', 'Scratched', 'Damaged'].map((c) => <option key={c}>{c}</option>)}</select></Td>
            </tr>
          ))}
        </Table>
        {!ro && <Button variant="primary" className="mt-3" disabled={!m.lv} onClick={() => { const miss = mv.unload(m); toast(miss ? `${miss} items missing` : 'All items received', !!miss) }}>Verify received items</Button>}
        {!m.lv && <p className="mt-1 text-[13.5px] text-muted">Verify loading first.</p>}
      </>
    )
  }

  if (st === 'inst')
    return (
      <>
        {m.inst.svc.map(([l, on], i) => <label key={l} className="flex items-center gap-2 py-0.5 text-[14.5px]"><input type="checkbox" className="size-4" disabled={ro || m.inst.done} checked={on} onChange={(e) => mv.instSvc(m, i, e.target.checked)} />{l}</label>)}
        {m.inst.done && <p className="mt-2"><Badge tone="g">Completed</Badge></p>}
        {!ro && !m.inst.done && <Button variant="primary" className="mt-3" disabled={!m.inst.svc.every((x) => x[1])} onClick={() => say(mv.instDone(m))}>Confirm completion</Button>}
      </>
    )

  // close
  const miss = missing(m)
  const dmg = damaged(m)
  const hasClaim = (id) => m.cl.claims.some((c) => c.itId === id)
  return (
    <>
      <KV rows={[
        ['Missing items', miss.length ? miss.map((x) => x.n).join(', ') : 'None'],
        ['Damaged items', dmg.length ? dmg.map((x) => x.n).join(', ') : 'None'],
        ['Claims', m.cl.claims.length ? m.cl.claims.map((c) => `${c.id} · ${c.it} · ${inr(c.amt)} · ${c.st}`).join('; ') : 'None'],
        ['Status', <Badge key="s" tone={m.cl.st === 'Closed' ? 'g' : m.cl.st === 'Under investigation' ? 'r' : 'y'}>{m.cl.st}</Badge>],
      ]} />
      <label className="mt-3 flex max-w-sm flex-col gap-1 text-[13px] text-muted">Customer acceptance (name)
        <input className={inputCls} disabled={ro || m.cl.st === 'Closed'} placeholder={m.cust} value={m.cl.acc} onChange={(e) => mv.acc(m, e.target.value)} />
      </label>
      {!ro && m.cl.st !== 'Closed' && (
        <div className="mt-3 flex flex-wrap gap-2">
          {[...miss, ...dmg].filter((x) => !hasClaim(x.id)).map((x) => <Button key={x.id} small onClick={() => say(mv.claim(m, x.id))}>Raise claim: {x.n}</Button>)}
          {m.cl.st === 'Under investigation' && miss.map((x) => <Button key={`f${x.id}`} small onClick={() => say(mv.found(m, x.id))}>Mark found: {x.n}</Button>)}
          <Button variant="yellow" disabled={!m.cl.acc.trim() || miss.length > 0} onClick={() => say(mv.close(m))}>Close relocation</Button>
          <Button variant="red" disabled={m.cl.st !== 'Open'} onClick={() => toast(mv.investigate(m), true)}>Investigate</Button>
        </div>
      )}
      {miss.length > 0 && <p className="mt-2 text-[13.5px] text-accent">Missing items must be found or investigated before closing.</p>}
    </>
  )
}

function VehPanel({ m, ro, say }) {
  const kg = mvKg(m)
  const vol = mvVol(m)
  const rec = vehRec(m)
  const [cat, setCat] = useState(rec?.[0] ?? VLS[4][0])
  return (
    <>
      <KV rows={[['Load', `${kg} kg`], ['Volume', `${vol.toFixed(1)} m³`], ['Recommended category', rec ? rec[0] : 'Two trips needed'], ['Allocated', m.veh ? `${m.veh.id} · ${m.veh.cat}` : '—']]} />
      {!ro && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-[13px] text-muted">Vehicle
            <select className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" value={cat} onChange={(e) => setCat(e.target.value)}>
              {VLS.map((v) => <option key={v[0]} value={v[0]} disabled={v[2] < kg || v[3] < vol}>{v[0]} · {v[2]} kg · {v[3]} m³</option>)}
            </select>
          </label>
          <Button variant="primary" onClick={() => say(mv.vehicle(m, cat))}>Allocate vehicle</Button>
        </div>
      )}
    </>
  )
}

export default function StagePage({ st, readOnly }) {
  const { user } = useAuth()
  const toast = useToast()
  const m = getMove()
  const L = MVST.find((x) => x[0] === st)[1]
  return (
    <>
      <PageHead
        title={L}
        sub={`Delivez Move · ${m.cust} · ${m.from} → ${m.to} · ${fD(m.date)}`}
        actions={
          <label className="flex flex-col gap-1 text-[13.5px] text-muted">Move
            <select className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" value={m.id} onChange={(e) => { MV_UI.mv = e.target.value; bump() }}>{MOVES.map((x) => <option key={x.id} value={x.id}>{x.id} · {x.cust}</option>)}</select>
          </label>
        }
      />
      <nav className="mb-4 flex flex-wrap gap-1.5" aria-label="Move stages">
        {MVST.map(([k, l], i) => (
          <Link key={k} to={mvPath(k)} className={`rounded-lg border px-2.5 py-1.5 text-[13px] font-semibold ${k === st ? 'border-ink bg-brand' : i < m.stage ? 'border-ok bg-[#e1f4ea] text-ok' : 'border-line bg-panel'}`}>{i + 1}. {l}</Link>
        ))}
      </nav>
      <Card title={L}><Panel key={m.id + st} m={m} st={st} ro={readOnly || m.cl.st === 'Closed'} toast={toast} by={user?.name ?? 'Operator'} /></Card>
    </>
  )
}
