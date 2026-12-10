// One place for recent shipment events and for decisions waiting on a person.
// Same items and decisions as the header inboxes (src/hooks/useApprovals.js).
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ST } from '@/data/network.js'
import { Badge, Button, Card, Empty, Field, Kpis, LinkBtn, Modal, PageHead, SevBadge, StatusBadge, Table, Td, inputCls, useToast } from '@/components/ui'
import { useShipmentDrawer } from '@/components/shipment/ShipmentDrawer.jsx'
import { useInbox } from '@/hooks/useApprovals.js'
import { fT } from '@/utils/format.js'
import { SEV_LABEL } from './hooks/useAlerts.js'

const FILTERS = [['', 'All'], ...['DEL', 'NDR', 'RTO', 'LH', 'INB'].map((k) => [k, ST[k][0]])]
const Sev = ({ sev }) =>
  sev ? (
    <span className="whitespace-nowrap">
      <SevBadge sev={sev} /> <small className="text-muted">{SEV_LABEL[sev]}</small>
    </span>
  ) : (
    <Badge>Info</Badge>
  )

export default function NotificationsApprovals({ readOnly }) {
  const openDrawer = useShipmentDrawer()
  const navigate = useNavigate()
  const toast = useToast()
  const [tab, setTab] = useState('notif')
  const [filter, setFilter] = useState('')
  const [dlg, setDlg] = useState(null) // { a, d }
  const [why, setWhy] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const { pending, decided, decide, events, unread, seen, markAllRead } = useInbox()

  const shown = events.filter((e) => !filter || e.s === filter).slice(0, 40)
  const open = (a) => (a.order ? openDrawer(a.order) : navigate(a.to))
  const tabCls = (on) => `-mb-[1.5px] shrink-0 border-b-[3px] px-3.5 py-2.5 font-semibold ${on ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink'}`
  const fails = events.filter((e) => ['NDR', 'RTO'].includes(e.s)).length

  const ask = (a, d) => {
    setWhy('')
    setErr('')
    setDlg({ a, d })
  }
  const submit = async () => {
    if (dlg.d === 'Rejected' && !why.trim()) return setErr('Give a reason for this decision')
    setBusy(true)
    const e = await decide(dlg.a, dlg.d, why.trim())
    setBusy(false)
    if (e) return setErr(e)
    toast(`${dlg.a.kind}: ${dlg.d === 'Approved' ? dlg.a.yes : dlg.a.no}`)
    setDlg(null)
  }

  return (
    <>
      <PageHead title="Notifications & approvals" sub="Shipment events from the last 48 hours, and every decision waiting on a person in this scope, with severity and owner." />
      <Kpis
        items={[
          { v: events.length, l: 'Events, last 48 h' },
          { v: unread, l: 'Unread', tone: unread ? 'k' : '' },
          { v: events.filter((e) => e.s === 'DEL').length, l: 'Deliveries' },
          { v: fails, l: 'Failures and returns', tone: fails ? 'r' : '' },
          { v: pending.length, l: 'Approvals waiting', tone: pending.length ? 'k' : '' },
          { v: decided.length, l: 'Decided' },
        ]}
      />
      <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b-[1.5px] border-line">
        <button role="tab" aria-selected={tab === 'notif'} className={tabCls(tab === 'notif')} onClick={() => setTab('notif')}>
          Notifications {unread > 0 && `(${unread} unread)`}
        </button>
        <button role="tab" aria-selected={tab === 'appr'} className={tabCls(tab === 'appr')} onClick={() => setTab('appr')}>
          Approvals {pending.length > 0 && `(${pending.length})`}
        </button>
      </div>

      {tab === 'notif' ? (
        <Card>
          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            {FILTERS.map(([k, l]) => (
              <Button key={k} small variant={filter === k ? 'primary' : 'default'} onClick={() => setFilter(k)}>
                {l}
              </Button>
            ))}
            <Button small className="ml-auto" disabled={!unread} onClick={markAllRead}>
              Mark all read
            </Button>
          </div>
          {shown.length ? (
            <Table cols={['Severity', 'Event', 'Shipment', 'What happened', 'Owner', 'When']}>
              {shown.map((e) => (
                <tr key={`${e.o.id}-${e.s}-${e.t}`} className={e.t > seen ? '[&>td]:bg-[#fffbe6]' : ''}>
                  <Td><Sev sev={e.sev} /></Td>
                  <Td><StatusBadge st={e.s} /></Td>
                  <Td><LinkBtn onClick={() => openDrawer(e.o.id)} className="font-mono">{e.o.awb || e.o.id}</LinkBtn></Td>
                  <Td>
                    {e.note}
                    <br />
                    <small className="text-muted">{e.loc}</small>
                  </Td>
                  <Td><small>{e.own}</small></Td>
                  <Td className="whitespace-nowrap">{fT(e.t)}</Td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>No {filter ? `"${ST[filter][0]}" ` : ''}events in the last 48 hours in this scope</Empty>
          )}
          {events.filter((e) => !filter || e.s === filter).length > 40 && <p className="mt-2 text-[13.5px] text-muted">Showing the latest 40.</p>}
        </Card>
      ) : (
        <>
          <Card title="Waiting for a decision">
            {pending.length ? (
              <Table cols={['Severity', 'Type', 'Details', 'Owner', 'Raised', '']}>
                {pending.map((a) => (
                  <tr key={a.id}>
                    <Td><Sev sev={a.sev} /></Td>
                    <Td><b>{a.kind}</b></Td>
                    <Td>
                      {a.text} <LinkBtn onClick={() => open(a)}>Open</LinkBtn>
                    </Td>
                    <Td><small>{a.own}</small></Td>
                    <Td className="whitespace-nowrap">{a.t ? fT(a.t) : '—'}</Td>
                    <Td>
                      {readOnly ? (
                        <small className="text-muted">View only</small>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          <Button small variant="primary" onClick={() => ask(a, 'Approved')}>{a.yes}</Button>
                          <Button small onClick={() => ask(a, 'Rejected')}>{a.no}</Button>
                        </div>
                      )}
                    </Td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>Nothing waiting for approval in this scope</Empty>
            )}
          </Card>
          {decided.length > 0 && (
            <Card title="Decided">
              <Table cols={['Severity', 'Type', 'Details', 'Decision', 'By', 'When']}>
                {decided.map((a) => (
                  <tr key={a.id}>
                    <Td><Sev sev={a.sev} /></Td>
                    <Td><b>{a.kind}</b></Td>
                    <Td>
                      {a.text}
                      {a.why && <small className="block text-muted">Reason: {a.why}</small>}
                    </Td>
                    <Td><Badge tone={a.d === 'Approved' ? 'g' : 'r'}>{a.d}</Badge></Td>
                    <Td><small>{a.by}</small></Td>
                    <Td className="whitespace-nowrap">{fT(a.t)}</Td>
                  </tr>
                ))}
              </Table>
            </Card>
          )}
        </>
      )}

      {dlg && (
        <Modal
          title={`${dlg.a.kind} · ${dlg.d === 'Approved' ? dlg.a.yes : dlg.a.no}`}
          onClose={() => setDlg(null)}
          footer={
            <>
              <Button onClick={() => setDlg(null)}>Cancel</Button>
              <Button variant="primary" disabled={busy} onClick={submit}>
                {dlg.d === 'Approved' ? dlg.a.yes : dlg.a.no}
              </Button>
            </>
          }
        >
          <p className="mb-3 text-[14.5px]">{dlg.a.text}</p>
          <Field label={dlg.d === 'Rejected' ? 'Reason (required)' : 'Note (optional)'}>
            <input className={inputCls} value={why} onChange={(e) => (setErr(''), setWhy(e.target.value))} autoFocus />
          </Field>
          {err && <p className="text-sm font-semibold text-accent" role="alert">{err}</p>}
        </Modal>
      )}
    </>
  )
}
