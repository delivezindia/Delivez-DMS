import { useNetwork } from '@/hooks/useNetwork.js'
import { useAuth } from '@/context/AuthContext.jsx'

export function useFin() {
  const net = useNetwork()
  const { user } = useAuth()
  return { ...net, user: user ?? { name: 'Unknown', role: '' } }
}
export const Bar = ({ p, warn, label }) => (
  <div className="grid min-w-[100px] grid-cols-[1fr_48px] items-center gap-1.5">
    <div className="h-2.5 overflow-hidden rounded-[5px] bg-panel-2"><i className="block h-full" style={{ width: `${Math.min(100, Math.max(0, p))}%`, background: warn ? '#D40511' : '#FFCC00' }} /></div>
    <b className="text-right text-[13px]">{label ?? `${Math.round(p)}%`}</b>
  </div>
)
export const Money = ({ v, sign }) => <span className={v < 0 ? 'font-semibold text-accent' : sign ? 'font-semibold text-ok' : ''}>{v < 0 ? '−' : ''}₹{Math.abs(Math.round(v)).toLocaleString('en-IN')}</span>
export const say = (toast, r) => (typeof r === 'string' ? toast(r) : r?.err ? toast(r.err, true) : r?.msg && toast(r.msg))
export const sel = 'min-h-9 rounded-lg border-[1.5px] border-line bg-white px-2 text-[14px] text-ink'
