// Dark operations wall: KPI strip, national map, critical events and response teams.
// Opens inside the panel (sidebar + header); "Wall mode" fills the screen for a TV / big display.
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { useScope } from '@/context/ScopeContext.jsx'
import { CITIES } from '@/config/scope.js'
import { HUBS, LANES, metrics, stationCity } from '@/data/network.js'
import { SevBadge } from '@/components/ui'
import { useShipmentDrawer } from '@/components/shipment/ShipmentDrawer.jsx'
import { clock, fT, pct } from '@/utils/format.js'
import { projector } from './components/NetworkMap.jsx'
import DashboardTabs from './components/DashboardTabs.jsx'
import { SEV_LABEL, TEAMS, useAlerts } from './hooks/useAlerts.js'

function WarMap({ orders, trips, alerts, now }) {
  const W = 760
  const H = 560
  const { sx, sy } = projector(W, H, 60, 50, 70) // room below for the busiest city's alert ring
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="National operations map">
      {LANES.map(([a, b]) => (
        <line key={a + b} x1={sx(HUBS[a].x)} y1={sy(HUBS[a].y)} x2={sx(HUBS[b].x)} y2={sy(HUBS[b].y)} stroke="#2e3036" strokeWidth="3" />
      ))}
      {trips
        .filter((t) => t.st === 'Departed' && t.kind === 'Line-haul')
        .map((t) => {
          const a = HUBS[t.from]
          const b = HUBS[t.to]
          const f = t.eta > t.dep ? Math.min(0.95, Math.max(0.05, (now - t.dep) / (t.eta - t.dep))) : 0.5
          const late = t.eta < now
          return (
            <g key={t.id}>
              <line className="lane-active" x1={sx(a.x)} y1={sy(a.y)} x2={sx(b.x)} y2={sy(b.y)} stroke="#FFCC00" strokeWidth="4" />
              <circle cx={sx(a.x) + (sx(b.x) - sx(a.x)) * f} cy={sy(a.y) + (sy(b.y) - sy(a.y)) * f} r="8" fill={late ? '#D40511' : '#FFCC00'} stroke="#111" strokeWidth="2">
                <title>{`${t.id} ${t.from}→${t.to}${late ? ' · delayed' : ''}`}</title>
              </circle>
            </g>
          )
        })}
      {Object.entries(HUBS).map(([k, h]) => {
        const x = sx(h.x)
        const y = sy(h.y)
        const n = orders.filter((o) => stationCity(o.stn) === k && ['INB', 'DS', 'OFD', 'HOLD', 'NDR'].includes(o.st)).length
        const crit = alerts.filter((a) => a.city === k && ['P1', 'P2'].includes(a.sev)).length
        const r = 12 + Math.sqrt(n) * 3.5
        const left = x > W * 0.72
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

export default function WarRoom() {
  const { orders, trips } = useNetwork()
  const { label } = useScope()
  const { alerts } = useAlerts()
  const openDrawer = useShipmentDrawer()
  const navigate = useNavigate()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  // Wall mode: covers the whole screen (and asks the browser for full screen). Esc or the button leaves it.
  const [wall, setWall] = useState(false)
  const enterWall = () => {
    setWall(true)
    document.documentElement.requestFullscreen?.().catch(() => {})
  }
  const exitWall = () => {
    setWall(false)
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
  }
  useEffect(() => {
    if (!wall) return
    // Esc meant for an open shipment drawer or dialog closes that, not wall mode.
    const dialogOpen = () => !!document.querySelector('[role="dialog"]')
    const key = (e) => e.key === 'Escape' && !dialogOpen() && setWall(false)
    // leaving browser full screen (F11 / Esc) also leaves wall mode
    const fs = () => !document.fullscreenElement && !dialogOpen() && setWall(false)
    document.addEventListener('keydown', key)
    document.addEventListener('fullscreenchange', fs)
    return () => {
      document.removeEventListener('keydown', key)
      document.removeEventListener('fullscreenchange', fs)
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    }
  }, [wall])

  const open = alerts.filter((a) => a.st !== 'Resolved')
  const crit = open.filter((a) => ['P1', 'P2'].includes(a.sev))
  const m = metrics(orders)
  const teams = TEAMS.filter((t) => !/^(City ops|Hub manager)/.test(t) || open.some((a) => a.own === t)).map((t) => {
    const mine = open.filter((a) => a.own === t)
    return [t, mine.length, mine.filter((a) => ['P1', 'P2'].includes(a.sev)).length]
  })
  const strip = [
    [pct(m.sla), 'On time'],
    [m.ofd, 'Out for delivery'],
    [trips.filter((t) => t.st === 'Departed').length, 'Trucks on road'],
    [m.late, 'Past SLA', m.late],
    [crit.length, 'Critical / high open', crit.length],
    [open.filter((a) => a.overdue).length, 'Past deadline', open.some((a) => a.overdue)],
  ]
  const goAlert = (a) => {
    if (a.go?.order) return openDrawer(a.go.order) // drawer (z-85) sits above the wall
    setWall(false)
    navigate(a.go?.to ?? '/control-tower/alert-centre')
  }
  const btn = 'inline-flex min-h-[34px] items-center rounded-lg border-[1.5px] border-[#34363c] bg-[#1c1d22] px-2.5 text-sm font-semibold text-[#f2f2ee]'

  return (
    <>
    {!wall && <DashboardTabs />}
    <div
      className={`flex flex-col gap-3.5 bg-[#0d0e11] text-[#f2f2ee] ${
        wall ? 'scroll-dark fixed inset-0 z-[70] overflow-auto px-[max(1.6vw,14px)] pb-6 pt-4' : 'rounded-[10px] px-[max(1.2vw,14px)] pb-5 pt-4'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <b className="mr-3.5 font-display text-[28px] font-extrabold tracking-wider text-brand">OPERATIONS WAR ROOM</b>
          <span className="font-mono text-sm font-semibold text-[#a8a8a0]">
            {label} · {clock(now)}
          </span>
        </div>
        <div className="flex gap-2">
          {wall ? (
            <button className={btn} onClick={exitWall} title="Back to the panel (Esc)">
              Exit wall mode
            </button>
          ) : (
            <button className={btn} onClick={enterWall} title="Fill the screen, for a TV or big display">
              Wall mode
            </button>
          )}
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
          <WarMap orders={orders} trips={trips} alerts={open} now={now.getTime()} />
        </div>
        <div className="flex flex-col gap-3.5">
          <div className="rounded-[10px] border border-shell-line bg-[#16171b] p-3.5">
            <h3 className="mb-2.5 font-display text-lg font-bold">Critical events</h3>
            <div className="mb-2 scroll-dark flex max-h-[46vh] flex-col gap-1.5 overflow-auto">
              {crit.length ? (
                crit.slice(0, 12).map((a) => (
                  <button key={a.id} onClick={() => goAlert(a)} className="flex items-start gap-2.5 rounded-lg border border-[#2e3036] bg-[#1d1f24] px-2.5 py-2 text-left">
                    <SevBadge sev={a.sev} />
                    <span>
                      <b>{a.title}</b>
                      <br />
                      <small className="text-[#a8a8a0]">
                        {SEV_LABEL[a.sev]} · {a.ent} · {a.own} · {a.overdue ? <span className="text-[#ff5a5f]">{a.st === 'New' ? 'not acknowledged' : 'overdue'}</span> : `${a.st === 'New' ? 'acknowledge by' : 'due'} ${fT(a.due)}`}
                      </small>
                    </span>
                  </button>
                ))
              ) : (
                <p className="text-[#a8a8a0]">No critical or high (P1 / P2) events.</p>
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
    </>
  )
}
