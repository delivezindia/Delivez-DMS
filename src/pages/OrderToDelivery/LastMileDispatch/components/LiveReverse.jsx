// Reverse pickup on live data (api mode): the station card of Manual dispatch and the Reverse pickup screen of
// Returns & RTO. Same wording and flow as the reference (Assign rider → Pickup + QC → Ship to FC); every step is the
// WMS return's own pickup step on the server (Backend src/dms/services/reversePickup.js).
import { useCallback, useEffect, useRef, useState } from 'react'
import { lastMileApi, reverseApi } from '@/services/dmsApi.js'
import { Button, Card, Empty, Field, LinkBtn, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { selCls } from './parts.jsx'

// WMS keeps a pickup date (a day, or a date-time) and a slot text: a bare day is shown as the day with its slot, not as 05:30
const slotOf = (r) => /^\d{4}-\d{2}-\d{2}$/.test(String(r.slot))
  ? `${new Date(`${r.slot}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}${r.slotText ? ` ${r.slotText}` : ''}`
  : fT(r.slot)

const once = () => {
  const busy = { on: false }
  return async (fn) => {
    if (busy.on) return
    busy.on = true
    try { await fn() } finally { busy.on = false }
  }
}
const REV_BTN = { 'Pickup scheduled': 'Assign rider', 'Out for pickup': 'Pickup + QC', 'Picked up': 'Ship to FC' }

/* the open reverse pickups of one station (hubId) or of every station in scope (no hubId) */
function useReverse(hubId) {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const seq = useRef(0)
  const load = useCallback(async () => {
    const my = ++seq.current
    setErr('')
    try {
      const x = await reverseApi.list(hubId)
      if (my === seq.current) setD(x)
    } catch (e) { if (my === seq.current) setErr(e.message || 'Could not load reverse pickups') }
  }, [hubId])
  useEffect(() => { load() }, [load])
  return { d, err, load }
}

/* Pickup + QC: doorstep checks (all must pass), QC failed, or not picked up with a reason */
export function RevModal({ r, reasons, onClose, onDone }) {
  const toast = useToast()
  const [ck, setCk] = useState({})
  const [note, setNote] = useState('')
  const [nr, setNr] = useState('')
  const [err, setErr] = useState('')
  const run = useRef(once()).current
  const go = (fn, msg, bad) => run(async () => {
    setErr('')
    try {
      const x = await fn()
      toast(msg(x), bad)
      onDone()
      onClose()
    } catch (e) { setErr(e.message || 'Could not save') }
  })
  const ok = () => {
    if (r.qc.some((q, i) => !ck[i])) return setErr('All QC checks must pass to accept the item')
    go(() => reverseApi.pickedUp(r.returnNo, r.qc.map((q, i) => !!ck[i]), note.trim()), () => `${r.returnNo} picked up`)
  }
  const fail = () => go(() => reverseApi.qcFailed(r.returnNo, note.trim()), () => `${r.returnNo} QC failed`, true)
  const notPicked = () => {
    if (!nr) return setErr('Choose why it was not picked up')
    go(() => reverseApi.notPicked(r.returnNo, nr, note.trim()), (x) => (x.st === 'Cancelled' ? `${r.returnNo} pickup cancelled after ${x.attempts} attempts` : `${r.returnNo} not picked up · attempt ${x.attempts} of ${x.maxAttempts}`), true)
  }
  return (
    <Modal title={`Pickup ${r.returnNo} · ${r.type}`} onClose={onClose} footer={<><Button variant="red" onClick={fail}>QC failed · cancel pickup</Button><Button variant="primary" onClick={ok}>QC passed · picked up</Button></>}>
      <p className="mb-3 text-[14.5px]">{r.customer} · {place(r)}{r.pincode ? ` ${r.pincode}` : ''}<br /><small className="text-muted">Reason: {r.reason || '—'} · rider {r.rider?.name || '—'}{r.phoneMasked ? ` · ${r.phoneMasked}` : ''}</small></p>
      {r.item && <p className="mb-3 text-[14px]"><small className="text-muted">Item</small><br />{r.item}</p>}
      <fieldset className="mb-3 rounded-lg border border-line px-3 pb-2">
        <legend className="px-1 text-[13.5px] font-semibold">Doorstep QC</legend>
        {r.qc.map((q, i) => <label key={q} className="flex items-center gap-2 py-0.5 text-[14.5px]"><input type="checkbox" className="size-4" checked={!!ck[i]} onChange={(e) => setCk({ ...ck, [i]: e.target.checked })} /><span>{q}</span></label>)}
      </fieldset>
      <Field label="Notes for FC"><input className={inputCls} maxLength={200} placeholder="Condition notes, photos taken" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <div className="mt-1 flex flex-wrap items-end gap-2 border-t border-line pt-3">
        <label className="grid flex-1 gap-1 text-[13.5px] text-muted">Not picked up
          <select className={selCls} value={nr} onChange={(e) => { setNr(e.target.value); setErr('') }} aria-label="Why not picked up">
            <option value="">Choose reason</option>{reasons.map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
        <Button onClick={notPicked}>Not picked up</Button>
      </div>
      {err && <p className="mt-2 text-[14px] font-semibold text-accent">{err}</p>}
    </Modal>
  )
}

/* Assign rider: one of the station's active riders */
function AssignModal({ r, riders, onClose, onDone }) {
  const toast = useToast()
  const [code, setCode] = useState(riders[0]?.code || '')
  const [err, setErr] = useState('')
  const run = useRef(once()).current
  const go = () => run(async () => {
    if (!code) return setErr('Choose a rider')
    try {
      const x = await reverseApi.assign(r.returnNo, code)
      toast(`${r.returnNo} assigned to ${x.rider.name}`)
      onDone()
      onClose()
    } catch (e) { setErr(e.message || 'Could not assign') }
  })
  return (
    <Modal title={`Assign ${r.returnNo}`} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={go}>Assign rider</Button></>}>
      <p className="mb-3 text-[14.5px]">{r.type} · {r.customer}<br /><small className="text-muted">{place(r)}{r.pincode ? ` ${r.pincode}` : ''}{r.attempts ? ` · ${r.attempts} failed attempt${r.attempts > 1 ? 's' : ''}${r.lastFailure ? `: ${r.lastFailure}` : ''}` : ''}</small></p>
      {riders.length ? (
        <Field label="Rider"><select className={inputCls} value={code} onChange={(e) => { setCode(e.target.value); setErr('') }}>{riders.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}</select></Field>
      ) : <p className="text-[14.5px] text-muted">No active riders at this station. Add a rider first.</p>}
      {err && <p className="mt-2 text-[14px] font-semibold text-accent">{err}</p>}
    </Modal>
  )
}

// address and city, without a stray comma when either is blank
const place = (r) => [r.address, r.city].filter(Boolean).join(', ')

const useShip = (load) => {
  const toast = useToast()
  const run = useRef(once()).current
  return (r) => run(async () => {
    try {
      const x = await reverseApi.ship(r.returnNo)
      toast(`${r.returnNo} bagged on ${x.manifestRef} to ${x.warehouse || 'the FC'}`)
      load()
    } catch (e) { toast(e.message || 'Could not ship', true); load() }
  })
}

/* ── Manual dispatch › "Reverse pickups" card (one station) ── */
export function ReverseCard({ hubId, riders, readOnly }) {
  const { d, err, load } = useReverse(hubId)
  const [as, setAs] = useState(null)
  const [rev, setRev] = useState(null)
  const ship = useShip(load)
  const act = (r) => (r.st === 'Pickup scheduled' ? setAs(r) : r.st === 'Out for pickup' ? setRev(r) : ship(r))
  return (
    <Card title="Reverse pickups">
      {err ? <p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p>
        : d?.rows.length ? d.rows.map((r) => (
          <div key={r.returnNo} className="flex items-center justify-between gap-2 border-b border-line py-2 last:border-0">
            <span><b className="font-mono">{r.returnNo}</b> {r.type} · {r.customer}<br /><small className="text-muted">{r.st}{r.rider ? ` · ${r.rider.name}` : ''}{r.st === 'Pickup scheduled' && r.attempts ? ` · ${r.attempts} failed` : ''}</small></span>
            {!readOnly && <Button small variant={r.st === 'Out for pickup' ? 'primary' : undefined} onClick={() => act(r)}>{REV_BTN[r.st]}</Button>}
          </div>
        )) : <Empty>{d ? 'No pickups for this station' : 'Loading…'}</Empty>}
      {as && <AssignModal r={as} riders={riders} onClose={() => setAs(null)} onDone={load} />}
      {rev && <RevModal r={rev} reasons={d?.reasons || []} onClose={() => setRev(null)} onDone={load} />}
    </Card>
  )
}

/* ── Returns & RTO › Reverse pickup (every station in scope) ── */
export function LiveReversePickup({ readOnly }) {
  const { d, err, load } = useReverse('')
  const [riders, setRiders] = useState({}) // hubId → active riders
  const [rev, setRev] = useState(null)
  const toast = useToast()
  const run = useRef(once()).current
  const hubs = [...new Set((d?.rows || []).filter((r) => r.st === 'Pickup scheduled').map((r) => r.hub.id))].join()
  useEffect(() => {
    if (!hubs || readOnly) return
    let live = true
    Promise.all(hubs.split(',').map((h) => lastMileApi.riders({ hubId: h, status: 'active' }).then((x) => [h, x.rows], () => [h, []])))
      .then((L) => live && setRiders(Object.fromEntries(L)))
    return () => { live = false }
  }, [hubs, readOnly])
  const assign = (r, code) => run(async () => {
    try {
      const x = await reverseApi.assign(r.returnNo, code)
      toast(`${r.returnNo} assigned to ${x.rider.name}`)
    } catch (e) { toast(e.message || 'Could not assign', true) }
    load()
  })
  const L = (d?.rows || []).filter((r) => ['Pickup scheduled', 'Out for pickup'].includes(r.st))
  return (
    <>
      <PageHead title="Reverse pickup" sub="Item, pickup address, scheduled time and crew for each approved return." />
      <Card title="Pickups">
        {err ? <p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p> : L.length ? (
          <Table cols={['Reverse ID', 'Item', 'Address', 'Scheduled', 'Crew', '']}>
            {L.map((r) => (
              <tr key={r.returnNo}>
                <Td><span className="font-mono">{r.returnNo}</span><br /><small className="text-muted">linked to {r.orderId || '—'}</small></Td>
                <Td><small>{r.item}</small></Td>
                <Td><small>{[place(r), r.pincode].filter(Boolean).join(', ')}</small></Td>
                <Td className="whitespace-nowrap">{r.slot ? slotOf(r) : fT(new Date(r.createdAt).getTime() + 20 * 36e5)}</Td>
                <Td>{r.rider?.name || (readOnly ? '' : (
                  <select className={selCls} value="" onChange={(e) => e.target.value && assign(r, e.target.value)} aria-label="Crew">
                    <option value="">Assign</option>{(riders[r.hub.id] || []).map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
                  </select>
                ))}</Td>
                <Td>{r.st === 'Out for pickup' && !readOnly && <Button small variant="primary" onClick={() => setRev(r)}>Collected</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>{d ? 'No pickups scheduled' : 'Loading…'}</Empty>}
        {d?.unrouted ? <p className="mt-2 text-[13.5px] text-muted">{d.unrouted} approved return{d.unrouted > 1 ? 's have' : ' has'} no station for the PIN code (set it in Network › hub service areas).</p> : null}
      </Card>
      {rev && <RevModal r={rev} reasons={d?.reasons || []} onClose={() => setRev(null)} onDone={load} />}
    </>
  )
}
