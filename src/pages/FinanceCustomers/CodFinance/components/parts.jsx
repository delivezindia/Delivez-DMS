import { inr } from '@/utils/format.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { seedVariance } from '../services/finance.js'

export function useFin() {
  // Every finance screen reads the COD figures, which seed the sample deposit variance once.
  seedVariance()
  const net = useNetwork()
  const { user } = useAuth()
  return { ...net, user: user ?? { name: 'Unknown', role: '' } }
}
// Artifact uBar: orange above 85%, red above 100%.
export const Bar = ({ p, label }) => {
  const u = Math.round(p)
  return (
    <div className="grid min-w-[100px] grid-cols-[1fr_48px] items-center gap-1.5">
      <div className="h-2.5 overflow-hidden rounded-[5px] bg-panel-2"><i className="block h-full" style={{ width: `${Math.min(100, Math.max(0, u))}%`, background: u > 100 ? '#D40511' : u > 85 ? '#e06a00' : '#FFCC00' }} /></div>
      <b className="text-right text-[13px]">{label ?? `${u}%`}</b>
    </div>
  )
}
// Profit or loss as the artifact prints it: inr() ("₹-1,520"), green when not negative, red when negative.
export const PL = ({ v, s }) => <span className={v < 0 ? 'text-accent' : 'text-ok'}>{s ?? inr(v)}</span>
export const RED = '[&>td]:bg-[#fde8ea]'
export const say = (toast, r) => (typeof r === 'string' ? toast(r) : r?.err ? toast(r.err, true) : r?.msg && toast(r.msg))
export const sel = 'min-h-9 rounded-lg border-[1.5px] border-line bg-white px-2 text-[14px] text-ink'
