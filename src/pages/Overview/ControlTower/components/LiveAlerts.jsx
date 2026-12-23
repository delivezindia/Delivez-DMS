// Alert centre and war room on live data (api mode). Same screens and wording as the reference; the alerts are raised
// by the server from the live network in the user's scope, and acknowledge / assign / escalate / resolve / raise are
// saved there for everyone (Backend src/dms/services/alerts.js).
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CITIES } from '@/config/scope.js'
import { HUBS, LANES } from '@/data/network.js'
import { alertsApi, towerApi } from '@/services/dmsApi.js'
import { useScope } from '@/context/ScopeContext.jsx'
import { Badge, Button, Card, Empty, Field, Kpis, LinkBtn, Modal, Note, PageHead, SevBadge, Table, Td, inputCls, useToast } from '@/components/ui'
import { clock, fT, pct } from '@/utils/format.js'
import { projector } from './NetworkMap.jsx'
import { useScopeLabel } from './shared.jsx'
import { DAYS, useLive } from './LiveTower.jsx'
import { ESCALATION, SEVS } from '../hooks/useAlerts.js'

const STATUS_OPTS = [['open', 'Open (not resolved)'], ['Open', 'New'], ['Acknowledged', 'Acknowledged'], ['In progress', 'In progress'], ['Resolved', 'Resolved'], ['all', 'All']]
const selCls = 'min-h-[42px] flex-[1_1_150px] rounded-lg border-[1.5px] border-line bg-white px-2.5'
const TRACK_KEY = 'dms_track_q' // the live tracking screen opens the shipment kept here

/* alerts in scope, with times as numbers; refreshed every minute and after every action */
function useLiveAlerts() {
  const days = DAYS[useScope().scope.rng] || 7
  const live = useLive(() => alertsApi.list({ days }), [days])
  const alerts = (live.d?.alerts || []).map((a) => ({ ...a, id: a.key, due: Date.parse(a.due), rt: a.resolvedAt && Date.parse(a.resolvedAt) }))
  return { ...live, alerts, teams: live.d?.teams || [], days, now: Date.now() }
}

function useGoTo() {
  const navigate = useNavigate()
  return (a) => {
    if (a.go?.order) {
      sessionStorage.setItem(TRACK_KEY, a.go.order)
      return navigate('/live-tracking/shipment-tracking')
    }
    if (a.go?.to) navigate(a.go.to)
  }
}

/* "once": one action at a time (double clicks) */
const useOnce = () => {
  const busy = useRef(false)
  return async (fn) => {
    if (busy.current) return
    busy.current = true
    try { await fn() } finally { busy.current = false }
  }
}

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

export function LiveAlertCentre({ readOnly }) {
  const { alerts, teams, d, err, load, days, now } = useLiveAlerts()
  const goTo = useGoTo()
  const toast = useToast()
  const once = useOnce()
  const [f, setF] = useState({ sev: '', st: 'open', own: '' })
  const [dlg, setDlg] = useState(null) // { kind: 'assign' | 'resolve' | 'raise', a? }
  const [form, setForm] = useState({})
  const [derr, setDerr] = useState('')

  const open = alerts.filter((a) => a.st !== 'Resolved')
  const overdue = open.filter((a) => a.due < now)
  const owners = [...new Set(alerts.map((a) => a.own))]
  const own = owners.includes(f.own) ? f.own : ''
  const L = alerts.filter((a) => (!f.sev || a.sev === f.sev) && (f.st === 'all' || (f.st === 'open' ? a.st !== 'Resolved' : a.st === f.st)) && (!own || a.own === own))
  const close = () => {
    setDlg(null)
    setDerr('')
  }
  // every action goes to the server; its answer (or refusal) is what the screen shows
  // after raising or escalating, the list shows that owner's alerts so the one just changed is in view
  const doIt = (fn, msg, red = false, show = false) => once(async () => {
    try {
      const r = await fn()
      toast(msg(r), red)
      if (show && r?.own) setF({ sev: '', st: 'open', own: r.own })
      close()
      await load()
    } catch (e) {
      if (dlg) setDerr(e.message)
      else toast(e.message, true)
      if (e.status === 404 || e.status === 409) load()
    }
  })
  const q = { days }
  const ack = (a) => doIt(() => alertsApi.acknowledge(a.key, q), () => 'Acknowledged')
  const escalate = (a) => doIt(() => alertsApi.escalate(a.key, q), (r) => `Escalated to ${r.own}`, true, true)
  const submit = () => {
    if (dlg.kind === 'assign') return doIt(() => alertsApi.assign(dlg.a.key, { owner: form.own }, q), (r) => `Assigned to ${r.own}`)
    if (dlg.kind === 'resolve') {
      if (!form.note?.trim()) return setDerr('Describe the resolution')
      return doIt(() => alertsApi.resolve(dlg.a.key, { note: form.note.trim() }, q), () => 'Alert resolved')
    }
    if (!form.title?.trim()) return setDerr('Enter a title')
    return doIt(() => alertsApi.raise({ sev: form.sev, title: form.title.trim(), entity: form.ent?.trim() || '', owner: form.own }), () => 'Alert raised', true, true)
  }
  const openDlg = (kind, a) => {
    setDerr('')
    setForm(kind === 'assign' ? { own: teams.includes(a.own) ? a.own : teams[0] } : kind === 'raise' ? { sev: 'P2', own: teams[0] } : {})
    setDlg({ kind, a })
  }

  if (err && !d) return <><PageHead title="Alert centre" /><Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card></>
  if (!d) return <><PageHead title="Alert centre" /><Card><p className="text-[14.5px] text-muted">Loading…</p></Card></>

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
                  {!readOnly && a.canAct !== false && (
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
                {teams.map((t) => <option key={t}>{t}</option>)}
              </select>
            </Field>
          )}
          {dlg.kind === 'resolve' && (
            <Field label="Resolution *">
              <input className={inputCls} maxLength={400} value={form.note ?? ''} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="What was done" autoFocus />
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
                    {teams.map((t) => <option key={t}>{t}</option>)}
                  </select>
                </Field>
              </div>
              <Field label="Title *">
                <input className={inputCls} maxLength={160} value={form.title ?? ''} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Waterlogging at Andheri DS" autoFocus />
              </Field>
              <Field label="Affected entity">
                <input className={inputCls} maxLength={120} value={form.ent ?? ''} onChange={(e) => setForm({ ...form, ent: e.target.value })} placeholder="Hub, trip, AWB…" />
              </Field>
            </>
          )}
          {derr && <p role="alert" className="mt-1 font-semibold text-accent">{derr}</p>}
        </Modal>
      )}
    </>
  )
}

