// Black module rail: group headings → collapsible modules → sub-menus.
// Desktop: sticky under the header. The header's sidebar button collapses it to a 68px icon rail
// (choice remembered); hovering or focusing an icon opens that menu's sub-menus beside it.
// Mobile (<1024px): slide-in drawer opened by the same button; closes on backdrop, ✕, Escape or a link.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { ChevronRight, X } from 'lucide-react'
import { MENU_GROUPS, findLocation } from '@/config/modules.js'
import { permOf } from '@/config/permissions.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { useStoreVersion } from '@/data/store.js'
import { useMenuCount } from '@/data/menuCounts.js'

const OPEN_KEY = 'dms_mopen'
const readOpen = () => {
  try {
    return new Set(JSON.parse(localStorage.getItem(OPEN_KEY)) ?? [])
  } catch {
    return new Set()
  }
}

const Count = ({ n, dark }) => (
  <i className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[11px] font-bold not-italic ${dark ? 'bg-ink text-white' : 'bg-[#2c2c2c] text-white'}`}>
    {n}
  </i>
)

/** Collapsed desktop rail: one icon per menu; hover / focus shows its sub-menus in a flyout. */
function RailIcons({ groups, activeId, activeSlug }) {
  const [fly, setFly] = useState(null) // { m, top }
  const menuCount = useMenuCount()
  const timer = useRef(0)
  const show = (m, el) => {
    clearTimeout(timer.current)
    const r = el.getBoundingClientRect()
    const h = 52 + m.subs.length * 36
    setFly({ m, top: Math.max(66, Math.min(r.top, window.innerHeight - h - 12)) })
  }
  const hide = () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setFly(null), 140)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (!fly) return
    const key = (e) => e.key === 'Escape' && setFly(null)
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [fly])

  return (
    <div className="hidden flex-col items-center gap-1 lg:flex">
      {groups.map((g, gi) => (
        <div key={g.id} className="flex w-full flex-col items-center gap-1">
          {gi > 0 && <div className="my-1.5 h-px w-8 bg-[#2c2c2c]" />}
          {g.modules.map((m) => {
            const Icon = m.icon
            const on = m.id === activeId
            const total = m.subs.reduce((a, s) => a + menuCount(s.path), 0)
            return (
              <Link
                key={m.id}
                to={on ? m.subs.find((s) => s.slug === activeSlug)?.path ?? m.subs[0].path : m.subs[0].path}
                aria-label={m.name}
                aria-current={on ? 'page' : undefined}
                data-active={on}
                onMouseEnter={(e) => show(m, e.currentTarget)}
                onMouseLeave={hide}
                onFocus={(e) => show(m, e.currentTarget)}
                onBlur={hide}
                onClick={() => setFly(null)}
                className={`relative grid size-11 place-items-center rounded-lg ${on ? 'bg-brand text-ink' : 'text-[#e6e6e0] hover:bg-[#232326]'} ${fly?.m.id === m.id && !on ? 'bg-[#232326]' : ''}`}
              >
                <Icon className="size-5" strokeWidth={1.8} />
                {total > 0 && <i className={`absolute right-1.5 top-1.5 size-2 rounded-full ${on ? 'bg-ink' : 'bg-brand'}`} />}
              </Link>
            )
          })}
        </div>
      ))}

      {/* portal: the rail's transform would otherwise clip a fixed flyout */}
      {fly && createPortal(
        <div
          role="menu"
          aria-label={fly.m.name}
          onMouseEnter={() => clearTimeout(timer.current)}
          onMouseLeave={hide}
          style={{ top: fly.top }}
          className="fixed left-[74px] z-[85] max-h-[calc(100vh-78px)] w-64 overflow-y-auto rounded-lg border border-[#2c2c2c] bg-rail p-2 text-[#eee] shadow-[8px_10px_30px_rgba(0,0,0,.45)]"
        >
          <div className={`px-2.5 pb-1.5 pt-1 text-[14.5px] font-semibold ${fly.m.id === activeId ? 'text-brand' : 'text-[#e6e6e0]'}`}>{fly.m.name}</div>
          {fly.m.subs.map((s) => {
            const on = fly.m.id === activeId && s.slug === activeSlug
            const n = menuCount(s.path)
            return (
              <NavLink
                key={s.slug}
                to={s.path}
                role="menuitem"
                onClick={() => setFly(null)}
                onFocus={() => clearTimeout(timer.current)}
                onBlur={hide}
                aria-current={on ? 'page' : undefined}
                className={`flex min-h-9 items-center justify-between gap-2 rounded-lg px-2.5 py-[7px] text-sm ${on ? 'bg-brand font-bold text-ink' : 'font-medium text-[#bdbdb6] hover:bg-[#222]'}`}
              >
                <span className="min-w-0 flex-1 truncate" title={s.name}>{s.name}</span>
                {n > 0 && <Count n={n} dark={on} />}
              </NavLink>
            )
          })}
        </div>,
        document.body,
      )}
    </div>
  )
}

export default function Navigation({ hidden: collapsed, mobileOpen, onCloseMobile }) {
  const { pathname } = useLocation()
  const { user } = useAuth()
  useStoreVersion() // permission overrides from Administration › Permissions
  const menuCount = useMenuCount() // sidebar badges (some follow the header scope)
  const { mod: activeMod, sub: activeSub } = findLocation(pathname)
  const [opened, setOpened] = useState(readOpen) // saved on this device
  const [closed, setClosed] = useState(() => new Set()) // collapsed this session
  const navRef = useRef(null)
  const groups = MENU_GROUPS.map((g) => ({ ...g, modules: g.modules.filter((m) => permOf(user?.role, m.id) !== 'none') })).filter((g) => g.modules.length)
  // Bring the open module into view, e.g. after opening a page lower in the menu by link or URL.
  // Runs again when the rail expands or the drawer opens: the full list is hidden while collapsed.
  useEffect(() => {
    const nav = navRef.current
    if (!nav || (collapsed && window.innerWidth >= 1024)) return
    const el = nav.querySelector('[data-active="true"] [aria-current="page"]') ?? nav.querySelector('[data-active="true"]')
    if (!el) return
    const n = nav.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    // scroll only the sidebar (scrollIntoView would also move the page)
    if (r.top < n.top + 40 || r.bottom > n.bottom - 12) nav.scrollTop += r.top - n.top - n.height / 3
  }, [activeMod?.id, activeSub?.slug, collapsed, mobileOpen])

  const toggle = (id, isOpen) => {
    const o = new Set(opened)
    const c = new Set(closed)
    if (isOpen) {
      o.delete(id)
      c.add(id)
    } else {
      o.add(id)
      c.delete(id)
    }
    setOpened(o)
    setClosed(c)
    localStorage.setItem(OPEN_KEY, JSON.stringify([...o]))
  }

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-[79] bg-black/45 lg:hidden" onClick={onCloseMobile} aria-hidden="true" />}

      <nav
        ref={navRef}
        id="dms-sidebar"
        aria-label="Modules"
        className={`fixed inset-y-0 left-0 z-80 w-[min(320px,88vw)] overflow-y-auto bg-rail px-2 py-3 text-[#eee] shadow-[8px_0_30px_rgba(0,0,0,.4)] transition-[transform,visibility] duration-200 scroll-dark scroll-thin lg:sticky lg:top-[58px] lg:z-20 lg:h-[calc(100vh-58px)] lg:shrink-0 ${collapsed ? 'lg:w-[68px] lg:[scrollbar-width:none]' : 'lg:w-[288px]'} lg:translate-x-0 lg:py-2.5 lg:shadow-none ${
          mobileOpen ? 'visible translate-x-0' : '-translate-x-[105%] max-lg:invisible'
        }`}
      >
        <div className="sticky -top-3 z-10 -mx-2 -mt-3 mb-1 flex items-center justify-between bg-rail px-4 py-2 lg:hidden">
          <span className="font-display text-[22px] font-extrabold italic tracking-wide text-brand">DELIVEZ</span>
          <button onClick={onCloseMobile} aria-label="Close sidebar" className="grid size-10 place-items-center rounded-lg text-[#e9e9e4] hover:bg-[#232326]">
            <X className="size-5" />
          </button>
        </div>
        {collapsed && <RailIcons groups={groups} activeId={activeMod?.id} activeSlug={activeSub?.slug} />}
        <div className={collapsed ? 'lg:hidden' : ''}>
        {groups.map((group, gi) => {
          const mods = group.modules
          return (
            <div key={group.id}>
              <div className={`px-3.5 pb-1.5 text-[11px] font-bold uppercase tracking-[.08em] text-[#8a8a84] ${gi ? 'pt-4' : 'pt-1.5'}`}>
                {group.name}
              </div>

              {mods.map((m) => {
                const active = m.id === activeMod?.id
                const isOpen = (opened.has(m.id) || active) && !closed.has(m.id)
                const total = m.subs.reduce((a, s) => a + menuCount(s.path), 0)
                const Icon = m.icon
                return (
                  <div key={m.id} data-active={active} className={`mb-0.5 rounded-lg ${active ? 'bg-[#1b1b1d]' : ''}`}>
                    <button
                      onClick={() => toggle(m.id, isOpen)}
                      aria-expanded={isOpen}
                      className={`flex min-h-[42px] w-full items-center gap-2 rounded-[9px] px-2.5 py-2 text-left text-[14.5px] font-semibold hover:bg-[#232326] ${
                        active ? 'text-brand' : 'text-[#e6e6e0]'
                      }`}
                    >
                      <Icon className="size-[19px] shrink-0" strokeWidth={1.8} />
                      <span className="min-w-0 flex-1 truncate" title={m.name}>{m.name}</span>
                      {!isOpen && total > 0 && <Count n={total} />}
                      <ChevronRight className={`size-4 shrink-0 opacity-70 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                    </button>

                    {isOpen && (
                      <div className="flex flex-col gap-px pb-2 pl-[29px]">
                        {m.subs.map((s) => {
                          const on = active && s.slug === activeSub?.slug
                          const n = menuCount(s.path)
                          return (
                            <NavLink
                              key={s.slug}
                              to={s.path}
                              onClick={onCloseMobile}
                              aria-current={on ? 'page' : undefined}
                              className={`flex min-h-9 items-center justify-between gap-2 rounded-r-lg border-l-[1.5px] px-2.5 py-[7px] text-sm ${
                                on ? 'border-brand bg-brand font-bold text-ink' : 'border-[#333] font-medium text-[#bdbdb6] hover:bg-[#222]'
                              }`}
                            >
                              <span className="min-w-0 flex-1 truncate" title={s.name}>{s.name}</span>
                              {n > 0 && <Count n={n} dark={on} />}
                            </NavLink>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )
        })}
        </div>
      </nav>
    </>
  )
}
