import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { bump } from '@/data/store.js'
import { CR_UI, h01, scopeCrew } from '../services/crew.js'

// Network in scope, the crew of its stations and the signed-in user.
export function useCrew() {
  const net = useNetwork()
  const { user } = useAuth()
  return { ...net, C: scopeCrew(net.stations), user: user ?? { name: 'Unknown', role: '' } }
}

export const CrewLink = ({ c }) => <Link to="/crew-management/crew-profile" onClick={() => { CR_UI.p = c.id; CR_UI.tab = 'Overview'; bump() }} className="font-semibold text-info hover:underline">{c.n}</Link>

export function Avatar({ c, size = 80 }) {
  const ini = c.n.split(' ').map((x) => x[0]).join('').slice(0, 2)
  const hu = Math.floor(h01(`${c.id}av`) * 360)
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" role="img" aria-label={`Photo of ${c.n}`}>
      <rect width="80" height="80" rx="16" fill={`hsl(${hu} 45% 82%)`} />
      <circle cx="40" cy="31" r="15" fill={`hsl(${hu} 30% 45%)`} />
      <path d="M14 74c3-16 14-22 26-22s23 6 26 22z" fill={`hsl(${hu} 30% 45%)`} />
      <text x="40" y="36" textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff">{ini}</text>
    </svg>
  )
}

export const KV = ({ rows, w = 190 }) => (
  <dl className="grid gap-x-2.5 gap-y-1.5 text-[14.5px]" style={{ gridTemplateColumns: `${w}px minmax(0,1fr)` }}>
    {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="min-w-0">{v}</dd></div>)}
  </dl>
)
export const Bar = ({ p, warn }) => (
  <div className="grid min-w-[110px] grid-cols-[1fr_44px] items-center gap-1.5">
    <div className="h-2.5 overflow-hidden rounded-[5px] bg-panel-2"><i className="block h-full" style={{ width: `${Math.min(100, p)}%`, background: warn ? '#D40511' : '#FFCC00' }} /></div>
    <b className="text-right text-[13px]">{Math.round(p)}%</b>
  </div>
)
export const sel = 'min-h-9 rounded-lg border-[1.5px] border-line bg-white px-2 text-[14px] text-ink'
export const say = (toast, r) => (typeof r === 'string' ? toast(r) : r?.err ? toast(r.err, true) : r?.msg && toast(r.msg))

// Chips joined by a space, as the artifact's .join(' ').
export const spaced = (els) => els.flatMap((e, i) => (i ? [' ', e] : [e]))
