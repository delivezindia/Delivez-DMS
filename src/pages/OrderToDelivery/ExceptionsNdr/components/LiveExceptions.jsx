/* Exceptions & NDR on live data (api mode): Exception cases (list + case), Workflow simulator, Customer responses and
   Interception (Backend src/dms/services/exceptionCases.js, intercept.js, ndrReplies.js). Same screens and wording as
   the reference; cases are opened by DMS from NDRs, damaged / missing hub discrepancies and rider vehicle breakdowns,
   a resolution acts through the NDR decision or the RTO, Replace is booked in Create delivery, a stop holds a
   shipment (no dispatch, no delivery) until released. No SMS, call or GPS is invented. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { exceptionsApi } from '@/services/dmsApi.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Empty, Field, Grid, Kpis, LinkBtn, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { useLoad, Waiting } from '@/pages/OrderToDelivery/HubOperations/components/LiveYard.jsx'
import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { fT } from '@/utils/format.js'
import { ACCT, EXT, EX_UI, ICP_ACT, REPLIES, ROOT, SEVH } from '../services/exceptions.js'

const BASE = '/exceptions-ndr/exception-cases'
const linkCls = 'inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-line bg-white px-3.5 font-semibold hover:border-ink'
const stTone = (c) => (c.status === 'Closed' ? 'g' : c.status === 'Awaiting approval' ? 'y' : 'b')
const ship = (x) => ({ id: x.orderId, awb: x.awb })
const STAGE = {
  received: ['At station', 'y'], undelivered: ['At station', 'y'], out_for_delivery: ['Out for delivery', 'b'], ndr: ['Failed attempt', 'r'], held: ['At counter', 'y'],
  in_transit: ['In transit', 'b'], delivered: ['Delivered', 'g'], rto: ['Return to origin', 'r'], rto_handed_over: ['Return to origin', 'r'], missing: ['Missing', 'r'], closed: ['Closed', 'n'],
}
const StageBadge = ({ st }) => { const [l, t] = STAGE[st] || [String(st || '—').replace(/_/g, ' '), 'n']; return <Badge tone={t}>{l}</Badge> }
const due = (c) => new Date(c.dueAt).getTime()
const canClose = (c) => !!c.resolution && (!EXT[c.type].ap[c.resolution] || !!c.approval) && (!EXT[c.type].inv || !!(c.investigation?.rc && c.investigation?.ca && c.investigation?.acc))

/* ── Exception cases ─────────────────────────────────────────────────────────────────────────── */
function CaseList() {
  const navigate = useNavigate()
  const fn = useCallback(() => exceptionsApi.cases(), [])
  const { data, err, load } = useLoad(fn)
  const [f, setF] = useState(EX_UI.f)
  if (!data) return <Waiting title="Exception cases" err={err} load={load} />
  const all = data.rows
  const L = all.filter((c) => (f === 'All' ? true : f === 'Overdue' ? c.overdue : c.type === f)).sort((a, b) => (a.status === 'Closed') - (b.status === 'Closed') || due(a) - due(b))
  const open = all.filter((c) => c.status !== 'Closed')
  const pick = (k) => { EX_UI.f = k; setF(k) }
  return (
    <>
      <PageHead title={`${open.length} open exception cases`} sub="Every failed or disrupted delivery as a case: classification, evidence, customer response, resolution, responsibility, SLA, approvals and investigation." actions={<Link to="/exceptions-ndr/workflow-simulator" className={linkCls}>Workflow simulator</Link>} />
      <Kpis items={[
        { v: open.length, l: 'Open' },
        { v: open.filter((c) => Date.now() > due(c)).length, l: 'Overdue', tone: 'r' },
        { v: open.filter((c) => c.status === 'Awaiting approval').length, l: 'Awaiting approval', tone: 'y' },
        { v: open.filter((c) => EXT[c.type]?.sev === 'Critical').length, l: 'Critical', tone: 'r' },
        { v: data.closed ?? all.filter((c) => c.status === 'Closed').length, l: 'Closed', tone: 'g' },
      ]} />
      <Segment value={f} onChange={pick} items={[['All', 'All'], ['Overdue', 'Overdue'], ...Object.keys(EXT).map((k) => [k, k])]} />
      <Card title="Cases">
        {L.length ? (
          <Table cols={['Case', 'Shipment', 'Exception', 'Severity', 'Owner', 'Due', 'Status', '']}>
            {L.map((c) => (
              <tr key={c.id} className={c.overdue ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td className="font-mono">{c.id}</Td>
                <Td><AwbLink o={ship(c)} /><br /><small className="text-muted">{c.orderId}</small></Td>
                <Td>{c.type}<br /><small className="font-mono text-muted">{EXT[c.type]?.code}</small></Td>
                <Td><Badge tone={SEVH[EXT[c.type]?.sev]}>{EXT[c.type]?.sev}</Badge></Td>
                <Td>{c.owner || <span className="font-semibold text-[#b06000]">Unassigned</span>}</Td>
                <Td className={`whitespace-nowrap ${c.overdue ? 'font-semibold text-accent' : ''}`}>{fT(due(c))}</Td>
                <Td>{c.status}</Td>
                <Td><Button small onClick={() => navigate(`${BASE}/${c.id}`)}>Open</Button></Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No cases</Empty>}
      </Card>
    </>
  )
}

const KVL = ({ rows }) => (
  <dl className="grid grid-cols-[150px_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 text-[14.5px]">
    {rows.filter(Boolean).map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="min-w-0">{v}</dd></div>)}
  </dl>
)
function BlurInput({ value, onSave, ...rest }) {
  const [v, setV] = useState(value ?? '')
  return <input className={inputCls} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== (value ?? '') && onSave(v)} {...rest} />
}

function CaseDetail({ readOnly }) {
  const { id } = useParams()
  const toast = useToast()
  const fn = useCallback(() => exceptionsApi.case(id), [id])
  const { data: c, err, load } = useLoad(fn)
  const [busy, setBusy] = useState(false)
  // field saves (on blur) queue here without blocking the buttons: a click right after typing is not lost, and the
  // action waits for the save, so the server sees the new text (Redirect reads Revised instructions)
  const pend = useRef(Promise.resolve())
  if (!c) {
    if (/not found/i.test(err)) return <><PageHead title="Exception case" sub="" /><Empty>No exception case found for {id}. <Link to={BASE} className="font-semibold text-info">Back to Exception cases</Link></Empty></>
    return <Waiting title={id} err={err} load={load} />
  }
  const e = EXT[c.type]
  const need = c.resolution && e.ap[c.resolution]
  const od = c.overdue
  const act = !readOnly
  const run = async (body) => {
    if (busy) return
    setBusy(true)
    try {
      await pend.current
      const r = await exceptionsApi.caseAct(c.id, body)
      toast(r.message || 'Saved')
      await load()
    } catch (x) { toast(x.message || 'Could not save', true) } finally { setBusy(false) }
  }
  const fld = (field) => (value) => {
    pend.current = pend.current
      .then(() => exceptionsApi.caseAct(c.id, { op: 'field', field, value }))
      .then(() => load(), (x) => toast(x.message || 'Could not save', true))
  }

  return (
    <>
      <PageHead title={c.id} sub={`${c.type} · ${c.awb || c.orderId} · ${c.consignee}`} actions={<Link to={BASE} className={linkCls}>All cases</Link>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <StageBadge st={c.stage} /><Badge tone={SEVH[e.sev]}>{e.sev}</Badge><Badge tone={stTone(c)}>{c.status}</Badge>{od && <Badge tone="r">Overdue</Badge>}
      </div>
      <Grid>
        <Card title="Identification">
          <KVL rows={[['Case ID', <span key="c" className="font-mono">{c.id}</span>], ['Shipment ID', <AwbLink key="a" o={ship(c)} />], ['OMS reference', <span key="r" className="font-mono">{c.orderId}</span>], c.source && ['Raised from', <span key="s" className="font-mono">{c.source}</span>]]} />
        </Card>
        <Card title="Classification">
          <KVL rows={[['Reason code', <span key="r"><span className="font-mono">{e.code}</span> · {c.reason || c.type}</span>], ['Severity', e.sev], ['Exception category', e.cat]]} />
        </Card>
        <Card title="Evidence">
          <KVL rows={[
            ['Photos', <span key="p">{c.photos} attached {act && c.status !== 'Closed' && <Button small className="ml-2" onClick={() => run({ op: 'photo' })}>Add photo</Button>}</span>],
            ['GPS', '—'],
            ['Scan records', <span key="s">{c.scans.length ? c.scans.map((x, i) => <span key={i}>{i > 0 && <br />}{fT(x.at).split(', ').pop()} {String(x.note).slice(0, 60)}</span>) : '—'}</span>],
            ['Required', e.ev.join(', ')],
          ]} />
          <label className="mt-3 flex flex-col gap-1 text-[13.5px] text-muted"><span>Notes</span><BlurInput key={c.id + 'n' + c.notes} value={c.notes} onSave={fld('notes')} placeholder="What was seen" disabled={readOnly} /></label>
        </Card>
        <Card title="Customer response">
          {c.contacts.length ? (
            <Table cols={['Time', 'Channel', 'Outcome']}>{c.contacts.map((a, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(a.at)}</Td><Td>{a.ch}</Td><Td>{a.out}</Td></tr>)}</Table>
          ) : <p className="text-muted">No contact attempts yet.</p>}
          {act && c.status !== 'Closed' && <div className="my-3 flex gap-2"><Button small onClick={() => run({ op: 'contact', channel: 'Call' })}>Call (masked)</Button><Button small onClick={() => run({ op: 'contact', channel: 'WhatsApp' })}>WhatsApp</Button></div>}
          <label className="mb-2 flex flex-col gap-1 text-[13.5px] text-muted"><span>Customer response</span><BlurInput key={c.id + 'r' + c.customerResponse} value={c.customerResponse} onSave={fld('resp')} placeholder="e.g. Deliver after 6 pm" disabled={readOnly} /></label>
          <label className="flex flex-col gap-1 text-[13.5px] text-muted"><span>Revised instructions</span><BlurInput key={c.id + 'i' + c.instructions} value={c.instructions} onSave={fld('instr')} placeholder="New slot, address or gate code" disabled={readOnly} /></label>
        </Card>
        <Card title="Resolution">
          {c.resolution ? (
            <p className="text-[14.5px]"><b>{c.resolution}</b>{c.resolvedAt ? ` · ${fT(c.resolvedAt)}` : ''}
              {c.resolution === 'Replace' && c.status !== 'Awaiting approval' && <><br /><Link to="/delivery-management/create-delivery" className="font-semibold text-info">Book the replacement in Create delivery</Link></>}
            </p>
          ) : act && c.status !== 'Closed' && (
            <div className="flex flex-wrap gap-2">
              {e.res.map((k) => <Button key={k} small disabled={busy} variant={e.ap[k] ? 'default' : 'primary'} onClick={() => run({ op: 'resolve', resolution: k })}>{e.ap[k] ? `${k} (needs ${e.ap[k].toLowerCase()} approval)` : k}</Button>)}
            </div>
          )}
        </Card>
        <Card title="Responsibility">
          <label className="mb-2 flex flex-col gap-1 text-[13.5px] text-muted"><span>Assigned employee</span>
            <select className={inputCls} value={c.owner} disabled={readOnly || busy} onChange={(ev) => fld('owner')(ev.target.value)}>
              <option value="">Unassigned</option>{[...new Set([...(c.owner ? [c.owner] : []), ...c.owners])].map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
          <KVL rows={[['Department', e.dept], ['Escalation owner', e.sev === 'Critical' ? 'City operations manager' : c.supervisor ? `${c.supervisor} (station supervisor)` : 'Station supervisor']]} />
        </Card>
        <Card title="SLA">
          <KVL rows={[['Case created', fT(c.openedAt)], ['Resolution deadline', `${fT(due(c))} (${e.sla} h)`], ['Status', od ? <span key="s" className="font-semibold text-accent">Overdue by {Math.round((Date.now() - due(c)) / 36e5)} h</span> : c.status === 'Closed' ? 'Met' : `${Math.max(0, Math.round((due(c) - Date.now()) / 36e5))} h left`]]} />
        </Card>
        <Card title="Approvals">
          {need ? (c.approval ? <p className="text-ok"><b>✓ {c.approval.k} approved by {c.approval.by}</b> · {fT(c.approval.at)}</p> : (
            <div>
              <p className="mb-2 text-[14.5px]">{c.resolution} needs <b>{need.toLowerCase()} approval</b>.</p>
              {act && <div className="flex gap-2"><Button small variant="primary" disabled={busy} onClick={() => run({ op: 'approve' })}>Approve</Button><Button small disabled={busy} onClick={() => run({ op: 'reject' })}>Reject</Button></div>}
            </div>
          )) : <p className="text-muted">No approval needed for this resolution.</p>}
        </Card>
        <Card title="Investigation">
          {e.inv ? (
            <div className="grid gap-2">
              <label className="flex flex-col gap-1 text-[13.5px] text-muted"><span>Root cause</span><select className={inputCls} value={c.investigation?.rc ?? ''} disabled={readOnly || busy} onChange={(ev) => fld('rc')(ev.target.value)}><option value="">Select</option>{ROOT.map((x) => <option key={x}>{x}</option>)}</select></label>
              <label className="flex flex-col gap-1 text-[13.5px] text-muted"><span>Corrective action</span><BlurInput key={c.id + 'ca' + (c.investigation?.ca ?? '')} value={c.investigation?.ca} onSave={fld('ca')} disabled={readOnly} /></label>
              <label className="flex flex-col gap-1 text-[13.5px] text-muted"><span>Accountability</span><select className={inputCls} value={c.investigation?.acc ?? ''} disabled={readOnly || busy} onChange={(ev) => fld('acc')(ev.target.value)}><option value="">Select</option>{ACCT.map((x) => <option key={x}>{x}</option>)}</select></label>
            </div>
          ) : <p className="text-muted">Not required for this exception type.</p>}
        </Card>
      </Grid>
      <Card title="Audit history">
        <Table cols={['Time', 'Change, action or communication', 'By']}>
          {c.log.slice().reverse().map((l, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(l.at)}</Td><Td>{l.text}</Td><Td>{l.by}</Td></tr>)}
        </Table>
      </Card>
      {act && c.status !== 'Closed' && <Button variant="primary" disabled={!canClose(c) || busy} onClick={() => run({ op: 'close' })}>Close case</Button>}
    </>
  )
}

export function LiveExceptionCases(props) {
  return (
    <Routes>
      <Route index element={<CaseList {...props} />} />
      <Route path=":id" element={<CaseDetail {...props} />} />
    </Routes>
  )
}

/* ── Workflow simulator ──────────────────────────────────────────────────────────────────────── */
export function LiveWorkflowSimulator() {
  const navigate = useNavigate()
  const fn = useCallback(() => exceptionsApi.cases(), [])
  const { data, err, load } = useLoad(fn)
  const [ty, setTy] = useState(() => (EXT[EX_UI.sim] ? EX_UI.sim : 'Customer unavailable'))
  const e = EXT[ty]
  const open = (data?.rows || []).filter((c) => c.type === ty && c.status !== 'Closed')
  const pick = (v) => { EX_UI.sim = v; setTy(v) }
  return (
    <>
      <PageHead title="Exception workflow simulator" sub="Each exception type has its own resolution path, evidence, approvals and deadline." />
      <Card>
        <label className="flex max-w-sm flex-col gap-1 text-[13.5px] text-muted">
          <span>Exception</span>
          <select className={inputCls} value={ty} onChange={(ev) => pick(ev.target.value)}>{Object.keys(EXT).map((k) => <option key={k}>{k}</option>)}</select>
        </label>
      </Card>
      <Grid>
        <Card title="Workflow">
          <ol className="flex flex-col gap-2">
            {e.steps.map((s, i) => <li key={s} className={`flex items-center gap-3 rounded-lg border p-3 ${i === 0 ? 'border-ink bg-brand/10' : 'border-line'}`}><b>{i + 1}. {s}</b></li>)}
          </ol>
        </Card>
        <Card title="Rules">
          <dl className="grid grid-cols-[170px_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 text-[14.5px]">
            {[
              ['Reason code', e.code], ['Category', e.cat], ['Severity', e.sev], ['Resolve within', `${e.sla} h`],
              ['Evidence', e.ev.join(', ')], ['Allowed resolutions', e.res.map((r) => (e.ap[r] ? `${r} (${e.ap[r].toLowerCase()} approval)` : r)).join(', ')],
              ['Investigation', e.inv ? 'Root cause, corrective action and accountability required' : 'Not required'], ['Owning department', e.dept],
            ].map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}
          </dl>
        </Card>
      </Grid>
      <Card title={`Open ${ty.toLowerCase()} cases`}>
        {!data ? <p className="text-[14.5px] text-muted">{err ? <>{err} <LinkBtn onClick={load}>Try again</LinkBtn></> : 'Loading…'}</p> : open.length ? (
          <Table cols={['Case', 'Shipment', 'Due', '']}>
            {open.map((c) => (
              <tr key={c.id}>
                <Td className="font-mono">{c.id}</Td><Td><AwbLink o={ship(c)} /></Td><Td className="whitespace-nowrap">{fT(due(c))}</Td>
                <Td><Button small onClick={() => navigate(`${BASE}/${c.id}`)}>Open</Button></Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>None open</Empty>}
      </Card>
    </>
  )
}

/* ── Customer responses ──────────────────────────────────────────────────────────────────────── */
export function LiveCustomerResponses({ readOnly }) {
  const toast = useToast()
  const fn = useCallback(() => exceptionsApi.ndr({}), [])
  const { data, err, load } = useLoad(fn)
  const [dlg, setDlg] = useState(null)
  const [rep, setRep] = useState(REPLIES[0])
  const [busy, setBusy] = useState(false)
  if (!data) return <Waiting title="Customer responses" err={err} load={load} />
  const L = data.rows
  const resp = L.filter((o) => o.customerReply)
  const call = async (p, fallback) => {
    if (busy) return
    setBusy(true)
    try { const r = await p(); toast(r?.message || fallback); await load(); return true } catch (x) { toast(x.message || 'Could not save', true); return false } finally { setBusy(false) }
  }
  const save = async () => { if (await call(() => exceptionsApi.reply(dlg.id, rep), 'Reply recorded; act on it in Failed deliveries')) setDlg(null) }

  return (
    <>
      <PageHead title={`${resp.length} of ${L.length} customers replied`} sub="Replies to the SMS, WhatsApp and IVR link sent after a failed delivery." />
      <Kpis items={[
        { v: `${L.length ? Math.round((resp.length / L.length) * 100) : 0}%`, l: 'Response rate' },
        { v: L.length - resp.length, l: 'Awaiting reply' },
        { v: `${RULE.respHrs} h`, l: 'Reply window before RTO review' },
      ]} />
      <Card title="Responses">
        <Table empty cols={['Shipment', 'Failure', 'Outreach', 'Reply', '']}>
          {L.map((o) => (
            <tr key={o.id}>
              <Td><AwbLink o={ship(o)} /><br /><small className="text-muted">{o.consignee}</small></Td>
              <Td>{o.reason}<br /><small className="text-muted">{fT(o.at)}</small></Td>
              <Td><small className="text-[13.5px]">{o.remindedAt ? `Reminder ${fT(o.remindedAt)}` : '—'}</small></Td>
              <Td>{o.customerReply ? <b>{o.customerReply}</b> : <span className="text-muted">No reply yet</span>}</Td>
              <Td className="whitespace-nowrap">
                <div className="flex flex-wrap items-center gap-1.5">
                  {!readOnly && !o.customerReply && <Button small disabled={busy} onClick={() => call(() => exceptionsApi.remind(o.id), 'Reminder recorded')}>Send reminder</Button>}
                  {!readOnly && <Button small onClick={() => { setDlg(o); setRep(REPLIES[0]) }}>Record reply</Button>}
                  <Link to="/exceptions-ndr/failed-deliveries" className="font-semibold text-info">Act</Link>
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
      {dlg && (
        <Modal title={`Customer reply · ${dlg.awb || dlg.orderId}`} onClose={() => setDlg(null)} footer={<Button variant="primary" disabled={busy} onClick={save}>Save</Button>}>
          <Field label="Reply"><select className={inputCls} value={rep} onChange={(e) => setRep(e.target.value)}>{REPLIES.map((x) => <option key={x}>{x}</option>)}</select></Field>
        </Modal>
      )}
    </>
  )
}

/* ── Interception ────────────────────────────────────────────────────────────────────────────── */
export function LiveInterception({ readOnly }) {
  const toast = useToast()
  const fn = useCallback(() => exceptionsApi.icpBoard(), [])
  const { data, err, load } = useLoad(fn)
  const [q, setQ] = useState(EX_UI.icq)
  const [o, setO] = useState(null) // { key, s } | { key, none }
  const [busy, setBusy] = useState(false)
  // the last lookup wins: an earlier answer arriving late does not show the wrong shipment
  const seq = useRef(0)
  const find = useCallback(async (k) => {
    const my = ++seq.current
    if (!k) return setO(null)
    let r
    try { r = { key: k, s: await exceptionsApi.icpFind(k) } } catch { r = { key: k, none: true } }
    if (my === seq.current) setO(r)
  }, [])
  const pick = (v) => { EX_UI.icq = v; setQ(v); find(v.trim().toUpperCase()) }
  // the shipment last looked up stays selected when the screen is opened again
  useEffect(() => { if (EX_UI.icq.trim()) find(EX_UI.icq.trim().toUpperCase()) }, [find])
  if (!data) return <Waiting title="Shipment interception" err={err} load={load} />
  const act = async (k) => {
    if (busy || !o?.s) return
    setBusy(true)
    try {
      const r = await exceptionsApi.icp(o.s.awb || o.s.orderId, k)
      toast(`${r.awb || r.orderId}: ${r.result}`)
    } catch (x) { toast(x.message?.startsWith('Not possible') ? `${o.s.awb || o.s.orderId}: ${x.message}` : x.message, true) }
    await Promise.all([load(), find(o.key)])
    setBusy(false)
  }
  const release = async (h) => {
    if (busy) return
    setBusy(true)
    try { await exceptionsApi.icpRelease(h.id); toast('Released') } catch (x) { toast(x.message, true) }
    await load()
    if (o?.s) await find(o.key)
    setBusy(false)
  }
  const s = o?.s

  return (
    <>
      <PageHead title="Shipment interception" sub="Stop, redirect or return a shipment that is already moving. What is possible depends on where it is." />
      <Card title="Find a shipment">
        <Field label="AWB or order ID">
          <input className={`${inputCls} max-w-md font-mono`} placeholder="e.g. DZ5020001652" value={q} onChange={(e) => setQ(e.target.value)} onBlur={() => q !== EX_UI.icq && pick(q)} onKeyDown={(e) => e.key === 'Enter' && pick(q)} />
        </Field>
        <p className="text-[13.5px] text-muted">In transit now: {data.moving.length ? data.moving.map((x, i) => <span key={x.orderId}>{i > 0 && ' · '}<LinkBtn className="font-mono text-[13px]" onClick={() => pick(x.awb || x.orderId)}>{x.awb || x.orderId}</LinkBtn></span>) : '—'}</p>
        {s ? (
          <>
            <p className="mt-3 text-[14px]">
              <span className="flex flex-wrap items-center gap-2"><AwbLink o={ship(s)} /><StageBadge st={s.stage} />{s.held && <Badge tone="r">On hold</Badge>}{s.payment && <Badge>{s.payment}</Badge>}</span>
              <small className="text-muted">{s.consignee}{s.place ? ` · ${s.place}` : ''}</small>
            </p>
            {!readOnly && (
              <div className="mt-2 flex flex-wrap gap-2">
                <Button disabled={busy} onClick={() => act('stop')}>Stop and hold</Button>
                <Button disabled={busy} onClick={() => act('counter')}>Redirect to counter pickup</Button>
                <Button disabled={busy} onClick={() => act('addr')}>Redirect to new address</Button>
                <Button disabled={busy} variant="red" onClick={() => act('rto')}>Return to origin</Button>
              </div>
            )}
          </>
        ) : o?.none ? <p className="mt-2 font-semibold text-accent">No shipment found</p> : null}
      </Card>
      <Card title={`On hold · ${data.holds.length}`}>
        <p className="-mt-1.5 mb-2.5 text-[13.5px] text-muted">Held shipments are skipped by auto-dispatch until released.</p>
        <Table empty cols={['Shipment', 'Status', 'Held since', '']}>
          {data.holds.map((x) => (
            <tr key={x.id}>
              <Td><AwbLink o={ship(x)} /></Td><Td><StageBadge st={x.stage} /></Td><Td className="whitespace-nowrap">{fT(x.since)}</Td>
              <Td>{!readOnly && <Button small variant="primary" disabled={busy} onClick={() => release(x)}>Release</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Interception log">
        <Table empty cols={['Time', 'Shipment', 'Action', 'Result']}>
          {data.log.map((x, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(x.at)}</Td><Td className="font-mono">{x.awb || x.orderId}</Td><Td>{ICP_ACT[x.action]}</Td><Td>{x.result}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