/* the reference's national map: the seven gateway cities with live load and critical alerts; other cities in a line below */
function WarMap({ cities, alerts }) {
  const W = 760
  const H = 560
  const { sx, sy } = projector(W, H, 60, 50, 70)
  const byName = new Map(cities.map((c) => [String(c.city || '').trim().toLowerCase(), c]))
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="National operations map">
      {LANES.map(([a, b]) => (
        <line key={a + b} x1={sx(HUBS[a].x)} y1={sy(HUBS[a].y)} x2={sx(HUBS[b].x)} y2={sy(HUBS[b].y)} stroke="#2e3036" strokeWidth="3" />
      ))}
      {Object.entries(HUBS).map(([k, h]) => {
        const x = sx(h.x)
        const y = sy(h.y)
        const c = byName.get(CITIES[k].toLowerCase()) || (k === 'DEL' ? byName.get('delhi') || byName.get('new delhi') : null) || (k === 'BLR' ? byName.get('bangalore') : null) || (k === 'BOM' ? byName.get('bombay') : null)
        const n = c ? c.backlog + c.ofd + c.ndr : 0
        const crit = alerts.filter((a) => c && (a.own || '').toLowerCase().endsWith(String(c.city).trim().toLowerCase()) && ['P1', 'P2'].includes(a.sev)).length
        const r = 12 + Math.sqrt(n) * 3.5
        const crowded = Object.values(HUBS).some((o) => o !== h && sx(o.x) > x && sx(o.x) - x < 190 && Math.abs(sy(o.y) - y) < 34)
        const left = x > W * 0.72 || crowded
        return (
          <g key={k}>
            {crit > 0 && <circle className="pulse-ring" cx={x} cy={y} r={r + 10} fill="none" stroke="#D40511" strokeWidth="3" />}
            <circle cx={x} cy={y} r={r} fill={crit ? '#5a1013' : '#1c2b22'} stroke={crit ? '#ff5a5f' : '#3ddc84'} strokeWidth="3" />
            <text x={left ? x - r - 8 : x + r + 8} y={y - 2} textAnchor={left ? 'end' : 'start'} className="fill-[#f2f2ee] text-[15px] font-bold">
              {CITIES[k]}
            </text>
            <text x={left ? x - r - 8 : x + r + 8} y={y + 15} textAnchor={left ? 'end' : 'start'} className="fill-[#a8a8a0] text-[12.5px]">
              {n} in city · {crit} critical
            </text>
          </g>
        )
      })}
    </svg>
  )
}

