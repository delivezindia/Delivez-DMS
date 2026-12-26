// Last mile on live data (api mode): delivery station (run sheets, close & reconcile) and customer delivery (POD).
// Same screens and wording as the reference; rules live on the server (Backend src/dms/services/lastMile.js).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { permOf } from '@/config/permissions.js'
import { exceptionsApi, lastMileApi } from '@/services/dmsApi.js'
import { Badge, Button, Card, Empty, Field, Grid, LinkBtn, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD, fT, inr, plural } from '@/utils/format.js'
import { Bar, selCls } from './parts.jsx'
import { ReverseCard } from './LiveReverse.jsx'

const MAX_CASH = 10000000
const HUB_KEY = 'dms_lm_hub'
const RELATIONS = ['Self', 'Family', 'Colleague', 'Security', 'Reception', 'Store manager']
const VEHICLES = ['bike', 'scooter', 'cycle', 'van', 'walk']
const ID_TYPES = ['Aadhaar', 'PAN', 'Driving licence', 'Voter ID', 'Passport', 'Other']

/* the hubs in scope and the one picked (kept for the session, shared by both screens) */
export function useHubs() {
  const [hubs, setHubs] = useState(null)
  const [err, setErr] = useState('')
  const [hubId, setHubId] = useState(() => sessionStorage.getItem(HUB_KEY) || '')
  const load = useCallback(() => {
    setErr('')
    lastMileApi.hubs().then((d) => setHubs(d.rows), (e) => setErr(e.message || 'Could not load hubs'))
  }, [])
  useEffect(() => { load() }, [load])
  const valid = hubs?.some((h) => String(h.id) === String(hubId))
  const k = valid ? String(hubId) : hubs?.[0] ? String(hubs[0].id) : ''
  const pick = (v) => { sessionStorage.setItem(HUB_KEY, v); setHubId(v) }
  return { hubs, err, load, k, pick, hub: hubs?.find((h) => String(h.id) === k) }
}

export function HubSel({ hubs, k, onPick, all }) {
  return (
    <select aria-label="Station" className={selCls} value={k} onChange={(e) => onPick(e.target.value)}>
      {all && <option value="">{all}</option>}
      {hubs.map((h) => <option key={h.id} value={h.id}>{h.name}{h.city ? `, ${h.city}` : ''}</option>)}
    </select>
  )
}

export const once = () => {
  const busy = { on: false }
  return async (fn) => {
    if (busy.on) return
    busy.on = true
    try { await fn() } finally { busy.on = false }
  }
}

