import { USE_API } from '@/config/env.js'
import { LiveAlertCentre } from './components/LiveAlerts.jsx'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, Card, Empty, Field, Kpis, LinkBtn, Modal, Note, PageHead, SevBadge, Table, Td, inputCls, useToast } from '@/components/ui'
import { useShipmentDrawer } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT } from '@/utils/format.js'
import { ESCALATION, SEVS, TEAMS, useAlerts } from './hooks/useAlerts.js'

const STATUS_OPTS = [['open', 'Open (not resolved)'], ['Open', 'New'], ['Acknowledged', 'Acknowledged'], ['In progress', 'In progress'], ['Resolved', 'Resolved'], ['all', 'All']]
const selCls = 'min-h-[42px] flex-[1_1_150px] rounded-lg border-[1.5px] border-line bg-white px-2.5'

function Due({ a, now }) {
  if (a.st === 'Resolved') return <span className="text-ok">Resolved {fT(a.rt)}</span>
  const m = Math.round((a.due - now) / 60e3)
  return m < 0 ? (
    <b className="text-accent">Overdue {Math.abs(m) >= 120 ? `${Math.round(-m / 60)} h` : `${-m} min`}</b>
  ) : (
    <>
      <span className={m < 30 ? 'text-accent' : ''}>in {m >= 120 ? `${Math.round(m / 60)} h` : `${m} min`}</span>
      <br />
      <small className="text-muted">{fT(a.due)}</small>
    </>
  )
}