export function LiveWarRoom() {
  const label = useScopeLabel()
  const { alerts, teams: allTeams, now, days } = useLiveAlerts()
  const nat = useLive(() => towerApi.national({ days }), [days])
  const goTo = useGoTo()
  const navigate = useNavigate()
  const toast = useToast()
  const box = useRef(null)
  const [tick, setTick] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setTick(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  const fullScreen = () => {
    try {
      const p = box.current?.requestFullscreen?.()
      if (!p) return toast('Full screen is blocked here', true)
      p.catch(() => toast('Full screen is blocked here; open the page in its own tab', true))
    } catch {
      toast('Full screen is blocked here', true)
    }
  }

  const open = alerts.filter((a) => a.st !== 'Resolved')
  const crit = open.filter((a) => ['P1', 'P2'].includes(a.sev))
  const m = nat.d?.m
  const known = Object.values(CITIES).map((c) => c.toLowerCase())
  const cities = nat.d?.cities || []
  const others = cities.filter((c) => c.city && !known.includes(String(c.city).trim().toLowerCase()) && !['delhi', 'new delhi', 'bangalore', 'bombay'].includes(String(c.city).trim().toLowerCase()))
  const teams = allTeams.filter((t) => !t.startsWith('City ops') || open.some((a) => a.own === t)).map((t) => {
    const mine = open.filter((a) => a.own === t)
    return [t, mine.length, mine.filter((a) => ['P1', 'P2'].includes(a.sev)).length]
  })
  const strip = [
    [m ? pct(m.sla) : '—', 'On time'],
    [m ? m.ofd : '—', 'Out for delivery'],
    [nat.d ? nat.d.kpis.trucks : '—', 'Trucks on road'],
    [m ? m.late : '—', 'Past SLA', m?.late],
    [crit.length, 'P1 / P2 open', crit.length],
    [open.filter((a) => a.due < now).length, 'Overdue alerts', open.some((a) => a.due < now)],
  ]
  const goAlert = (a) => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    if (a.go) return goTo(a)
    navigate('/control-tower/alert-centre')
  }
  const btn = 'inline-flex min-h-[34px] items-center rounded-lg border-[1.5px] border-[#34363c] bg-[#1c1d22] px-2.5 text-sm font-semibold text-[#f2f2ee]'

  return (
    <div ref={box} className="flex flex-col gap-3.5 overflow-auto rounded-[10px] bg-[#0d0e11] px-[max(1.2vw,14px)] pb-5 pt-4 text-[#f2f2ee]">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <b className="mr-3.5 font-display text-[28px] font-extrabold tracking-wider text-brand">OPERATIONS WAR ROOM</b>
          <span className="font-mono text-sm font-semibold text-[#a8a8a0]">
            {label} · {clock(tick)}
          </span>
        </div>
        <div className="flex gap-2">
          <button className={btn} onClick={fullScreen}>
            Full screen
          </button>
          <Link className={btn} to="/control-tower/national-dashboard">
            Exit war room
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5 lg:grid-cols-6">
        {strip.map(([v, l, hot]) => (
          <div key={l} className="rounded-lg border border-shell-line bg-[#16171b] px-3.5 py-2.5">
            <b className={`block font-display text-[clamp(26px,3vw,40px)] font-extrabold leading-none ${hot ? 'text-[#ff5a5f]' : ''}`}>{v}</b>
            <span className="text-[13.5px] text-[#a8a8a0]">{l}</span>
          </div>
        ))}
      </div>

      <div className="grid flex-1 gap-3.5 lg:grid-cols-[minmax(0,1.8fr)_minmax(300px,1fr)]">
        <div className="rounded-[10px] border border-shell-line bg-[#16171b] p-3.5">
          <WarMap cities={cities} alerts={open} />
          {others.length > 0 && (
            <p className="mt-2 text-[13px] text-[#a8a8a0]">
              {others.map((c) => `${c.city}: ${c.backlog + c.ofd + c.ndr} in city`).join(' · ')}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-3.5">
          <div className="rounded-[10px] border border-shell-line bg-[#16171b] p-3.5">
            <h3 className="mb-2.5 font-display text-lg font-bold">Critical events</h3>
            <div className="mb-2 flex max-h-[46vh] flex-col gap-1.5 overflow-auto">
              {crit.length ? (
                crit.slice(0, 12).map((a) => (
                  <button key={a.id} onClick={() => goAlert(a)} className="flex items-start gap-2.5 rounded-lg border border-[#2e3036] bg-[#1d1f24] px-2.5 py-2 text-left">
                    <span className="shrink-0 whitespace-nowrap"><SevBadge sev={a.sev} /></span>
                    <span>
                      <b>{a.title}</b>
                      <br />
                      <small className="text-[#a8a8a0]">
                        {a.ent} · {a.own} · {a.due < now ? <span className="text-[#ff5a5f]">overdue</span> : `due ${fT(a.due)}`}
                      </small>
                    </span>
                  </button>
                ))
              ) : (
                <p className="text-[#a8a8a0]">No P1 or P2 events.</p>
              )}
            </div>
            <Link to="/control-tower/alert-centre" className="font-semibold text-brand">
              All alerts
            </Link>
          </div>
          <div className="rounded-[10px] border border-shell-line bg-[#16171b] p-3.5">
            <h3 className="mb-2.5 font-display text-lg font-bold">Response teams</h3>
            {teams.map(([t, n, c]) => (
              <div key={t} className="flex justify-between gap-2 border-b border-shell-line py-2 text-[14.5px]">
                <span>
                  <i className={`mr-2 inline-block size-[9px] rounded-full ${c ? 'bg-[#f5b301]' : 'bg-[#3ddc84]'}`} />
                  {t}
                </span>
                <small className="text-[#a8a8a0]">{n ? `${n} open · ${c} critical` : 'Available'}</small>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
