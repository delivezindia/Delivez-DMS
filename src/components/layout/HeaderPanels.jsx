// Contents of each header popover: quick create, health, approvals, tasks, notifications, help, settings, profile.
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CircleUser, LogOut } from 'lucide-react'
import { HELP_TOPICS, QUICK_CREATE } from '@/data/headerData.js'
import { permOf } from '@/config/permissions.js'
import { ST } from '@/data/network.js'
import { useToast } from '@/components/ui/Toast.jsx'
import { useShipmentDrawer } from '@/components/shipment/ShipmentDrawer.jsx'
import { findLocation } from '@/config/modules.js'
import { systemHealth } from '@/data/integrations.js'
import { useStoreVersion } from '@/data/store.js'
import { useAuth } from '@/context/AuthContext.jsx'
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

// Approvals the signed-in user can decide here; a role with view-only Control Tower access sees them without buttons.
function Approvals({ close, inbox }) {
  const { user } = useAuth()
  const toast = useToast()
  const canDecide = permOf(user?.role, 'control-tower') === 'edit'
  const [no, setNo] = useState(null) // id being declined: needs a reason
  const [why, setWhy] = useState('')
  const list = inbox.pending
  const go = async (a, d, reason = '') => {
    const err = await inbox.decide(a, d, reason)
    toast(err || `${a.kind}: ${d === 'Approved' ? a.yes : a.no}`, !!err)
    if (!err) setNo(null)
  }
  return (
    <>
      <PopTitle count={list.length}>Approval inbox</PopTitle>
      {list.length ? (
        list.slice(0, 8).map((a) => (
          <div key={a.id} className="border-b border-line py-2">
            <b>{a.kind}</b> <small className="text-muted">· {a.own}</small>
            <p className="mb-2 mt-0.5 text-sm text-muted">{a.text}</p>
            {no === a.id ? (
              <div className="flex items-center gap-2">
                <input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Reason (required)" aria-label="Reason" autoFocus className="h-[34px] min-w-0 flex-1 rounded-lg border border-line px-2 text-sm" />
                <button disabled={!why.trim()} onClick={() => go(a, 'Rejected', why.trim())} className="h-[34px] rounded-lg bg-ink px-2.5 text-sm font-semibold text-white disabled:opacity-45">
                  {a.no}
                </button>
                <button onClick={() => setNo(null)} className="text-sm font-semibold text-muted">Cancel</button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {canDecide && (
                  <>
                    <button onClick={() => go(a, 'Approved')} className="h-[34px] rounded-lg bg-ink px-2.5 text-sm font-semibold text-white">
                      {a.yes}
                    </button>
                    <button onClick={() => { setWhy(''); setNo(a.id) }} className="h-[34px] rounded-lg border border-line px-2.5 text-sm font-semibold hover:border-ink">
                      {a.no}
                    </button>
                  </>
                )}
                <Link to={a.to} onClick={close} className="text-sm font-semibold text-info">
                  Open
                </Link>
              </div>
            )}
          </div>
        ))
      ) : (
        <Empty>Nothing waiting for approval in this scope</Empty>
      )}
      {!canDecide && list.length > 0 && <p className="mt-2 text-[13px] text-muted">View only: your role cannot decide Control Tower approvals.</p>}
      <Link to="/control-tower/notifications-and-approvals" onClick={close} className="mt-2 block text-sm font-semibold text-info">
        {list.length > 8 ? `All ${list.length} approvals` : 'Notifications & approvals'}
      </Link>
    </>
  )
}

function Tasks({ close, inbox }) {
  const live = inbox.tasks.filter((t) => t.count > 0)
  return (
    <>
      <PopTitle count={inbox.tasks.reduce((a, t) => a + t.count, 0)}>Task inbox</PopTitle>
      {live.length ? (
        live.map((t) => (
          <Link key={t.k} to={t.go} onClick={close} className={itemCls}>
            <b>
              {t.count} · {t.text}
            </b>
            <small className="text-muted">Open {findLocation(t.go).mod?.name} › {findLocation(t.go).sub?.name}</small>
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
          <button onClick={inbox.markAllRead} disabled={!inbox.unread} className="font-sans text-sm font-semibold text-info disabled:text-muted">
            Mark all read
          </button>
        }
      >
        Notifications
      </PopTitle>
      {inbox.events.length ? (
        inbox.events.slice(0, 8).map((e) => (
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
        <Empty>No shipment events in the last 48 hours in this scope</Empty>
      )}
      <Link to="/control-tower/notifications-and-approvals" onClick={close} className="mt-2 block text-sm font-semibold text-info">
        All notifications
      </Link>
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

const PREF_KEY = 'dms_prefs'
const readPrefs = () => {
  try {
    return { remember: true, compact: false, home: '/control-tower', ...JSON.parse(localStorage.getItem(PREF_KEY)) }
  } catch {
    return { remember: true, compact: false, home: '/control-tower' }
  }
}

function SettingsPanel() {
  const [p, setP] = useState(readPrefs)
  const set = (k, v) => {
    const next = { ...p, [k]: v }
    setP(next)
    localStorage.setItem(PREF_KEY, JSON.stringify(next))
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

function Profile({ close }) {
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
      <button
        onClick={() => {
          close()
          logout()
          navigate('/login', { replace: true })
        }}
        className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-line font-semibold text-accent hover:border-accent"
      >
        <LogOut className="size-4" /> Sign out
      </button>
    </>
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
