import { useStoreVersion, bump } from '@/data/store.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { Badge, PageHead } from '@/components/ui'
import { GOB, GO_UI, goSel, goVc, routeOf, stTone } from '../services/go.js'

// Re-render on store changes and give the selected booking plus the user.
export function useGo() {
  useStoreVersion()
  const { user } = useAuth()
  return { b: goSel(), user: user ?? { name: 'Unknown', role: '' } }
}

// Header booking picker: the artifact labels it for screen readers only. `plain` lists bare ids.
export const BookingSel = ({ b, plain = false, className = '' }) => (
  <select aria-label="Booking" className={`min-h-10 w-auto rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink ${className}`} value={b.id} onChange={(e) => { GO_UI.b = e.target.value; bump() }}>
    {GOB.map((x) => <option key={x.id} value={x.id}>{plain ? x.id : `${x.id} · ${x.mode} · ${x.st}`}</option>)}
  </select>
)
export const GoHead = ({ title, sub, b }) => <PageHead title={title} sub={sub} actions={<BookingSel b={b} />} />
export const GoSum = ({ b }) => (
  <p className="mb-4 flex flex-wrap items-center gap-2 text-[14.5px]">
    <Badge tone={stTone(b.st)}>{b.st}</Badge>
    <span><b className="font-mono">{b.id}</b> · {b.mode} · {goVc(b.vc)[1]} · {routeOf(b)} · {b.kg} kg</span>
  </p>
)
export const KV = ({ rows }) => (
  <dl className="grid grid-cols-[170px_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 text-[14.5px]">
    {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="min-w-0">{v}</dd></div>)}
  </dl>
)
