// Universal search over live data: "/" focuses it, arrows move, Enter opens, Esc closes.
// Each result opens the exact record (shipment, bag, hub…) or menu page.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, X } from 'lucide-react'
import { useAuth } from '@/context/AuthContext.jsx'
import { useScope } from '@/context/ScopeContext.jsx'
import { REGIONS } from '@/config/scope.js'
import { permOf } from '@/config/permissions.js'
import { bump, useStoreVersion } from '@/data/store.js'
import { search } from './searchIndex.js'

const TAG = {
  Shipment: 'bg-brand/25 text-ink',
  Bag: 'bg-info/15 text-info',
  Trip: 'bg-info/15 text-info',
  'Run sheet': 'bg-ok/15 text-ok',
  Pickup: 'bg-ok/15 text-ok',
  Hub: 'bg-panel-2 text-ink',
  Page: 'bg-panel-2 text-muted',
}

// Bold the part of the text that matches the query (ignores case).
function Mark({ text, q }) {
  const t = q.trim()
  const i = t ? text.toLowerCase().indexOf(t.toLowerCase()) : -1
  if (i < 0) return text
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-[3px] bg-brand/50 px-px text-ink">{text.slice(i, i + t.length)}</mark>
      {text.slice(i + t.length)}
    </>
  )
}

export default function HeaderSearch() {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef(null)
  const boxRef = useRef(null)
  const listRef = useRef(null)
  const navigate = useNavigate()
  const { user } = useAuth()
  const { scope, setScope } = useScope()
  const ver = useStoreVersion()

  const results = useMemo(
    () => search(q, (mod) => permOf(user?.role, mod) !== 'none'),
    [q, user?.role, ver],
  )

  useEffect(() => {
    const key = (e) => {
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && !e.target.isContentEditable) {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    const down = (e) => !boxRef.current?.contains(e.target) && setOpen(false)
    document.addEventListener('keydown', key)
    document.addEventListener('mousedown', down)
    return () => {
      document.removeEventListener('keydown', key)
      document.removeEventListener('mousedown', down)
    }
  }, [])

  // keep the highlighted row visible while using the arrow keys
  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const go = (r) => {
    if (!r) return
    // Lists are filtered by the header scope: widen it so the opened record is actually listed.
    // Only when the record is outside it: an All-India or matching scope is left alone.
    if (r.city) {
      const regOut = scope.reg && !REGIONS[scope.reg].cities.includes(r.city)
      if (regOut || (scope.city && scope.city !== r.city) || scope.hub) {
        if (regOut) setScope('reg', '')
        setScope('city', r.city)
      }
    }
    if (r.prep) {
      r.prep()
      bump() // the selection lives in a plain object: re-render screens that are already open
    }
    navigate(r.go)
    setQ('')
    setOpen(false)
    inputRef.current?.blur()
  }

  const onKey = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      if (!results.length) return
      setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      go(results[active])
    } else if (e.key === 'Escape') {
      if (q) setQ('')
      else e.currentTarget.blur()
      setOpen(false)
    }
  }

  const show = open && q.trim().length >= 2

  return (
    <div ref={boxRef} role="search" className="relative order-3 mx-auto w-full max-w-[560px] flex-1 basis-full md:order-none md:basis-auto">
      <Search className="pointer-events-none absolute left-[11px] top-[11px] size-[18px] text-[#9a9a93]" />
      <input
        ref={inputRef}
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setActive(0)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKey}
        placeholder="Search AWB, order, phone, PIN, bag, trip, DRS, hub, page"
        autoComplete="off"
        spellCheck={false}
        role="combobox"
        aria-expanded={show}
        aria-controls="dms-search-list"
        aria-activedescendant={show && results[active] ? `dms-sr-${active}` : undefined}
        aria-label="Universal search"
        className="h-10 w-full rounded-[10px] border border-[#33343a] bg-shell-2 pl-[38px] pr-9 text-[15px] text-[#f2f2ee] outline-none placeholder:text-[#8f8f88] focus:border-brand"
      />
      {q ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            setQ('')
            inputRef.current?.focus()
          }}
          className="absolute right-[7px] top-[7px] grid size-[26px] place-items-center rounded-md text-[#9a9a93] hover:bg-[#2a2b30] hover:text-white"
        >
          <X className="size-4" />
        </button>
      ) : (
        <kbd className="pointer-events-none absolute right-[9px] top-[9px] hidden rounded-[5px] border border-[#3a3b41] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#9a9a93] md:block">
          /
        </kbd>
      )}

      {show && (
        <div
          ref={listRef}
          id="dms-search-list"
          role="listbox"
          className="absolute inset-x-0 top-[46px] z-50 max-h-[70vh] overflow-auto rounded-xl border border-line bg-white p-1.5 text-ink shadow-[0_14px_40px_rgba(0,0,0,.3)]"
        >
          {results.length ? (
            <>
              {results.map((r, i) => (
                <div key={r.key}>
                  {r.type !== results[i - 1]?.type && (
                    <p className="px-2.5 pb-1 pt-2 font-mono text-[10.5px] font-bold uppercase tracking-[.14em] text-muted first:pt-1">
                      {r.type === 'Bag' ? 'Bags & manifests' : r.type === 'Page' ? 'Menu pages' : `${r.type}s`}
                    </p>
                  )}
                  <button
                    id={`dms-sr-${i}`}
                    data-i={i}
                    role="option"
                    aria-selected={i === active}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(r)}
                    className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left ${i === active ? 'bg-panel-2' : ''}`}
                  >
                    <span className={`mt-0.5 shrink-0 whitespace-nowrap rounded-md px-1.5 py-px text-[11.5px] font-bold ${TAG[r.type]}`}>{r.type}</span>
                    <span className="min-w-0">
                      <b className="block truncate text-[14.5px]">
                        <Mark text={r.title} q={q} />
                      </b>
                      <small className="block truncate text-[12.5px] text-muted">
                        <Mark text={r.sub} q={q} />
                      </small>
                    </span>
                  </button>
                </div>
              ))}
              <p className="mt-1 border-t border-line px-2.5 pb-0.5 pt-1.5 text-[11.5px] text-muted">↑ ↓ to move · Enter to open · Esc to close</p>
            </>
          ) : (
            <p className="p-2.5 text-[13.5px] text-muted">
              No match for “{q.trim()}”. Try a full AWB (DZ…), order (OMS-…), phone, PIN, MF/BG bag, LH/FD trip, DRS or hub code.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
