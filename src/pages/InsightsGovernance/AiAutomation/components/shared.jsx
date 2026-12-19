import { useAuth } from '@/context/AuthContext.jsx'
import { roleName } from '@/pages/System/Administration/services/admin.js'


export const say = (toast, r) => (typeof r === 'string' ? toast(r) : r?.err ? toast(r.err, true) : r?.msg && toast(r.msg))

export const P = '/ai-automation/'

export const SLUG = { dispatch: 'ai-dispatch', route: 'ai-route-planning', eta: 'ai-eta', demand: 'ai-demand-forecasting', hub: 'ai-hub-capacity', rto: 'ai-rto-prediction', ndr: 'ai-ndr-resolution', addr: 'ai-address-correction', fraud: 'ai-fraud-detection', pod: 'ai-pod-verification', fleet: 'ai-fleet-maintenance', work: 'ai-workforce-planning', cost: 'ai-cost-optimisation', support: 'ai-customer-support', net: 'ai-network-planning', doc: 'ai-document-processing' }

export const engPath = (k) => P + SLUG[k]

export const Meter = ({ v }) => <div className="flex min-w-[110px] items-center gap-2"><div className="h-2 flex-1 overflow-hidden rounded-full bg-line"><i className="block h-full rounded-full" style={{ width: `${Math.min(100, v)}%`, background: v > 100 ? '#D40511' : v > 85 ? '#e06a00' : '#FFCC00' }} /></div><b className="w-10 text-right text-[13.5px]">{v}%</b></div>

// The signed-in role's name: the artifact records decisions by role.
export const useRn = () => { const { user } = useAuth(); return user?.roleLabel ?? roleName(user?.role) ?? 'Unknown' }
// The signed-in user's name: audit-trail entries are written by user name.
export const useUn = () => useAuth().user?.name ?? 'Unknown'