function SampleAlertCentre({ readOnly }) {
  const { alerts, update, raise, now } = useAlerts()
  const navigate = useNavigate()
  const openDrawer = useShipmentDrawer()
  const toast = useToast()
  const [f, setF] = useState({ sev: '', st: 'open', own: '' })
  const [dlg, setDlg] = useState(null) // { kind: 'assign' | 'resolve' | 'raise', a? }
  const [form, setForm] = useState({})
  const [err, setErr] = useState('')

  const open = alerts.filter((a) => a.st !== 'Resolved')
  const overdue = open.filter((a) => a.due < now)
  const owners = [...new Set(alerts.map((a) => a.own))]
  const own = owners.includes(f.own) ? f.own : ''
  const L = alerts.filter(
    (a) => (!f.sev || a.sev === f.sev) && (f.st === 'all' || (f.st === 'open' ? a.st !== 'Resolved' : a.st === f.st)) && (!own || a.own === own),
  )
  const close = () => {
    setDlg(null)
    setErr('')
  }
  const goTo = (a) => (a.go?.order ? openDrawer(a.go.order) : a.go?.to && navigate(a.go.to))

  const ack = (a) => {
    update(a.id, { st: 'Acknowledged', at: Date.now() })
    toast('Acknowledged')
  }
  const escalate = (a) => {
    const lvl = Math.min(2, a.lvl + 1)
    update(a.id, { lvl, et: Date.now(), own: ESCALATION[lvl], st: 'In progress' })
    toast(`Escalated to ${ESCALATION[lvl]}`, true)
  }
  const submit = () => {
    if (dlg.kind === 'assign') {
      update(dlg.a.id, { own: form.own, st: dlg.a.st === 'Open' ? 'In progress' : dlg.a.st })
      toast(`Assigned to ${form.own}`)
    }
    if (dlg.kind === 'resolve') {
      if (!form.note?.trim()) return setErr('Describe the resolution')
      update(dlg.a.id, { st: 'Resolved', note: form.note.trim(), rt: Date.now() })
      toast('Alert resolved')
    }
    if (dlg.kind === 'raise') {
      if (!form.title?.trim()) return setErr('Enter a title')
      raise({ sev: form.sev, title: form.title.trim(), ent: form.ent?.trim() || '—', own: form.own })
      toast('Alert raised', true)
    }
    close()
  }
  const openDlg = (kind, a) => {
    setErr('')
    setForm(kind === 'assign' ? { own: a.own } : kind === 'raise' ? { sev: 'P2', own: TEAMS[0] } : {})
    setDlg({ kind, a })
  }

  return (
    <>
      <PageHead
        title={`${open.length} open alerts, ${overdue.length} past escalation deadline`}
        sub="Every alert with severity, owner, escalation deadline and resolution. Unacknowledged alerts escalate Owner → Regional ops head → National control tower."
        actions={!readOnly && <Button onClick={() => openDlg('raise')}>Raise alert</Button>}
      />
      <Kpis
        items={[
          ...SEVS.map((s) => ({ v: open.filter((a) => a.sev === s).length, l: `${s} open`, tone: s === 'P1' && open.some((a) => a.sev === 'P1') ? 'r' : '' })),
          { v: overdue.length, l: 'Overdue', tone: overdue.length ? 'r' : '' },
          { v: alerts.filter((a) => a.st === 'Resolved').length, l: 'Resolved' },
        ]}
      />
      <Card>
        <div className="mb-3 flex flex-wrap gap-2">
          <select aria-label="Severity" value={f.sev} onChange={(e) => setF({ ...f, sev: e.target.value })} className={selCls}>
            <option value="">All severities</option>
            {SEVS.map((s) => <option key={s}>{s}</option>)}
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
          <Table cols={['Severity', 'Alert', 'Owner', 'Escalation deadline', 'Status', 'Resolution', '']}>
            {L.slice(0, 80).map((a) => (
              <tr key={a.id} className={a.st !== 'Resolved' && a.due < now ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td><SevBadge sev={a.sev} /></Td>
                <Td>
                  <b>{a.title}</b>
                  <br />
                  <small className="text-muted">{a.ent}</small> {a.go && <LinkBtn onClick={() => goTo(a)}>Open</LinkBtn>}
                </Td>
                <Td>
                  {a.own}
                  {a.lvl > 0 && (
                    <>
                      <br />
                      <Badge tone="r">Escalated L{a.lvl + 1} · {ESCALATION[a.lvl]}</Badge>
                    </>
                  )}
                </Td>
                <Td><Due a={a} now={now} /></Td>
                <Td><Badge tone={a.st === 'Resolved' ? 'g' : a.st === 'Open' ? 'r' : 'y'}>{a.st}</Badge></Td>
                <Td><small>{a.note || '—'}</small></Td>
                <Td>
                  {!readOnly && (
                    <div className="flex flex-wrap gap-1.5">
                      {a.st === 'Open' && <Button small variant="primary" onClick={() => ack(a)}>Acknowledge</Button>}
                      {a.st !== 'Resolved' && (
                        <>
                          <Button small onClick={() => openDlg('assign', a)}>Assign</Button>
                          {a.lvl < 2 && <Button small onClick={() => escalate(a)}>Escalate</Button>}
                          <Button small variant="yellow" onClick={() => openDlg('resolve', a)}>Resolve</Button>
                        </>
                      )}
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
      <Note>Escalation deadlines: P1 30 min, P2 2 h, P3 6 h, P4 24 h from when the alert started; escalating resets the clock for the next level.</Note>

      {dlg && (
        <Modal
          title={dlg.kind === 'assign' ? 'Assign alert' : dlg.kind === 'resolve' ? 'Resolve alert' : 'Raise alert'}
          onClose={close}
          footer={
            dlg.kind === 'assign' ? (
              <Button variant="primary" onClick={submit}>Assign</Button>
            ) : (
              <>
                <Button onClick={close}>Cancel</Button>
                <Button variant={dlg.kind === 'raise' ? 'red' : 'primary'} onClick={submit}>
                  {dlg.kind === 'resolve' ? 'Resolve' : 'Raise'}
                </Button>
              </>
            )
          }
        >
          {dlg.a && (
            <p className="mb-3">
              <b>{dlg.a.title}</b> · {dlg.a.ent}
            </p>
          )}
          {dlg.kind === 'assign' && (
            <Field label="Owner">
              <select className={inputCls} value={form.own} onChange={(e) => setForm({ ...form, own: e.target.value })}>
                {TEAMS.map((t) => <option key={t}>{t}</option>)}
              </select>
            </Field>
          )}
          {dlg.kind === 'resolve' && (
            <Field label="Resolution *">
              <input className={inputCls} value={form.note ?? ''} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="What was done" autoFocus />
            </Field>
          )}
          {dlg.kind === 'raise' && (
            <>
              <div className="grid gap-x-3 sm:grid-cols-2">
                <Field label="Severity">
                  <select className={inputCls} value={form.sev} onChange={(e) => setForm({ ...form, sev: e.target.value })}>
                    {SEVS.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </Field>
                <Field label="Owner">
                  <select className={inputCls} value={form.own} onChange={(e) => setForm({ ...form, own: e.target.value })}>
                    {TEAMS.map((t) => <option key={t}>{t}</option>)}
                  </select>
                </Field>
              </div>
              <Field label="Title *">
                <input className={inputCls} value={form.title ?? ''} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Waterlogging at Andheri DS" autoFocus />
              </Field>
              <Field label="Affected entity">
                <input className={inputCls} value={form.ent ?? ''} onChange={(e) => setForm({ ...form, ent: e.target.value })} placeholder="Hub, trip, AWB…" />
              </Field>
            </>
          )}
          {err && <p role="alert" className="mt-1 font-semibold text-accent">{err}</p>}
        </Modal>
      )}
    </>
  )
}

// api mode: alerts from the live network, kept on the server (components/LiveAlerts.jsx)
export default function AlertCentre(props) {
  return USE_API ? <LiveAlertCentre {...props} /> : <SampleAlertCentre {...props} />
}
