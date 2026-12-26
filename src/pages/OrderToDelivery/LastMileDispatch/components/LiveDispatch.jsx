// Last-mile dispatch on live data (api mode): Pending allocation, Dispatch approval and Reassignment.
// Same screens and wording as the reference; the rules (approval, drops, COD caps, handover) live on the server
// (Backend src/dms/services/dispatchApproval.js, dispatchRules.js).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ServiceChips } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { lastMileApi } from '@/services/dmsApi.js'
import { Badge, Button, Card, Empty, Field, Grid, LinkBtn, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, inr, plural } from '@/utils/format.js'
import { ago } from './parts.jsx'
import { once } from './LiveLastMile.jsx'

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
      if (my === seq.current) setData(d)
    } catch (e) {
      if (my === seq.current) setErr(e.message || 'Could not load')
    }
  }, [fn])
  useEffect(() => { load() }, [load])
  return { data, err, load }
}

function Waiting({ title, err, load }) {
  return <><PageHead title={title} /><Card><p className="text-[14.5px] text-muted">{err ? <>{err} <LinkBtn onClick={load}>Try again</LinkBtn></> : 'Loading…'}</p></Card></>
}

// the reference's sort bay: the last two digits of the PIN code, B01–B12
const bayOf = (pin) => (/^\d{2,}$/.test(String(pin || '')) ? `B${String((+String(pin).slice(-2) % 12) + 1).padStart(2, '0')}` : '—')
const asOrder = (o) => ({ id: o.orderId, awb: o.awb })

