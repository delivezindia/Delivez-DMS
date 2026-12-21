// Contents of each header popover: quick create, health, approvals, tasks, notifications, help, settings, profile.
import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { CircleUser, LogOut } from 'lucide-react'
import { HELP_TOPICS, QUICK_CREATE } from '@/data/headerData.js'
import { permOf, tierOf } from '@/config/permissions.js'
import { readPrefs, savePrefs } from '@/config/prefs.js'
import { ST } from '@/data/network.js'
import { useToast } from '@/components/ui/Toast.jsx'
import { useShipmentDrawer } from '@/components/shipment/ShipmentDrawer.jsx'
import { findLocation } from '@/config/modules.js'
import { systemHealth } from '@/data/integrations.js'
import { useStoreVersion } from '@/data/store.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { USE_API } from '@/config/env.js'
import { authApi } from '@/services/dmsApi.js'
import { useScope } from '@/context/ScopeContext.jsx'
import { PopTitle } from './Popover.jsx'

const fmtTime = (t) =>
  new Date(t).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })

const itemCls = 'mb-1.5 flex w-full flex-col gap-0.5 rounded-lg border border-line px-3 py-2.5 text-left hover:border-ink'
const TONE = { g: 'bg-[#e1f4ea] text-ok', r: 'bg-[#fde8ea] text-accent', b: 'bg-[#e7edff] text-info', y: 'bg-brand-soft' }

