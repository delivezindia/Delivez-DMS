import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { useScope } from '@/context/ScopeContext.jsx'
import { Badge, Button, Card, Empty, Field, Kpis, LinkBtn, Modal, Note, PageHead, SevBadge, Table, Td, inputCls } from '@/components/ui'
import { useShipmentDrawer } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT, plural } from '@/utils/format.js'
import { ACK_MIN, ESCALATION, SEVS, SEV_LABEL, SEV_MIN, TEAMS, useAlerts } from './hooks/useAlerts.js'

const STATUS_OPTS = [['open', 'Open (not resolved)'], ['New', 'New (not acknowledged)'], ['Acknowledged', 'Acknowledged'], ['Resolved', 'Resolved'], ['all', 'All']]
const selCls = 'min-h-[42px] flex-[1_1_150px] rounded-lg border-[1.5px] border-line bg-white px-2.5'
const mins = (x) => (x >= 2880 ? `${Math.round(x / 1440)} d` : x >= 120 ? `${Math.round(x / 60)} h` : `${x} min`)

function Due({ a, now }) {
  if (a.st === 'Resolved') return <span className="text-ok">Resolved {a.rt ? fT(a.rt) : ''}</span>
  const m = Math.round((a.due - now) / 60e3)
  if (a.overdue)
    return (
      <>
        <b className="text-accent">{a.st === 'New' ? 'Not acknowledged' : `Overdue ${mins(Math.max(0, -m))}`}</b>
        <br />
        <small className="text-muted">{a.st === 'New' ? (a.lvl >= 2 ? 'At national level · acknowledge now' : `Escalates again in ${mins(Math.max(0, m))}`) : `was due ${fT(a.due)}`}</small>
      </>
    )
  return (
    <>
      <span className={m < 30 ? 'text-accent' : ''}>
        {a.st === 'New' ? 'Acknowledge' : 'Resolve'} in {mins(Math.max(0, m))}
      </span>
      <br />
      <small className="text-muted">{fT(a.due)}</small>
    </>
  )
}