/* ───────────────────────── Pending allocation ───────────────────────── */
const getPending = () => lastMileApi.pending()
export function LivePendingAllocation({ readOnly }) {
  const toast = useToast()
  const run = useRef(once()).current
  const { data, err, load } = useLoad(getPending)
  if (!data) return <Waiting title="Pending allocation" err={err} load={load} />
  const L = data.rows
  const al = (o) => run(async () => {
    try {
      const r = await lastMileApi.allocate({ orderId: o.orderId, riderCode: o.suggested?.code })
      if (r.request) toast(`${o.awb || o.orderId} needs approval · ${r.request.reqNo}`)
      else toast(`${o.awb || o.orderId} → ${r.rider.name} (${r.runNo})`)
    } catch (e) { toast(e.message, true) }
    await load()
  })

  return (
    <>
      <PageHead
        title={`${L.length} shipments waiting for a rider`}
        sub="Shipments sorted at delivery stations and not yet on a run sheet, with the least-loaded rider suggested."
        actions={<Link to="/lastmile-dispatch/auto-dispatch" className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-brand px-3.5 font-semibold">Auto-dispatch all</Link>}
      />
      <Card title="Pending allocation">
        <Table empty cols={['Shipment', 'Station', 'Bay', 'Service', 'Waiting', 'Suggested rider', '']}>
          {L.map((o) => {
            const h = o.since ? Math.round((Date.now() - new Date(o.since).getTime()) / 36e5) : 0
            const r = o.suggested
            return (
              <tr key={o.orderId}>
                <Td><AwbLink o={asOrder(o)} /><br /><small className="text-muted">{o.consignee}</small></Td>
                <Td>{o.hub?.name}</Td>
                <Td className="font-mono">{bayOf(o.pincode)}</Td>
                <Td><ServiceChips o={{ opt: o.service || 'Standard', slot: o.slot, pay: o.payment, cod: o.codAmount }} /></Td>
                <Td className={h > 6 ? 'font-semibold text-accent' : ''}>{h} h</Td>
                <Td>{r ? <>{r.name} <small>({r.out} out)</small></> : '—'}</Td>
                <Td>
                  {o.blocked ? <small className="text-muted">{o.blocked}</small>
                    : !readOnly && !o.request && r && <Button small variant="primary" onClick={() => al(o)}>Allocate</Button>}
                </Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}

/* ───────────────────────── Dispatch approval ───────────────────────── */
const getRequests = () => lastMileApi.requests()
export function LiveDispatchApproval({ readOnly }) {
  const toast = useToast()
  const run = useRef(once()).current
  const { data, err, load } = useLoad(getRequests)
  if (!data) return <Waiting title="Dispatch approval" err={err} load={load} />
  const P = data.pending
  const D = data.decided
  const can = !readOnly && data.canDecide
  const decide = (a, ok) => run(async () => {
    try {
      const r = await lastMileApi.decide(a.reqNo, { decision: ok ? 'approve' : 'reject' })
      toast(ok ? `${a.reqNo} approved · dispatched on ${r?.runNo}` : `${a.reqNo} rejected; shipments back in the queue`)
    } catch (e) { toast(e.message, true) }
    await load()
  })

  return (
    <>
      <PageHead title={`${plural(P.length, 'dispatch request')} awaiting approval`} sub="Large loads, high-value cargo and critical shipments need approval from city operations or the network admin before they go out." />
      {!can && <p className="mb-3 text-[14px] text-muted">You can see requests but only city operations or the network admin can approve them.</p>}
      <Card title="Pending">
        {P.length ? (
          <Table cols={['Request', 'Station', 'Shipments', 'Rider', 'Why approval is needed', 'Requested', '']}>
            {P.map((a) => (
              <tr key={a.reqNo}>
                <Td className="font-mono">{a.reqNo}</Td>
                <Td>{a.hub?.name}</Td>
                <Td>{a.shipments.map((o, i) => <span key={o.orderId}>{i > 0 && ' '}<AwbLink o={asOrder(o)} /></span>)}</Td>
                <Td><b>{a.rider.name}</b>{a.vehicleNo && <><br /><small className="font-mono text-muted">{a.vehicleNo}</small></>}</Td>
                <Td><small>{a.why.map((x, i) => <span key={x}>{i > 0 && <br />}{x}</span>)}</small></Td>
                <Td>{a.requestedBy}<br /><small className="text-muted">{ago(new Date(a.requestedAt).getTime())} ago · {a.source}</small></Td>
                <Td className="whitespace-nowrap">
                  {!readOnly && (
                    <div className="flex flex-wrap gap-1.5">
                      <Button small variant="primary" onClick={() => decide(a, true)}>Approve and dispatch</Button>
                      <Button small onClick={() => decide(a, false)}>Reject</Button>
                    </div>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>Nothing waiting for approval</Empty>}
      </Card>
      <Card title="Decided">
        {D.length ? (
          <Table cols={['Request', 'Shipments#', 'Rider', 'Decision', 'By']}>
            {D.map((a) => (
              <tr key={a.reqNo}>
                <Td className="font-mono">{a.reqNo}</Td><Td num>{a.shipments.length}</Td><Td>{a.rider.name}</Td>
                <Td><Badge tone={a.status === 'approved' ? 'g' : 'r'}>{a.status === 'approved' ? 'Approved' : 'Rejected'}</Badge>{a.note && <><br /><small className="text-muted">{a.note}</small></>}</Td>
                <Td>{a.decidedBy || ''}<br /><small className="text-muted">{a.decidedAt ? fT(a.decidedAt) : ''}</small></Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No decisions yet</Empty>}
      </Card>
    </>
  )
}

/* ───────────────────────── Reassignment ───────────────────────── */
const getRuns = () => Promise.all([lastMileApi.sheets({ status: 'open', pageSize: 100 }), lastMileApi.reassignments()]).then(([s, h]) => ({ runs: s.rows.filter((d) => d.pending > 0), hist: h.rows }))
export function LiveReassignment({ readOnly }) {
  const toast = useToast()
  const run = useRef(once()).current
  const { data, err, load } = useLoad(getRuns)
  const [rsD, setRsD] = useState('')
  const [detail, setDetail] = useState(null) // { runNo, items }
  const [riders, setRiders] = useState([])
  const [sel, setSel] = useState([])
  const [rsN, setRsN] = useState('')
  const [how, setHow] = useState('Meet on route')
  const [a, setA] = useState(false)
  const [b, setB] = useState(false)
  const [blk, setBlk] = useState('')
  const runs = data?.runs || []
  const d = runs.find((x) => x.runNo === rsD) || runs[0] || null
  const runNo = d?.runNo || ''
  const hubId = d?.hub?.id || ''
  const loadRun = useCallback(async () => {
    if (!runNo) return
    try {
      const [x, rs] = await Promise.all([lastMileApi.sheet(runNo), lastMileApi.riders({ hubId, status: 'active' })])
      setDetail({ runNo, items: x.items.filter((i) => i.outcome === 'pending'), rider: x.rider })
      setRiders(rs.rows)
    } catch (e) { toast(e.message, true) }
  }, [runNo, hubId, toast])
  useEffect(() => { setDetail(null); setSel([]); setA(false); setB(false); setBlk(''); loadRun() }, [loadRun])

  const sub = 'Move stops from one crew member to another. Both sides confirm the physical handover before the system changes the run sheet.'
  const hist = data?.hist || []
  const History = () => (
    <Card title="Reassignment history">
      {hist.length ? (
        <Table cols={['Time', 'Shipments#', 'From', 'To', 'Handover', 'By']}>
          {hist.map((x) => <tr key={x.at + x.to}><Td className="whitespace-nowrap">{fT(x.at)}</Td><Td num>{x.count}</Td><Td>{x.from}</Td><Td><b>{x.to}</b></Td><Td>{x.how} · both scans confirmed</Td><Td>{x.by}</Td></tr>)}
        </Table>
      ) : <Empty>No reassignments yet</Empty>}
    </Card>
  )
  if (!data) return <Waiting title="Reassignment" err={err} load={load} />
  if (!d) return <><PageHead title="Reassignment" sub="Move stops from one crew member to another with a confirmed handover." /><Empty>No open runs with pending stops</Empty></>

  const P = detail?.runNo === runNo ? detail.items : []
  const fromName = d.rider?.name || ''
  const others = riders.filter((r) => r.code !== d.rider?.code)
  const nr = others.find((r) => r.code === rsN) || others[0] || null
  const ok = sel.length && a && b && nr
  const resetChecks = () => { setA(false); setB(false); setBlk('') }
  const go = () => run(async () => {
    try {
      const r = await lastMileApi.reassign(runNo, { orderIds: sel, toRiderCode: nr.code, how })
      toast(r.message || `${plural(r.moved, 'stop')} moved to ${nr.name}`)
      setSel([])
      resetChecks()
      await load()
      await loadRun()
    } catch (e) {
      setBlk(e.message)
      toast(`Blocked: ${e.message}`, true)
    }
  })

  return (
    <>
      <PageHead title="Reassignment" sub={sub} />
      <Card>
        <Field label="Run">
          <select className={inputCls} value={runNo} onChange={(e) => { setRsD(e.target.value); setSel([]); resetChecks() }}>
            {runs.map((x) => <option key={x.runNo} value={x.runNo}>{x.runNo} · {x.rider?.name} · {x.hub?.name}</option>)}
          </select>
        </Field>
      </Card>
      <Grid>
        <Card title={`Existing crew: ${fromName}`}>
          <p className="mb-2 text-[13.5px] text-muted">{plural(P.length, 'pending stop')} · select the ones to move</p>
          <Table cols={['', 'Shipment', 'Address', 'Cargo']}>
            {P.map((o) => (
              <tr key={o.orderId}>
                <Td><input type="checkbox" className="size-4" aria-label={`Move ${o.awb || o.orderId}`} disabled={readOnly} checked={sel.includes(o.orderId)} onChange={(e) => { setBlk(''); setSel(e.target.checked ? [...sel, o.orderId] : sel.filter((x) => x !== o.orderId)) }} /></Td>
                <Td><AwbLink o={asOrder(o)} /></Td><Td><small>{o.pincode}</small></Td><Td><small>{o.weight} kg{o.codAmount ? ` · COD ${inr(o.codAmount)}` : ''}</small></Td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card title="New crew and handover">
          <Field label="New crew"><select className={inputCls} value={nr?.code || ''} onChange={(e) => { setRsN(e.target.value); resetChecks() }}>{others.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}</select></Field>
          <Field label="Handover point"><select className={inputCls} value={how} onChange={(e) => setHow(e.target.value)}>{['Meet on route', 'Back at station'].map((x) => <option key={x}>{x}</option>)}</select></Field>
          <p className="mb-3 text-[13.5px] text-muted">
            {!sel.length ? 'Select stops to move.' : blk ? <span className="font-semibold text-accent">Blocked: {blk}</span> : ''}
          </p>
          <label className="flex items-center gap-2 py-0.5 text-[14.5px]"><input type="checkbox" className="size-4" disabled={readOnly} checked={a} onChange={(e) => setA(e.target.checked)} />{` ${fromName} scanned the packages out`}</label>
          <label className="flex items-center gap-2 py-0.5 text-[14.5px]"><input type="checkbox" className="size-4" disabled={readOnly} checked={b} onChange={(e) => setB(e.target.checked)} />{` ${nr?.name || ''} scanned the packages in`}</label>
          {!readOnly && <Button variant="primary" className="mt-3" disabled={!ok} onClick={go}>Confirm handover and reassign</Button>}
        </Card>
      </Grid>
      <History />
    </>
  )
}