export const Badge = ({ tone, children }) => (
  <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[12.5px] font-bold ${TONE[tone] ?? 'bg-panel-2'}`}>
    {children}
  </span>
)

export const Dot = ({ warn }) => (
  <i
    className={`mr-2 inline-block size-[9px] rounded-full ${
      warn ? 'bg-[#f5b301] shadow-[0_0_0_3px_rgba(245,179,1,.2)]' : 'bg-[#3ddc84] shadow-[0_0_0_3px_rgba(61,220,132,.18)]'
    }`}
  />
)

function QuickCreate({ close }) {
  return (
    <>
      <PopTitle>Quick create</PopTitle>
      {QUICK_CREATE.map((q) => (
        <Link key={q.label} to={q.go} onClick={close} className={itemCls}>
          <b>{q.label}</b>
          <small className="text-muted">{q.sub}</small>
        </Link>
      ))}
    </>
  )
}

function Health() {
  useStoreVersion()
  const SYSTEM_HEALTH = systemHealth()
  const degraded = SYSTEM_HEALTH.filter((h) => h.status !== 'Operational').length
  return (
    <>
      <PopTitle>System health</PopTitle>
      <p className="mb-2 text-[13.5px] text-muted">
        {degraded ? `${degraded} service degraded` : 'All systems operational'} · demo status
      </p>
      {SYSTEM_HEALTH.map((h) => (
        <div key={h.name} className="flex justify-between gap-2.5 border-b border-line py-2 text-sm">
          <span>
            <Dot warn={h.status !== 'Operational'} />
            {h.name}
          </span>
          <small className="text-muted">
            {h.status} · {h.ms} ms
          </small>
        </div>
      ))}
    </>
  )
}

// Approval inbox: Approve / Reject / Open. Hidden for view-only roles and when the current screen's menu is view-only for the user.
function Approvals({ close, inbox }) {
  const { user } = useAuth()
  const toast = useToast()
  const { pathname } = useLocation()
  const modId = findLocation(pathname).mod?.id
  const blocked = tierOf(user?.role) === 'view' || (modId && permOf(user?.role, modId) === 'view')
  const list = inbox.pending
  const go = async (a, d) => {
    const err = await inbox.decide(a, d)
    if (err) return toast(err, true)
    toast(`${a.ref} ${d === 'Approved' ? 'approved' : 'rejected'}`, d !== 'Approved')
  }
  return (
    <>
      <PopTitle count={list.length}>Approval inbox</PopTitle>
      {list.length ? (
        list.slice(0, 12).map((a) => (
          <div key={a.id} className="border-b border-line py-2">
            <b>{a.kind}</b>
            <p className="mb-2 mt-0.5 text-sm text-muted">{a.text}</p>
            <div className="flex items-center gap-2">
              {!blocked && (
                <>
                  <button onClick={() => go(a, 'Approved')} className="h-[34px] rounded-lg bg-ink px-2.5 text-sm font-semibold text-white">
                    Approve
                  </button>
                  <button onClick={() => go(a, 'Rejected')} className="h-[34px] rounded-lg border border-line px-2.5 text-sm font-semibold hover:border-ink">
                    Reject
                  </button>
                </>
              )}
              <Link to={a.to} onClick={close} className="text-sm font-semibold text-info">
                Open
              </Link>
            </div>
          </div>
        ))
      ) : (
        <Empty>Nothing waiting for approval in this scope</Empty>
      )}
    </>
  )
}

function Tasks({ close, inbox }) {
  const live = inbox.tasks.filter((t) => t.count > 0)
  return (
    <>
      <PopTitle count={live.reduce((a, t) => a + t.count, 0)}>Task inbox</PopTitle>
      {live.length ? (
        live.map((t) => (
          <Link key={t.k} to={t.go} onClick={close} className={itemCls}>
            <b>
              {t.count} · {t.text}
            </b>
            <small className="text-muted">Open {findLocation(t.go).sub?.name}</small>
          </Link>
        ))
      ) : (
        <Empty>No open tasks in this scope</Empty>
      )}
    </>
  )
}

function Notifications({ close, inbox }) {
  const open = useShipmentDrawer()
  return (
    <>
      <PopTitle
        action={
          <button onClick={inbox.markAllRead} className="font-sans text-sm font-semibold text-info">
            Mark all read
          </button>
        }
      >
        Notifications
      </PopTitle>
      {inbox.events.length ? (
        inbox.events.map((e) => (
          <button
            key={`${e.o.id}-${e.s}-${e.t}`}
            onClick={() => { close(); open(e.o.id) }}
            className={`flex w-full gap-2.5 border-b border-line px-1 py-2 text-left text-[13.5px] ${e.t > inbox.seen ? 'bg-[#fffbe6]' : ''}`}
          >
            <Badge tone={ST[e.s][1]}>{ST[e.s][0]}</Badge>
            <span>
              {e.o.awb || e.o.id}: {e.note}
              <br />
              <small className="text-muted">{fmtTime(e.t)}</small>
            </span>
          </button>
        ))
      ) : (
        <Empty>No recent events in this scope</Empty>
      )}
    </>
  )
}

function Help() {
  return (
    <>
      <PopTitle>Help centre</PopTitle>
      {HELP_TOPICS.map(([a, b]) => (
        <div key={a} className="border-b border-line py-2">
          <b>{a}</b>
          <p className="mt-0.5 text-sm text-muted">{b}</p>
        </div>
      ))}
      <p className="mt-2 text-[13.5px] text-muted">Support: ops-support@delivez.com · +91 80 4000 1000</p>
    </>
  )
}

function SettingsPanel() {
  const [p, setP] = useState(readPrefs)
  const set = (k, v) => {
    const next = { ...p, [k]: v }
    setP(next)
    savePrefs(next)
  }
  return (
    <>
      <PopTitle>Settings</PopTitle>
      <label className="flex cursor-pointer items-start gap-2.5 py-1.5">
        <input type="checkbox" checked={p.remember} onChange={(e) => set('remember', e.target.checked)} className="mt-1 size-4 accent-ink" />
        Remember my scope on this device
      </label>
      <label className="flex cursor-pointer items-start gap-2.5 py-1.5">
        <input type="checkbox" checked={p.compact} onChange={(e) => set('compact', e.target.checked)} className="mt-1 size-4 accent-ink" />
        Compact tables
      </label>
      <label className="mt-1.5 flex flex-col gap-1 text-[13.5px] text-muted">
        Start page
        <select value={p.home} onChange={(e) => set('home', e.target.value)} className="h-10 rounded-lg border border-line px-2 text-[15px] text-ink">
          <option value="/control-tower">Control Tower</option>
          <option value="/delivery-management">Delivery Management</option>
          <option value="/lastmile-dispatch">Last-mile Dispatch</option>
          <option value="/hub-operations">Hub Operations</option>
        </select>
      </label>
    </>
  )
}

// Header icons hidden on small screens (Quick create, System health below sm; Help centre, Settings below lg) open from here.
const MORE = [
  ['qc', 'Quick create', 'sm:hidden'],
  ['health', 'System health', 'sm:hidden'],
  ['help', 'Help centre', 'lg:hidden'],
  ['set', 'Settings', 'lg:hidden'],
]

function Profile({ close, open }) {
  const { user, logout } = useAuth()
  const { label } = useScope()
  const navigate = useNavigate()
  return (
    <>
      <div className="flex items-center gap-3">
        <CircleUser className="size-10 text-muted" strokeWidth={1.5} />
        <span>
          <b>{user?.name}</b>
          <br />
          <small className="text-muted">{user?.email}</small>
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-[90px_1fr] gap-x-2 gap-y-1 text-sm">
        <dt className="text-muted">Role</dt>
        <dd>{user?.roleLabel}</dd>
        <dt className="text-muted">Access</dt>
        <dd>{user?.scope}</dd>
        <dt className="text-muted">Scope</dt>
        <dd>{label}</dd>
      </dl>
      <div className="mt-3 lg:hidden">
        {MORE.map(([id, l, cls]) => (
          <button key={id} onClick={() => open(id)} className={`${cls} h-10 w-full border-b border-line text-left text-sm font-semibold`}>
            {l}
          </button>
        ))}
      </div>
      {USE_API && <Devices onAllOut={() => { close(); navigate('/login', { replace: true }); logout() }} />}
      <button
        onClick={() => {
          close()
          navigate('/login', { replace: true })
          logout()
        }}
        className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-line font-semibold text-accent hover:border-accent"
      >
        <LogOut className="size-4" /> Sign out
      </button>
    </>
  )
}

/* api mode: the devices this account is signed in on (server sessions); end one, or all of them */
function Devices({ onAllOut }) {
  const toast = useToast()
  const [list, setList] = useState(null)
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const [failed, setFailed] = useState(false)
  const load = useCallback(
    () =>
      authApi.sessions().then(
        (l) => {
          setList(l)
          setFailed(false)
        },
        (e) => {
          setFailed(true)
          toast(e.message, true)
        },
      ),
    [toast],
  )
  useEffect(() => {
    load()
  }, [load])
  // "Tap again" asks only for a few seconds
  useEffect(() => {
    if (!sure) return
    const t = setTimeout(() => setSure(false), 5000)
    return () => clearTimeout(t)
  }, [sure])
  const run = async (fn, msg) => {
    if (busy) return false
    setBusy(true)
    try {
      await fn()
      toast(msg)
      return true
    } catch (e) {
      toast(e.message, true)
      return false
    } finally {
      setBusy(false)
    }
  }
  const endOne = async (id) => {
    if (await run(() => authApi.endSession(id), 'Signed out on that device')) load()
  }
  const endAll = async () => {
    if (!sure) return setSure(true)
    if (await run(() => authApi.logoutAll(), 'Signed out on every device')) onAllOut()
  }
  return (
    <div className="mt-3 border-t border-line pt-3">
      <b className="text-sm">Signed-in devices</b>
      {!list ? (
        <p className="mt-1 text-sm text-muted">
          {failed ? <>Devices could not be loaded. <button type="button" className="font-bold underline" onClick={load}>Try again</button></> : 'Loading…'}
        </p>
      ) : (
        <ul className="mt-1.5 max-h-[220px] overflow-auto">
          {list.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-2 border-b border-line py-1.5 text-sm last:border-0">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{d.device || 'Unknown device'}</span>
                <small className="text-muted">Active {fmtTime(d.lastSeenAt)}</small>
              </span>
              {d.current ? (
                <Badge tone="g">This device</Badge>
              ) : (
                <button type="button" aria-label={`Sign out on ${d.device || 'this device'}, active ${fmtTime(d.lastSeenAt)}`} disabled={busy} onClick={() => endOne(d.id)} className="shrink-0 rounded-md border border-line px-2 py-1 text-[12.5px] font-semibold hover:border-ink disabled:opacity-45">
                  Sign out
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {list && list.length > 1 && (
        <button type="button" disabled={busy} onClick={endAll} className="mt-2 h-9 w-full rounded-lg border border-line text-sm font-semibold hover:border-ink disabled:opacity-45">
          {sure ? 'Tap again to sign out everywhere' : 'Sign out on all devices'}
        </button>
      )}
    </div>
  )
}

const Empty = ({ children }) => (
  <div className="rounded-lg border-[1.5px] border-dashed border-line p-5 text-center text-muted">{children}</div>
)

export const PANELS = {
  qc: QuickCreate,
  health: Health,
  appr: Approvals,
  task: Tasks,
  notif: Notifications,
  help: Help,
  set: SettingsPanel,
  me: Profile,
}
