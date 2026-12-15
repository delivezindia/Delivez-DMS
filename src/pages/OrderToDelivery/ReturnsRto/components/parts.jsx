import { useNetwork } from '@/hooks/useNetwork.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { Badge } from '@/components/ui'
import { RVB } from '../services/returns.js'

// Network in scope (artifact O()), the returns in scope (artifact RV()) and the RTO shipments.
export function useRR() {
  const net = useNetwork()
  const { user } = useAuth()
  const rtos = net.orders.filter((o) => o.st === 'RTO')
  return { ...net, R: net.returns, rtos, user: user ?? { name: 'Unknown', role: '' } }
}

// Reverse AWB with the forward shipment it belongs to (artifact rLink).
export const RLink = ({ r }) => <><span className="font-mono">{r.rawb}</span><br /><small className="text-muted">linked to {r.awb || r.ord}</small></>
// RTO reverse id: R + forward AWB.
export const RtoLink = ({ o }) => <><span className="font-mono">R{o.awb}</span><br /><small className="text-muted">linked to {o.awb}</small></>
export const RBadge = ({ st }) => <Badge tone={RVB[st] ?? 'n'}>{st}</Badge>
// Card caption under the card title (artifact cardH subtitle).
export const Sub = ({ children }) => <p className="-mt-1.5 mb-2.5 text-[13.5px] text-muted">{children}</p>
export const selCls = 'min-h-9 rounded-lg border-[1.5px] border-line bg-white px-2 text-[14px] text-ink'