/* ───────────────────────── Delivery station (Manual dispatch) ───────────────────────── */
export function LiveStation({ readOnly }) {
  const toast = useToast()
  const { user } = useAuth()
  const canCrew = permOf(user?.role, 'crew-management') === 'edit'
  const { hubs, err, load: loadHubs, k, pick, hub } = useHubs()
  const [ready, setReady] = useState(null)
  const [riders, setRiders] = useState([])
  const [runs, setRuns] = useState([])
  const [sel, setSel] = useState([])
  const [rider, setRider] = useState('')
  const [close, setClose] = useState(null) // { d, cash, note, err }
  const [add, setAdd] = useState(null) // rider form
  const [held, setHeld] = useState([])
  const [ctr, setCtr] = useState(null) // counter handover
  const [lerr, setLerr] = useState('')
  const run = useRef(once()).current
  const seq = useRef(0)

  const load = useCallback(async () => {
    if (!k) return
    const my = ++seq.current
    setLerr('')
    try {
      const [r, rs, ds, cp] = await Promise.all([lastMileApi.ready(k), lastMileApi.riders({ hubId: k, status: 'active' }), lastMileApi.sheets({ hubId: k, status: 'all', pageSize: 50 }), exceptionsApi.counter(k)])
      if (my !== seq.current) return
      setReady(r.rows)
      setRiders(rs.rows)
      setRuns(ds.rows)
      setHeld(cp.rows)
      setSel((s) => s.filter((id) => r.rows.some((x) => x.orderId === id && !x.blocked)))
    } catch (e) {
      if (my === seq.current) setLerr(e.message || 'Could not load the station')
    }
  }, [k])
  useEffect(() => { setReady(null); setSel([]); setRiders([]); setRuns([]); setHeld([]); load() }, [load]) // nothing of the last station stays on screen

  if (err) return <><PageHead title="Manual dispatch" /><Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={loadHubs}>Try again</LinkBtn></p></Card></>
  if (!hubs) return <><PageHead title="Manual dispatch" /><Card><p className="text-[14.5px] text-muted">Loading…</p></Card></>
  if (!k) return <><PageHead title="Manual dispatch" /><Empty>No delivery stations in this scope</Empty></>

  const pickable = (ready || []).filter((o) => !o.blocked)
  const riderNow = riders.some((r) => r.code === rider) ? rider : riders.slice().sort((a, b) => a.onRun - b.onRun)[0]?.code || ''
  const mk = () => run(async () => {
    if (!sel.length) return toast('Select shipments first', true)
    if (!riderNow) return toast('Add a rider for this station first', true)
    try {
      const r = await lastMileApi.dispatch({ hubId: Number(k), riderCode: riderNow, orderIds: sel })
      // a load that needs approval opens a request (HTTP 202) instead: nothing went out
      if (r.request) toast(sel.length === 1 ? `${ready?.find((o) => o.orderId === sel[0])?.awb || sel[0]} needs approval · ${r.request.reqNo}` : `${r.request.reqNo} sent for approval`)
      else toast(`${r.runNo} issued with ${plural(r.added, 'shipment')}`)
      setSel([])
      await load()
    } catch (e) { toast(e.message, true) }
  })
  const closeGo = () => run(async () => {
    const c = close
    if (String(c.cash).trim() === '' || !Number.isFinite(+c.cash)) return setClose({ ...c, err: 'Enter the cash deposited by the rider' })
    if (+c.cash < 0) return setClose({ ...c, err: 'Cash deposited cannot be negative' })
    if (+c.cash > MAX_CASH) return setClose({ ...c, err: `Cash deposited cannot be more than ${inr(MAX_CASH)}` })
    try {
      const r = await lastMileApi.close(c.d.runNo, { cashReceived: Math.round(+c.cash * 100) / 100, note: c.note.trim() })
      const diff = r.cashReceived - r.cashExpected
      toast(diff === 0 ? `${r.runNo} closed, cash matched` : diff < 0 ? `${r.runNo} closed with ${inr(-diff)} short` : `${r.runNo} closed with ${inr(diff)} excess`, diff !== 0)
      setClose(null)
      await load()
    } catch (e) {
      // the cash due changed since the list loaded (another delivery came in): the server asks for the reason
      const need = e.status === 422 && /reason/i.test(e.message || '')
      setClose((x) => x && { ...x, err: e.message, needNote: x.needNote || need })
      if (need) load()
    }
  })
  const addGo = () => run(async () => {
    const f = add
    if (f.name.trim().length < 2) return setAdd({ ...f, err: 'Enter the rider name' })
    if (!/^[6-9]\d{9}$/.test(f.mobile.replace(/\D/g, '').slice(-10))) return setAdd({ ...f, err: 'Enter a 10-digit mobile number' })
    try {
      const r = await lastMileApi.addRider({ name: f.name.trim(), mobile: f.mobile, hubId: Number(k), vehicleType: f.vehicleType, vehicleNo: f.vehicleNo.trim(), codLimit: Number(f.codLimit) || 0 })
      toast(`${r.name} added as ${r.code}`)
      setAdd(null)
      await load()
      loadHubs()
    } catch (e) { setAdd((x) => x && { ...x, err: e.message }) }
  })

  return (
    <>
      <PageHead
        title={hub.name}
        sub={`Last-mile station${hub.city ? ` in ${hub.city}` : ''}. Inbound scan against the hub shuttle, sort to riders, issue run sheets and reconcile COD at close.`}
        actions={<HubSel hubs={hubs} k={k} onPick={pick} />}
      />
      {lerr && <Card><p className="text-[14.5px] text-muted">{lerr} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card>}
      <Grid>
        <Card title="Inbound scan">
          <p className="mb-2 text-[14px] text-muted">Shipments from WMS trucks are received in Hub operations, then they show here ready to go out.</p>
          <Link to="/hub-operations/inbound-receiving" className="font-semibold text-info">Open inbound receiving</Link>
        </Card>
        <Card title="Riders" action={!readOnly && canCrew && <LinkBtn onClick={() => setAdd({ name: '', mobile: '', vehicleType: 'bike', vehicleNo: '', codLimit: '', err: '' })}>Add rider</LinkBtn>}>
          {riders.length ? (
            <Table cols={['Rider', 'Mobile', 'Vehicle', 'On run#', 'COD limit#']}>
              {riders.map((r) => <tr key={r.code}><Td>{r.name}<br /><small className="font-mono text-muted">{r.code}</small></Td><Td className="font-mono">{r.mobileMasked}</Td><Td>{r.vehicleType}{r.vehicleNo ? ` · ${r.vehicleNo}` : ''}</Td><Td num>{r.onRun}</Td><Td num>{r.codLimit ? inr(r.codLimit) : 'No limit'}</Td></tr>)}
            </Table>
          ) : <Empty>No riders at this station yet{canCrew && !readOnly ? '. Add one to issue run sheets.' : ''}</Empty>}
        </Card>
      </Grid>

      <Card title="Sort & issue run sheet">
        {!ready ? <p className="text-[14.5px] text-muted">Loading…</p> : ready.length ? (
          <>
            <Table cols={[<input key="all" type="checkbox" className="size-4" aria-label="Select all" disabled={readOnly || !pickable.length} checked={pickable.length > 0 && pickable.every((o) => sel.includes(o.orderId))} onChange={(e) => setSel(e.target.checked ? pickable.map((o) => o.orderId) : [])} />, 'AWB', 'Area', 'Pincode', 'Payment']}>
              {ready.map((o) => (
                <tr key={o.orderId}>
                  <Td><input type="checkbox" className="size-4" aria-label={`Select ${o.orderId}`} disabled={readOnly || Boolean(o.blocked)} checked={sel.includes(o.orderId)} onChange={(e) => setSel((s) => (e.target.checked ? [...s, o.orderId] : s.filter((x) => x !== o.orderId)))} /></Td>
                  <Td><span className="font-mono">{o.awb || o.orderId}</span><br /><small className="font-mono text-muted">{o.orderId}</small>
                    {o.attempts > 0 && <><br /><small className="font-semibold text-accent">Attempt {o.attempts + 1} · last: {o.lastFail}</small></>}
                    {(o.reattemptOn || o.addressChanged) && <><br /><small className="text-muted">{o.addressChanged ? 'Address updated · ' : ''}{o.reattemptOn ? `Re-attempt ${fD(`${o.reattemptOn}T00:00`)}${o.slot ? ` · ${o.slot}` : ''}` : ''}</small></>}
                    {o.blocked && <><br /><small className="font-semibold text-accent">{o.blocked}</small></>}
                  </Td>
                  <Td>{o.area || o.city}</Td>
                  <Td className="font-mono">{o.pincode}</Td>
                  <Td>{o.payment === 'COD' ? <Badge tone="y">COD {inr(o.codAmount)}</Badge> : o.payment}</Td>
                </tr>
              ))}
            </Table>
            {!readOnly && (
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <Field label="Rider">
                  <select className={inputCls} value={riderNow} onChange={(e) => setRider(e.target.value)} disabled={!riders.length}>
                    {riders.length ? riders.map((r) => <option key={r.code} value={r.code}>{r.name} · {r.onRun} out</option>) : <option value="">No riders</option>}
                  </select>
                </Field>
                <Button variant="primary" className="mb-2.5" onClick={mk}>Create run sheet for selected</Button>
              </div>
            )}
          </>
        ) : <Empty>No shipments waiting to go out</Empty>}
      </Card>

      <Card title="Run sheets (DRS)">
        {runs.length ? (
          <Table cols={['DRS', 'Rider', 'Shipments#', 'Delivered#', 'Failed#', 'Pending#', 'COD cash due#', 'Status', '']}>
            {runs.map((d) => (
              <tr key={d.runNo}>
                <Td className="font-mono">{d.runNo}<br /><small className="font-sans text-muted">{fT(d.openedAt)}</small></Td>
                <Td>{d.rider?.name}</Td><Td num>{d.planned}</Td><Td num>{d.delivered}</Td><Td num>{d.failed}</Td><Td num>{d.pending}</Td>
                <Td num>{inr(d.cashDue)}{d.status === 'closed' && d.cashReceived !== d.cashExpected && <><br /><small className="text-accent">deposited {inr(d.cashReceived)}</small></>}</Td>
                <Td><Badge tone={d.status === 'closed' ? 'g' : 'y'}>{d.status === 'closed' ? 'Closed' : 'Open'}</Badge></Td>
                <Td className="whitespace-nowrap">{!readOnly && d.status === 'open' && !d.mixed && <Button small onClick={() => setClose({ d, cash: d.cashDue, note: '', err: '' })}>Close &amp; reconcile</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No run sheets issued yet</Empty>}
      </Card>

      <Grid>
        <Card title="Counter pickups">
          {held.length ? held.map((o) => (
            <div key={o.id} className="flex items-center justify-between gap-2 border-b border-line py-2 last:border-0">
              <span><span className="font-mono">{o.awb || o.orderId}</span>{o.awb && <small className="ml-1 font-mono text-muted">{o.orderId}</small>} {o.consignee}<br /><small className={o.overdue ? 'font-semibold text-accent' : 'text-muted'}>Held since {fT(o.heldSince)}{o.overdue ? ' · pickup window over' : ''}</small></span>
              {!readOnly && <Button small variant="primary" onClick={() => setCtr({ o, rcv: o.consignee || '', rel: 'Self', idType: 'Aadhaar', idLast4: '', pm: 'Cash', otp: '', err: '' })}>Hand over</Button>}
            </div>
          )) : <Empty>No parcels on the pickup shelf</Empty>}
        </Card>
        <ReverseCard key={k} hubId={k} riders={riders} readOnly={readOnly} />
      </Grid>

      {close && (
        <Modal title={`Close ${close.d.runNo}`} onClose={() => setClose(null)} footer={<><Button onClick={() => setClose(null)}>Cancel</Button><Button variant="primary" onClick={closeGo}>Close run sheet</Button></>}>
          <dl className="mb-3 grid grid-cols-[150px_1fr] gap-y-1.5 text-[14.5px]">
            <dt className="text-muted">Rider</dt><dd>{close.d.rider?.name}</dd>
            <dt className="text-muted">Cash COD due</dt><dd><b>{inr(close.d.cashDue)}</b></dd>
            <dt className="text-muted">Not attempted</dt><dd>{close.d.pending ? `${plural(close.d.pending, 'shipment')} will move to NDR` : 'None'}</dd>
          </dl>
          <Field label="Cash deposited by rider (₹)"><input type="number" min="0" max={MAX_CASH} step="0.01" className={inputCls} value={close.cash} onChange={(e) => setClose({ ...close, cash: e.target.value, err: '' })} /></Field>
          {(Number(close.cash) !== close.d.cashDue || close.needNote) && <Field label="Reason for the difference"><input className={inputCls} maxLength={400} value={close.note} onChange={(e) => setClose({ ...close, note: e.target.value, err: '' })} /></Field>}
          {close.err && <p className="mt-2 text-[14px] font-semibold text-accent">{close.err}</p>}
        </Modal>
      )}
      {ctr && <CounterModal c={ctr} setC={setCtr} toast={toast} onDone={load} />}
      {add && (
        <Modal title={`Add rider · ${hub.name}`} onClose={() => setAdd(null)} footer={<><Button onClick={() => setAdd(null)}>Cancel</Button><Button variant="primary" onClick={addGo}>Add rider</Button></>}>
          <div className="grid gap-x-3 sm:grid-cols-2">
            <Field label="Name"><input className={inputCls} maxLength={120} value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value, err: '' })} autoFocus /></Field>
            <Field label="Mobile"><input className={inputCls} inputMode="numeric" maxLength={14} value={add.mobile} onChange={(e) => setAdd({ ...add, mobile: e.target.value, err: '' })} /></Field>
            <Field label="Vehicle"><select className={inputCls} value={add.vehicleType} onChange={(e) => setAdd({ ...add, vehicleType: e.target.value })}>{VEHICLES.map((v) => <option key={v}>{v}</option>)}</select></Field>
            <Field label="Vehicle number"><input className={inputCls} maxLength={20} value={add.vehicleNo} onChange={(e) => setAdd({ ...add, vehicleNo: e.target.value })} /></Field>
            <Field label="COD limit (₹, empty = no limit)"><input type="number" min="0" className={inputCls} value={add.codLimit} onChange={(e) => setAdd({ ...add, codLimit: e.target.value })} /></Field>
          </div>
          {add.err && <p className="mt-2 text-[14px] font-semibold text-accent">{add.err}</p>}
        </Modal>
      )}
    </>
  )
}

/* ───────────────────────── Customer delivery (Riders on run) ───────────────────────── */
export function LiveRidersOnRun({ readOnly }) {
  const toast = useToast()
  const { hubs, err, load: loadHubs, pick } = useHubs()
  const [f, setF] = useState(() => sessionStorage.getItem(HUB_KEY + '_filter') || '')
  const [runs, setRuns] = useState(null)
  const [more, setMore] = useState(0) // open sheets beyond the 30 shown
  const [done, setDone] = useState([])
  const [att, setAtt] = useState(null)
  const [lerr, setLerr] = useState('')
  const seq = useRef(0)
  const load = useCallback(async () => {
    const my = ++seq.current
    setLerr('')
    try {
      const open = await lastMileApi.sheets({ status: 'open', pageSize: 30, ...(f ? { hubId: f } : {}) })
      const closed = await lastMileApi.sheets({ status: 'closed', pageSize: 10, ...(f ? { hubId: f } : {}) })
      const det = await Promise.all([...open.rows, ...closed.rows].map((d) => lastMileApi.sheet(d.runNo).catch(() => null)))
      if (my !== seq.current) return
      const all = det.filter(Boolean)
      setRuns(all.filter((d) => d.status === 'open'))
      setMore(Math.max(0, (open.total ?? 0) - open.rows.length))
      const since = new Date(); since.setHours(0, 0, 0, 0)
      setDone(all.flatMap((d) => d.items.filter((i) => i.outcome === 'delivered' && new Date(i.outcomeAt) >= since).map((i) => ({ ...i, runNo: d.runNo }))).sort((a, b) => (a.outcomeAt < b.outcomeAt ? 1 : -1)).slice(0, 15))
    } catch (e) {
      if (my === seq.current) setLerr(e.message || 'Could not load riders on run')
    }
  }, [f])
  useEffect(() => { load() }, [load])
  const setFilter = (v) => { sessionStorage.setItem(HUB_KEY + '_filter', v); setF(v); if (v) pick(v) }

  return (
    <>
      <PageHead
        title="Customer delivery"
        sub="Riders on the road with their run sheets. Each attempt captures OTP, payment, open-box and doorstep QC checks, and exchange pickups in the same visit."
        actions={hubs && <HubSel hubs={hubs} k={hubs.some((h) => String(h.id) === f) ? f : ''} onPick={setFilter} all="All stations" />}
      />
      {(err || lerr) && <Card><p className="text-[14.5px] text-muted">{err || lerr} <LinkBtn onClick={() => { loadHubs(); load() }}>Try again</LinkBtn></p></Card>}
      {more > 0 && <p className="mb-2 text-[13.5px] text-muted">Showing 30 run sheets; {more} more are open. Pick a station to see them.</p>}
      {!runs ? (!err && !lerr && <Card><p className="text-[14.5px] text-muted">Loading…</p></Card>) : runs.length ? (
        <div className="mb-4 grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,520px),1fr))] [&>section]:mb-0">
          {runs.map((d) => {
            const pend = d.items.filter((i) => i.outcome === 'pending')
            const attempted = d.items.length - pend.length
            const cod = pend.reduce((a, i) => a + (i.payment === 'COD' ? i.codAmount : 0), 0)
            return (
              <Card key={d.runNo} title={d.rider?.name || d.runNo}>
                <p className="text-[13.5px] text-muted">{d.hub?.name} · <span className="font-mono">{d.runNo}</span></p>
                <Bar p={(attempted / Math.max(1, d.items.length)) * 100} />
                <p className="my-1.5 text-[13.5px] text-muted">{`${attempted} of ${d.items.length} attempted · COD still to collect ${inr(cod)}`}</p>
                {pend.length ? (
                  <ul className="mt-3 flex flex-col divide-y divide-line">
                    {pend.map((i) => (
                      <li key={i.orderId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <div className="min-w-0 text-[14px]"><span className="font-mono">{i.awb || i.orderId}</span> {i.consignee}{i.awb && <small className="ml-1 font-mono text-muted">{i.orderId}</small>}<br /><small className="text-muted">{i.address}</small>
                          <div className="mt-0.5">{i.payment === 'COD' && <Badge tone="y">COD {inr(i.codAmount)}</Badge>} {i.attempt > 1 && <small className="font-semibold text-accent">Attempt {i.attempt}</small>}</div>
                        </div>
                        {!readOnly && <Button small variant="primary" onClick={() => setAtt({ d, i })}>Attempt</Button>}
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-3 text-[13.5px] text-muted">Run complete. Close the DRS at the station to reconcile cash.</p>}
              </Card>
            )
          })}
        </div>
      ) : <div className="mb-4"><Empty>No riders out. Issue run sheets from the Delivery station screen.</Empty></div>}
      <Card title="Delivered today">
        <Table cols={['AWB', 'Consignee', 'Received by', 'Payment', 'Checks', 'Time']}>
          {done.map((i) => (
            <tr key={`${i.runNo}:${i.orderId}`}>
              <Td className="font-mono">{i.awb || i.orderId}</Td><Td>{i.consignee}</Td><Td>{i.pod.receiverName}{i.pod.relation ? ` (${i.pod.relation})` : ''}</Td>
              <Td>{i.payment === 'COD' ? `${inr(i.codAmount)} · ${i.pod.payMode}` : i.payment}</Td>
              <Td>{i.pod.otp === 'verified' ? 'OTP' : '—'}</Td>
              <Td className="whitespace-nowrap">{fT(i.pod.at)}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      {att && <LiveAttemptModal d={att.d} i={att.i} onClose={() => setAtt(null)} onDone={load} toast={toast} reasons={att.d.reasons} />}
    </>
  )
}

function LiveAttemptModal({ d, i, onClose, onDone, toast, reasons = [] }) {
  const [f, setF] = useState({ otp: '', rcv: i.consignee || '', rel: 'Self', pm: 'Cash', nr: reasons[0] || '', note: '' })
  const [err, setErr] = useState('')
  const run = useRef(once()).current
  const go = () => run(async () => {
    if (f.rcv.trim().length < 2) return setErr('Enter who received the shipment')
    if (i.otpOnOrder && ((i.otpNeeded ?? true) || f.otp.trim()) && !/^\d{4,8}$/.test(f.otp.trim())) return setErr('Ask the customer for the delivery OTP')
    try {
      await lastMileApi.deliver(d.runNo, i.orderId, { receiverName: f.rcv.trim(), relation: f.rel, ...(i.payment === 'COD' ? { payMode: f.pm } : {}), ...(f.otp.trim() ? { otp: f.otp.trim() } : {}) })
      toast(`${i.awb || i.orderId} delivered`)
      onClose()
      onDone()
    } catch (e) { setErr(e.message) }
  })
  const fail = () => run(async () => {
    try {
      const r = await lastMileApi.fail(d.runNo, i.orderId, { reason: f.nr, note: f.note.trim() })
      toast(r.autoRto ? `${i.awb || i.orderId} attempt ${r.attempt} failed · returning to origin` : `${i.awb || i.orderId} marked undelivered (attempt ${r.attempt})`, true)
      onClose()
      onDone()
    } catch (e) { setErr(e.message) }
  })
  return (
    <Modal title={`Deliver ${i.awb || i.orderId}`} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={go}>Confirm delivery</Button></>}>
      <p className="mb-3 text-[14.5px]"><b className="font-mono">{i.awb || i.orderId}</b> · {i.consignee}<br /><small className="text-muted">{i.address} · {i.phoneMasked}</small>{i.instructions && <><br /><small>{i.instructions}</small></>}</p>
      <div className="grid gap-x-3 sm:grid-cols-2">
        {i.otpOnOrder && <Field label="Customer OTP"><input className={inputCls} inputMode="numeric" maxLength={8} autoComplete="off" value={f.otp} onChange={(e) => setF({ ...f, otp: e.target.value })} /></Field>}
        <Field label="Received by"><input className={inputCls} maxLength={80} value={f.rcv} onChange={(e) => setF({ ...f, rcv: e.target.value })} /></Field>
        <Field label="Relation"><select className={inputCls} value={f.rel} onChange={(e) => setF({ ...f, rel: e.target.value })}>{RELATIONS.map((v) => <option key={v}>{v}</option>)}</select></Field>
        {i.payment === 'COD' && <Field label={`Collect ${inr(i.codAmount)} by`}><select className={inputCls} value={f.pm} onChange={(e) => setF({ ...f, pm: e.target.value })}>{['Cash', 'UPI'].map((v) => <option key={v}>{v}</option>)}</select></Field>}
      </div>
      <details className="mt-3 rounded-lg border border-line p-3">
        <summary className="cursor-pointer font-semibold">Could not deliver?</summary>
        <Field label="Reason"><select className={inputCls} value={f.nr} onChange={(e) => setF({ ...f, nr: e.target.value })}>{reasons.map((v) => <option key={v}>{v}</option>)}</select></Field>
        <Field label="Note (optional)"><input className={inputCls} maxLength={400} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
        <Button small variant="red" onClick={fail}>Record failed attempt</Button>
      </details>
      {err && <p className="mt-2 text-[14px] font-semibold text-accent">{err}</p>}
    </Modal>
  )
}

/* the customer collects at the station counter (POD at the counter); a parcel not collected returns to origin */
function CounterModal({ c, setC, toast, onDone }) {
  const run = useRef(once()).current
  const o = c.o
  const close = () => setC(null)
  const go = () => run(async () => {
    if (c.rcv.trim().length < 2) return setC({ ...c, err: 'Enter who collected the shipment' })
    if (c.idLast4 && !/^\d{4}$/.test(c.idLast4)) return setC({ ...c, err: 'Enter only the last 4 digits of the ID' })
    if (o.otpOnOrder && ((o.otpNeeded ?? true) || c.otp.trim()) && !/^\d{4,8}$/.test(c.otp.trim())) return setC({ ...c, err: 'Ask the customer for the delivery OTP' })
    try {
      const r = await exceptionsApi.handover(o.id, { receiverName: c.rcv.trim(), relation: c.rel, ...(c.idLast4 ? { idType: c.idType, idLast4: c.idLast4 } : {}), ...(o.payment === 'COD' ? { payMode: c.pm } : {}), ...(c.otp.trim() ? { otp: c.otp.trim() } : {}) })
      toast(r?.closed ? r.message : `${o.awb || o.orderId} collected at counter`, Boolean(r?.closed)) // closed in OMS meanwhile: the server's reason
      close()
      onDone()
    } catch (e) { setC((x) => x && { ...x, err: e.message }) }
  })
  const rto = () => run(async () => {
    try {
      const r = await exceptionsApi.counterRto(o.id)
      toast(r?.closed ? r.message : `${o.awb || o.orderId} return to origin${r.wms?.wmsReturnNo ? ` · WMS ${r.wms.wmsReturnNo}` : ''}`, true)
      close()
      onDone()
    } catch (e) { setC((x) => x && { ...x, err: e.message }) }
  })
  return (
    <Modal title={`Hand over ${o.awb || o.orderId}`} onClose={close} footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" onClick={go}>Confirm handover</Button></>}>
      <p className="mb-3 text-[14.5px]"><b className="font-mono">{o.awb || o.orderId}</b> · {o.consignee}<br /><small className="text-muted">{o.phoneMasked} · held until {fT(o.heldUntil)}</small></p>
      <div className="grid gap-x-3 sm:grid-cols-2">
        {o.otpOnOrder && <Field label="Customer OTP"><input className={inputCls} inputMode="numeric" maxLength={8} autoComplete="off" value={c.otp} onChange={(e) => setC({ ...c, otp: e.target.value, err: '' })} /></Field>}
        <Field label="Received by"><input className={inputCls} maxLength={80} value={c.rcv} onChange={(e) => setC({ ...c, rcv: e.target.value, err: '' })} /></Field>
        <Field label="Relation"><select className={inputCls} value={c.rel} onChange={(e) => setC({ ...c, rel: e.target.value })}>{RELATIONS.map((v) => <option key={v}>{v}</option>)}</select></Field>
        <Field label="ID proof"><select className={inputCls} value={c.idType} onChange={(e) => setC({ ...c, idType: e.target.value })}>{ID_TYPES.map((v) => <option key={v}>{v}</option>)}</select></Field>
        <Field label="ID last 4 digits"><input className={inputCls} inputMode="numeric" maxLength={4} autoComplete="off" value={c.idLast4} onChange={(e) => setC({ ...c, idLast4: e.target.value.replace(/\D/g, ''), err: '' })} /></Field>
        {o.payment === 'COD' && <Field label={`Collect ${inr(o.codAmount)} by`}><select className={inputCls} value={c.pm} onChange={(e) => setC({ ...c, pm: e.target.value })}>{['Cash', 'UPI'].map((v) => <option key={v}>{v}</option>)}</select></Field>}
      </div>
      <details className="mt-3 rounded-lg border border-line p-3">
        <summary className="cursor-pointer font-semibold">Not collected?</summary>
        <p className="my-2 text-[13.5px] text-muted">The parcel goes back to origin and WMS opens its RTO return.</p>
        <Button small variant="red" onClick={rto}>Return to origin</Button>
      </details>
      {c.err && <p className="mt-2 text-[14px] font-semibold text-accent">{c.err}</p>}
    </Modal>
  )
}