export default function AlertCentre({ readOnly }) {
  const { alerts, update, ack, escalate, raise, now } = useAlerts()
  const { user } = useAuth()
  const { scope } = useScope()
  const navigate = useNavigate()
  const openDrawer = useShipmentDrawer()
  const [f, setF] = useState({ sev: '', st: 'open', own: '' })
  const [dlg, setDlg] = useState(null) // { kind: 'assign' | 'resolve' | 'raise', a? }
  const [form, setForm] = useState({})
  const [err, setErr] = useState('')
  const me = user?.name || 'Unknown user'

  const open = alerts.filter((a) => a.st !== 'Resolved')
  const overdue = open.filter((a) => a.overdue)
  const owners = [...new Set(alerts.map((a) => a.own))].sort()
  const own = owners.includes(f.own) ? f.own : '' // an owner that no longer has alerts drops out of the filter
  const L = alerts.filter(
    (a) => (!f.sev || a.sev === f.sev) && (f.st === 'all' || (f.st === 'open' ? a.st !== 'Resolved' : a.st === f.st)) && (!own || a.own === own),
  )
  const close = () => setDlg(null)
  const goTo = (a) => (a.go?.order ? openDrawer(a.go.order) : a.go?.to && navigate(a.go.to))

  const submit = () => {
    if (dlg.kind === 'assign') {
      if (!form.own) return setErr('Choose an owner')
      update(dlg.a.id, dlg.a.st === 'New' ? { own: form.own, st: 'Acknowledged', at: Date.now(), by: me, lvl: dlg.a.lvl } : { own: form.own })
    }
    if (dlg.kind === 'resolve') {
      if (!form.note?.trim()) return setErr('Write what was done before resolving')
      update(dlg.a.id, { st: 'Resolved', note: form.note.trim(), rt: Date.now(), by: dlg.a.by || me })
    }
    if (dlg.kind === 'raise') {
      if (!form.title?.trim()) return setErr('Give the alert a title')
      raise({ sev: form.sev || 'P3', title: form.title.trim(), ent: form.ent?.trim() || '—', own: form.own || TEAMS[0], city: scope.city || null })
    }
    close()
  }
  const openDlg = (kind, a) => {
    setErr('')
    setForm(kind === 'assign' ? { own: a.own } : kind === 'raise' ? { sev: 'P3', own: TEAMS[0] } : {})
    setDlg({ kind, a })
  }
  const set = (k) => (e) => {
    setErr('')
    setForm({ ...form, [k]: e.target.value })
  }

  return (
    <>
      <PageHead
        title={`${plural(open.length, 'open alert')}, ${overdue.length} past deadline`}
        sub="Every alert with severity, owner, acknowledgement and resolution. Unacknowledged alerts escalate on their own: Owner → Regional ops head → National control tower."
        actions={!readOnly && <Button onClick={() => openDlg('raise')}>Raise alert</Button>}
      />
      <Kpis
        items={[
          ...SEVS.map((s) => {
            const n = open.filter((a) => a.sev === s).length
            return { v: n, l: `${s} ${SEV_LABEL[s].toLowerCase()} open`, tone: n && (s === 'P1' || s === 'P2') ? 'r' : '' }
          }),
          { v: open.filter((a) => a.st === 'New').length, l: 'Not acknowledged', tone: open.some((a) => a.st === 'New' && a.overdue) ? 'r' : '' },
          { v: overdue.length, l: 'Past deadline', tone: overdue.length ? 'r' : '' },
          { v: alerts.filter((a) => a.st === 'Resolved').length, l: 'Resolved' },
        ]}
      />
      <Card>
        <div className="mb-3 flex flex-wrap gap-2">
          <select aria-label="Severity" value={f.sev} onChange={(e) => setF({ ...f, sev: e.target.value })} className={selCls}>
            <option value="">All severities</option>
            {SEVS.map((s) => (
              <option key={s} value={s}>
                {s} · {SEV_LABEL[s]}
              </option>
            ))}
          </select>
          <select aria-label="Status" value={f.st} onChange={(e) => setF({ ...f, st: e.target.value })} className={selCls}>
            {STATUS_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select aria-label="Owner" value={own} onChange={(e) => setF({ ...f, own: e.target.value })} className={selCls}>
            <option value="">All owners</option>
            {owners.map((o) => <option key={o}>{o}</option>)}
          </select>
        </div>
        {L.length ? (
          <Table cols={['Severity', 'Alert', 'Owner', 'Deadline', 'Status', 'Resolution', '']}>
            {L.slice(0, 80).map((a) => (
              <tr key={a.id} className={a.overdue ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td className="whitespace-nowrap">
                  <SevBadge sev={a.sev} />
                  <br />
                  <small className="text-muted">{SEV_LABEL[a.sev]}</small>
                </Td>
                <Td>
                  <b>{a.title}</b>
                  <br />
                  <small className="break-words text-muted">{a.ent}</small> {a.go && <LinkBtn onClick={() => goTo(a)}>Open</LinkBtn>}
                </Td>
                <Td>
                  {a.own}
                  {a.lvl > 0 && (
                    <>
                      <br />
                      <Badge tone="r">
                        Escalated L{a.lvl + 1} · {ESCALATION[a.lvl]}
                        {a.auto ? ' (auto)' : ''}
                      </Badge>
                    </>
                  )}
                </Td>
                <Td className="whitespace-nowrap"><Due a={a} now={now} /></Td>
                <Td>
                  <Badge tone={a.st === 'Resolved' ? 'g' : a.st === 'New' ? 'r' : 'y'}>{a.st}</Badge>
                  {a.at && (
                    <small className="mt-0.5 block text-muted">
                      by {a.by} · {fT(a.at)}
                    </small>
                  )}
                </Td>
                <Td><small>{a.note || '—'}</small></Td>
                <Td>
                  {!readOnly && a.st !== 'Resolved' && (
                    <div className="flex flex-wrap gap-1.5">
                      {a.st === 'New' && <Button small variant="primary" onClick={() => ack(a, me)}>Acknowledge</Button>}
                      <Button small onClick={() => openDlg('assign', a)}>Assign</Button>
                      {a.lvl < 2 && <Button small onClick={() => escalate(a)}>Escalate</Button>}
                      <Button small variant="yellow" onClick={() => openDlg('resolve', a)}>Resolve</Button>
                    </div>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No alerts match</Empty>
        )}
        {L.length > 80 && <p className="mt-2 text-[13.5px] text-muted">Showing 80 of {L.length}. Narrow with the filters.</p>}
      </Card>
      <Note>
        Acknowledge within {SEVS.map((s) => `${s} ${ACK_MIN[s]} min`).join(', ')}, or the alert escalates one level each time the window passes. Once acknowledged, resolve within{' '}
        {SEVS.map((s) => `${s} ${mins(SEV_MIN[s])}`).join(', ')}. A manual escalation restarts the acknowledgement clock for the next level.
      </Note>

      {dlg && (
        <Modal
          title={dlg.kind === 'assign' ? `Assign · ${dlg.a.title}` : dlg.kind === 'resolve' ? `Resolve · ${dlg.a.title}` : 'Raise alert'}
          onClose={close}
          footer={
            <>
              <Button onClick={close}>Cancel</Button>
              <Button variant="primary" onClick={submit}>
                {dlg.kind === 'assign' ? 'Assign' : dlg.kind === 'resolve' ? 'Resolve' : 'Raise alert'}
              </Button>
            </>
          }
        >
          {dlg.kind !== 'resolve' && (
            <Field label="Owner">
              <select className={inputCls} value={form.own} onChange={set('own')}>
                {TEAMS.map((t) => <option key={t}>{t}</option>)}
              </select>
            </Field>
          )}
          {dlg.kind === 'resolve' && (
            <Field label="Resolution note (required)">
              <input className={inputCls} value={form.note ?? ''} onChange={set('note')} placeholder="What was done" autoFocus />
            </Field>
          )}
          {dlg.kind === 'raise' && (
            <>
              <Field label="Title (required)">
                <input className={inputCls} value={form.title ?? ''} onChange={set('title')} autoFocus />
              </Field>
              <Field label="Severity">
                <select className={inputCls} value={form.sev} onChange={set('sev')}>
                  {SEVS.map((s) => (
                    <option key={s} value={s}>
                      {s} · {SEV_LABEL[s]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Affected shipment, trip or hub">
                <input className={inputCls} value={form.ent ?? ''} onChange={set('ent')} />
              </Field>
            </>
          )}
          {err && <p className="text-sm font-semibold text-accent" role="alert">{err}</p>}
        </Modal>
      )}
    </>
  )
}
