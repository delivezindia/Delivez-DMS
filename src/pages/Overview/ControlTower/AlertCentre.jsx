import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { NOW } from '@/data/network.js'
import { Badge, Button, Card, Empty, Field, Kpis, LinkBtn, Modal, Note, PageHead, SevBadge, Table, Td, inputCls } from '@/components/ui'
import { useShipmentDrawer } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT } from '@/utils/format.js'
import { ESCALATION, TEAMS, useAlerts } from './hooks/useAlerts.js'

const SEVS = ['P1', 'P2', 'P3', 'P4']
const STATUS_OPTS = [['open', 'Open (not resolved)'], ['Open', 'New'], ['Acknowledged', 'Acknowledged'], ['In progress', 'In progress'], ['Resolved', 'Resolved'], ['all', 'All']]
const selCls = 'min-h-[42px] flex-[1_1_150px] rounded-lg border-[1.5px] border-line bg-white px-2.5'

function Due({ a }) {
  if (a.st === 'Resolved') return <span className="text-ok">Resolved {fT(a.rt)}</span>
  const m = Math.round((a.due - Date.now()) / 60e3)
  const fmt = (x) => (x >= 120 ? `${Math.round(x / 60)} h` : `${x} min`)
  return m < 0 ? (
    <b className="text-accent">Overdue {fmt(-m)}</b>
  ) : (
    <>
      <span className={m < 30 ? 'text-accent' : ''}>in {fmt(m)}</span>
      <br />
      <small className="text-muted">{fT(a.due)}</small>
    </>
  )
}

export default function AlertCentre({ readOnly }) {
  const { alerts, update, raise } = useAlerts()
  const navigate = useNavigate()
  const openDrawer = useShipmentDrawer()
  const [f, setF] = useState({ sev: '', st: 'open', own: '' })
  const [dlg, setDlg] = useState(null) // { kind: 'assign' | 'resolve' | 'raise', a? }
  const [form, setForm] = useState({})

  const open = alerts.filter((a) => a.st !== 'Resolved')
  const overdue = open.filter((a) => a.due < NOW)
  const L = alerts.filter(
    (a) => (!f.sev || a.sev === f.sev) && (f.st === 'all' || (f.st === 'open' ? a.st !== 'Resolved' : a.st === f.st)) && (!f.own || a.own === f.own),
  )
  const owners = [...new Set(alerts.map((a) => a.own))]
  const close = () => setDlg(null)
  const goTo = (a) => (a.go?.order ? openDrawer(a.go.order) : a.go?.to && navigate(a.go.to))

  const submit = () => {
    if (dlg.kind === 'assign') update(dlg.a.id, { own: form.own, st: dlg.a.st === 'Open' ? 'Acknowledged' : dlg.a.st })
    if (dlg.kind === 'resolve') {
      if (!form.note?.trim()) return
      update(dlg.a.id, { st: 'Resolved', note: form.note.trim(), rt: Date.now() })
    }
    if (dlg.kind === 'raise') {
      if (!form.title?.trim()) return
      raise({ sev: form.sev || 'P3', title: form.title.trim(), ent: form.ent?.trim() || '—', own: form.own || TEAMS[0] })
    }
    close()
  }
  const openDlg = (kind, a) => {
    setForm(kind === 'assign' ? { own: a.own } : kind === 'raise' ? { sev: 'P3', own: TEAMS[0] } : {})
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
          <select aria-label="Owner" value={f.own} onChange={(e) => setF({ ...f, own: e.target.value })} className={selCls}>
            <option value="">All owners</option>
            {owners.map((o) => <option key={o}>{o}</option>)}
          </select>
        </div>
        {L.length ? (
          <Table cols={['Severity', 'Alert', 'Owner', 'Escalation deadline', 'Status', 'Resolution', '']}>
            {L.slice(0, 80).map((a) => (
              <tr key={a.id} className={a.st !== 'Resolved' && a.due < NOW ? '[&>td]:bg-[#fde8ea]' : ''}>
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
                <Td><Due a={a} /></Td>
                <Td><Badge tone={a.st === 'Resolved' ? 'g' : a.st === 'Open' ? 'r' : 'y'}>{a.st}</Badge></Td>
                <Td><small>{a.note || '—'}</small></Td>
                <Td>
                  {!readOnly && a.st !== 'Resolved' && (
                    <div className="flex flex-wrap gap-1.5">
                      {a.st === 'Open' && <Button small variant="primary" onClick={() => update(a.id, { st: 'Acknowledged' })}>Acknowledge</Button>}
                      <Button small onClick={() => openDlg('assign', a)}>Assign</Button>
                      {a.lvl < 2 && <Button small onClick={() => update(a.id, { lvl: a.lvl + 1, et: Date.now(), st: 'In progress' })}>Escalate</Button>}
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
      <Note>Escalation deadlines: P1 30 min, P2 2 h, P3 6 h, P4 24 h from when the alert started; escalating resets the clock for the next level.</Note>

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
              <select className={inputCls} value={form.own} onChange={(e) => setForm({ ...form, own: e.target.value })}>
                {TEAMS.map((t) => <option key={t}>{t}</option>)}
              </select>
            </Field>
          )}
          {dlg.kind === 'resolve' && (
            <Field label="Resolution note (required)">
              <input className={inputCls} value={form.note ?? ''} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="What was done" autoFocus />
            </Field>
          )}
          {dlg.kind === 'raise' && (
            <>
              <Field label="Title (required)">
                <input className={inputCls} value={form.title ?? ''} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus />
              </Field>
              <Field label="Severity">
                <select className={inputCls} value={form.sev} onChange={(e) => setForm({ ...form, sev: e.target.value })}>
                  {SEVS.map((s) => <option key={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="Affected shipment, trip or hub">
                <input className={inputCls} value={form.ent ?? ''} onChange={(e) => setForm({ ...form, ent: e.target.value })} />
              </Field>
            </>
          )}
        </Modal>
      )}
    </>
  )
}
