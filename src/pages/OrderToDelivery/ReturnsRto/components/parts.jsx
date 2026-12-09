import { useNetwork } from '@/hooks/useNetwork.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { Badge } from '@/components/ui'
import { RV, RVB } from '../services/returns.js'

// Network in scope plus the returns that belong to its stations.
export function useRR() {
  const net = useNetwork()
  const { user } = useAuth()
  const R = RV().filter((r) => net.stations.includes(r.stn))
  const rtos = net.orders.filter((o) => o.st === 'RTO')
  return { ...net, R, rtos, user: user ?? { name: 'Unknown', role: '' } }
}

export const RLink = ({ r }) => <><span className="font-mono">{r.rawb}</span><br /><small className="text-muted">linked to {r.awb || r.ord}</small></>
export const RBadge = ({ st }) => <Badge tone={RVB[st] ?? 'n'}>{st}</Badge>
export const selCls = 'min-h-9 rounded-lg border-[1.5px] border-line bg-white px-2 text-[14px] text-ink'
