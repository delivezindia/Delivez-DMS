import { useNetwork } from '@/hooks/useNetwork.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { bump } from '@/data/store.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { oxy } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { RPROF } from '../services/rules.js'
import { RE_UI } from '../services/routing.js'

export function useRE() {
  const net = useNetwork()
  const { user } = useAuth()
  return { ...net, user: user ?? { name: 'Unknown', role: '' } }
}

export const ProfileTabs = () => <Segment value={RE_UI.rsp} onChange={(k) => { RE_UI.rsp = k; RE_UI.rsB = ''; bump() }} items={RPROF.map(([k, l]) => [k, l])} />

export const selCls = 'min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink'

// Artifact uBar: bar plus the percentage; orange above 85%, red above 100%.
export const UBar = ({ p }) => {
  const u = Math.round(p)
  return (
    <div className="grid min-w-[110px] grid-cols-[1fr_46px] items-center gap-1.5">
      <div className="h-2.5 overflow-hidden rounded-[5px] bg-panel-2"><i className="block h-full" style={{ width: `${Math.max(0, Math.min(100, u))}%`, background: u > 100 ? '#D40511' : u > 85 ? '#e06a00' : '#FFCC00' }} /></div>
      <b className="text-right text-[13px]">{u}%</b>
    </div>
  )
}

// Schematic run map: station at the centre, stops numbered in order, coloured by status.
export function RunMap({ seq, label }) {
  const W = 300
  const sc = 18
  const P = (o) => {
    const [x, y] = oxy(o)
    return [W / 2 + x * sc, W / 2 + y * sc]
  }
  const pts = [[W / 2, W / 2], ...seq.map(P), [W / 2, W / 2]]
  return (
    <svg viewBox={`0 0 ${W} ${W}`} className="w-full rounded-lg border border-line bg-panel" role="img" aria-label={label ?? 'Route map'}>
      <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="#1f4fd1" strokeWidth="2.5" strokeDasharray="6 4" />
      <rect x={W / 2 - 9} y={W / 2 - 9} width="18" height="18" rx="4" fill="#111" stroke="#FFCC00" strokeWidth="2.5" />
      {seq.map((o, i) => {
        const [x, y] = P(o)
        const fill = o.st === 'DEL' ? '#0b7a4b' : o.st === 'OFD' ? '#FFCC00' : '#D40511'
        return (
          <g key={o.id}>
            <title>{`${o.awb} · ${o.cust}`}</title>
            <circle cx={x} cy={y} r="10" fill={fill} stroke="#111" strokeWidth="1.5" />
            <text x={x} y={y + 4} textAnchor="middle" fontSize="10" fontWeight="700" fill={o.st === 'DEL' ? '#fff' : '#111'}>{i + 1}</text>
          </g>
        )
      })}
    </svg>
  )
}
