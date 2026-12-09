import { useState } from 'react'
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { RIDERS } from '@/data/network.js'
import { fo } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { useNetwork } from '@/hooks/useNetwork.js'
import { supervisors } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { StatusBadge } from '@/components/ui/Badge.jsx'
import { Badge, Button, Card, Empty, Grid, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { fT } from '@/utils/format.js'
import { ACCT, DESKS, EXC, EXT, EX_UI, ROOT, SEVH, canApprove, canClose, caseActions, excDue, excSync, getCase, h01, isOver } from './services/exceptions.js'

const BASE = '/exceptions-ndr/exception-cases'
const linkCls = 'inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-line bg-white px-3.5 font-semibold hover:border-ink'
const stTone = (c) => (c.st === 'Closed' ? 'g' : c.st === 'Awaiting approval' ? 'y' : 'b')

function CaseList() {
  const { orders } = useNetwork()
  const navigate = useNavigate()
  excSync()
  const ids = new Set(orders.map((o) => o.id))
  const all = EXC.filter((c) => ids.has(c.o))
  const f = EX_UI.f
  const L = all.filter((c) => (f === 'All' ? true : f === 'Overdue' ? isOver(c) : c.type === f)).sort((a, b) => (a.st === 'Closed') - (b.st === 'Closed') || excDue(a) - excDue(b))
  const open = all.filter((c) => c.st !== 'Closed')

  return (
    <>
      <PageHead title={`${open.length} open exception cases`} sub="Every failed or disrupted delivery as a case: classification, evidence, customer response, resolution, responsibility, SLA, approvals and investigation." actions={<Link to="/exceptions-ndr/workflow-simulator" className={linkCls}>Workflow simulator</Link>} />
      <Kpis items={[
        { v: open.length, l: 'Open' },
        { v: all.filter(isOver).length, l: 'Overdue', tone: 'r' },
        { v: all.filter((c) => c.st === 'Awaiting approval').length, l: 'Awaiting approval' },
        { v: open.filter((c) => EXT[c.type].sev === 'Critical').length, l: 'Critical', tone: 'r' },
        { v: all.filter((c) => c.st === 'Closed').length, l: 'Closed' },
      ]} />
      <Segment value={f} onChange={(k) => { EX_UI.f = k; bump() }} items={[['All', 'All'], ['Overdue', 'Overdue'], ...Object.keys(EXT).map((k) => [k, k])]} />
      <Card title="Cases">
        {L.length ? (
          <Table cols={['Case', 'Shipment', 'Exception', 'Severity', 'Owner', 'Due', 'Status', '']}>
            {L.map((c) => {
              const o = fo(c.o)
              const od = isOver(c)
              return (
                <tr key={c.id} className={od ? '[&>td]:bg-[#fdeff0]' : ''}>
                  <Td className="font-mono">{c.id}</Td>
                  <Td>{o && <AwbLink o={o} />}<br /><small className="text-muted">{o?.ref}</small></Td>
                  <Td>{c.type}<br /><small className="font-mono text-muted">{EXT[c.type].code}</small></Td>
                  <Td><Badge tone={SEVH[EXT[c.type].sev]}>{EXT[c.type].sev}</Badge></Td>
                  <Td>{c.own || <span className="font-semibold text-[#b06000]">Unassigned</span>}</Td>
                  <Td className={`whitespace-nowrap ${od ? 'font-semibold text-accent' : ''}`}>{fT(excDue(c))}</Td>
                  <Td><Badge tone={stTone(c)}>{c.st}</Badge></Td>
                  <Td><Button small onClick={() => navigate(`${BASE}/${c.id}`)}>Open</Button></Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No cases</Empty>}
      </Card>
    </>
  )
}

const KVL = ({ rows }) => (
  <dl className="grid grid-cols-[150px_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 text-[14.5px]">
    {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="min-w-0">{v}</dd></div>)}
  </dl>
)
// Text field that saves on blur.
function BlurInput({ value, onSave, ...rest }) {
  const [v, setV] = useState(value ?? '')
  return <input className={inputCls} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== (value ?? '') && onSave(v)} {...rest} />
}

function CaseDetail({ readOnly }) {
  const { id } = useParams()
  const { user } = useAuth()
  const toast = useToast()
  excSync()
  const c = getCase(id)
  const o = c && fo(c.o)
  if (!c || !o) return <><PageHead title="Case not found" actions={<Link to={BASE} className={linkCls}>All cases</Link>} /><Empty>No case {id}</Empty></>
  const e = EXT[c.type]
  const by = user?.name ?? 'Unknown'
  const need = e.ap[c.res]
  const od = isOver(c)
  const left = (excDue(c) - Date.now()) / 36e5
  const sup = supervisors(o.stn)[0]?.n ?? 'Station supervisor'
  const owners = [...RIDERS[o.stn], sup, ...DESKS]
  const open = c.st !== 'Closed' && !readOnly
  const fld = (kind, k) => (v) => caseActions.field(c, kind, k, v, by)

  return (
    <>
      <PageHead title={c.id} sub={`${c.type} · ${o.awb} · ${o.cust}`} actions={<Link to={BASE} className={linkCls}>All cases</Link>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <StatusBadge st={o.st} /><Badge tone={SEVH[e.sev]}>{e.sev}</Badge><Badge tone={stTone(c)}>{c.st}</Badge>{od && <Badge tone="r">Overdue</Badge>}
      </div>
      <Grid>
        <Card title="Identification">
          <KVL rows={[['Case ID', <span key="c" className="font-mono">{c.id}</span>], ['Shipment ID', <AwbLink key="a" o={o} />], ['OMS reference', o.ref], ['Raised from', c.src ? `Hub discrepancy ${c.src}` : o.st === 'NDR' ? 'Rider NDR' : 'Operations']]} />
        </Card>
        <Card title="Classification">
          <KVL rows={[['Reason code', <span key="r"><span className="font-mono">{e.code}</span> · {o.ndr?.r ?? c.type}</span>], ['Severity', e.sev], ['Exception category', e.cat]]} />
          {c.note && <p className="mt-2 text-[14px]">{c.note}</p>}
        </Card>
        <Card title="Evidence">
          <KVL rows={[
            ['Photos', <span key="p">{c.ev.ph} attached {open && <Button small className="ml-2" onClick={() => caseActions.photo(c, by)}>Add photo</Button>}</span>],
            ['GPS', `${(h01(c.id + 'g') * 0.4).toFixed(2)} km from address · ${fT(c.t)}`],
            ['Scan records', <ul key="s" className="text-[13.5px]">{o.ev.slice(-3).map((x, i) => <li key={i}>{fT(x.t)} · {x.note}</li>)}</ul>],
            ['Required', e.ev.join(', ')],
          ]} />
          <label className="mt-3 flex flex-col gap-1 text-[13.5px] text-muted">Notes<BlurInput value={c.ev.notes} onSave={fld('note')} disabled={!open} /></label>
        </Card>
        <Card title="Customer response">
          {c.att.length ? (
            <Table cols={['Time', 'Channel', 'Outcome']}>{c.att.map((a, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(a[0])}</Td><Td>{a[1]}</Td><Td>{a[2]}</Td></tr>)}</Table>
          ) : <p className="text-muted">No contact attempts yet.</p>}
          {open && <div className="my-3 flex gap-2"><Button small onClick={() => toast(caseActions.call(c, 'Call (masked)', by))}>Call (masked)</Button><Button small onClick={() => toast(caseActions.call(c, 'WhatsApp', by))}>WhatsApp</Button></div>}
          <label className="mb-2 flex flex-col gap-1 text-[13.5px] text-muted">Customer response<BlurInput value={c.resp} onSave={fld('resp', 'resp')} placeholder="e.g. Deliver after 6 pm" disabled={!open} /></label>
          <label className="flex flex-col gap-1 text-[13.5px] text-muted">Revised instructions<BlurInput value={c.instr} onSave={fld('resp', 'instr')} placeholder="New slot, address or gate code" disabled={!open} /></label>
        </Card>
        <Card title="Resolution">
          {c.res ? <p className="text-[14.5px]"><b>{c.res}</b> · {fT(c.resT)}</p> : (
            <div className="flex flex-wrap gap-2">
              {e.res.map((k) => <Button key={k} small variant={e.ap[k] ? 'default' : 'primary'} disabled={!open} onClick={() => toast(caseActions.resolve(c, k, by))}>{e.ap[k] ? `${k} (needs ${e.ap[k].toLowerCase()} approval)` : k}</Button>)}
            </div>
          )}
        </Card>
        <Card title="Responsibility">
          <label className="mb-2 flex flex-col gap-1 text-[13.5px] text-muted">Assigned employee
            <select className={inputCls} value={c.own} disabled={!open} onChange={(ev) => fld('own')(ev.target.value)}>
              <option value="">Unassigned</option>{owners.map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
          <KVL rows={[['Department', e.dept], ['Escalation owner', e.sev === 'Critical' ? 'City operations manager' : `${sup} (station supervisor)`]]} />
        </Card>
        <Card title="SLA">
          <KVL rows={[['Case created', fT(c.t)], ['Resolution deadline', `${fT(excDue(c))} (${e.sla} h)`], ['Status', <span key="s" className={od ? 'font-semibold text-accent' : ''}>{c.st === 'Closed' ? (c.ct <= excDue(c) ? 'Met' : 'Missed') : od ? `Overdue by ${Math.round(-left)} h` : `${Math.round(left)} h left`}</span>]]} />
        </Card>
        <Card title="Approvals">
          {c.ap ? <p className="font-semibold text-ok">✓ {c.ap.k} approved by {c.ap.by} · {fT(c.ap.t)}</p>
            : need ? (
              <div>
                <p className="mb-2 text-[14.5px]">{c.res} needs <b>{need.toLowerCase()} approval</b></p>
                {open && canApprove(need, user?.role) && <div className="flex gap-2"><Button small variant="primary" onClick={() => { const r = caseActions.approve(c, user); toast(r.err || r.msg, !!r.err) }}>Approve</Button><Button small onClick={() => caseActions.reject(c, by)}>Reject</Button></div>}
              </div>
            ) : <p className="text-muted">No approval needed for this resolution.</p>}
        </Card>
        <Card title="Investigation">
          {e.inv ? (
            <div className="grid gap-2">
              <label className="flex flex-col gap-1 text-[13.5px] text-muted">Root cause<select className={inputCls} value={c.inv?.rc ?? ''} disabled={!open} onChange={(ev) => fld('inv', 'rc')(ev.target.value)}><option value="">Select</option>{ROOT.map((x) => <option key={x}>{x}</option>)}</select></label>
              <label className="flex flex-col gap-1 text-[13.5px] text-muted">Corrective action<BlurInput value={c.inv?.ca} onSave={fld('inv', 'ca')} disabled={!open} /></label>
              <label className="flex flex-col gap-1 text-[13.5px] text-muted">Accountability<select className={inputCls} value={c.inv?.acc ?? ''} disabled={!open} onChange={(ev) => fld('inv', 'acc')(ev.target.value)}><option value="">Select</option>{ACCT.map((x) => <option key={x}>{x}</option>)}</select></label>
            </div>
          ) : <p className="text-muted">Not required for this exception type.</p>}
        </Card>
      </Grid>
      <Card title="Audit history">
        <Table cols={['Time', 'Change, action or communication', 'By']}>
          {c.log.slice().reverse().map((l, i) => <tr key={i}><Td className="whitespace-nowrap">{fT(l[0])}</Td><Td>{l[1]}</Td><Td>{l[2]}</Td></tr>)}
        </Table>
      </Card>
      {open && <Button variant="primary" disabled={!canClose(c)} onClick={() => { caseActions.close(c, by); toast(`${c.id} closed`) }}>Close case</Button>}
    </>
  )
}

export default function ExceptionCases(props) {
  return (
    <Routes>
      <Route index element={<CaseList {...props} />} />
      <Route path=":id" element={<CaseDetail {...props} />} />
    </Routes>
  )
}
