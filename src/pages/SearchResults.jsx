// Full universal-search results (artifact view 'srch'): every match the role can open, grouped by record type.
import { privView } from '@/components/shipment/usePriv.js'
import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import { useAuth } from '@/context/AuthContext.jsx'
import { permOf } from '@/config/permissions.js'
import { useStoreVersion } from '@/data/store.js'
import { Button, Card, PageHead, inputCls } from '@/components/ui'
import { GROUP, TYPES, search } from '@/components/layout/searchIndex.js'
import { TAG, useOpenResult, useSearchReady } from '@/components/layout/HeaderSearch.jsx'

export default function SearchResults() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const { user } = useAuth()
  const ver = useStoreVersion()
  const open = useOpenResult()
  const ready = useSearchReady()
  const R = useMemo(() => search(q, (mod) => permOf(user?.role, mod) !== 'none', true, privView(user)), [q, user, ver, ready])
  const set = (v) => setParams(v ? { q: v } : {}, { replace: true })

  return (
    <>
      <PageHead icon={Search} title="Search results" sub={`Results for “${q}”, grouped by record type. Only records your role can see are shown.`} />
      <label className="mb-4 flex max-w-[480px] flex-col gap-1 text-[13.5px] text-muted">
        <span>Search again</span>
        <input className={inputCls} value={q} onChange={(e) => set(e.target.value)} placeholder="AWB, order, bag, vehicle, crew, trip, hub, exception" autoComplete="off" spellCheck={false} />
      </label>
      {R.length ? (
        TYPES.map((t) => {
          const L = R.filter((r) => r.type === t)
          return L.length > 0 && (
            <Card key={t} title={`${GROUP[t]} · ${L.length}`}>
              <div className="grid gap-1">
                {L.map((r) => (
                  <button key={r.key} type="button" onClick={() => open(r)} className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-panel-2">
                    <span className={`mt-0.5 shrink-0 whitespace-nowrap rounded-md px-1.5 py-px text-[11.5px] font-bold ${TAG[r.type]}`}>{r.type}</span>
                    <span className="min-w-0">
                      <b className="block break-words text-[14.5px]">{r.title}</b>
                      <small className="block text-[12.5px] text-muted">{r.sub}</small>
                    </span>
                  </button>
                ))}
              </div>
            </Card>
          )
        })
      ) : (
        <Card title="No results">
          <p className="mb-3">{q.trim() ? `Nothing matches “${q}”.` : 'Type an AWB, order, bag, vehicle, crew, trip, hub or exception ID above.'}</p>
          {q && <Button small onClick={() => set('')}>Clear search</Button>}
        </Card>
      )}
    </>
  )
}
