// Dark global header (artifact theme): sidebar button, brand, universal search, inbox icons and the scope bar.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Activity, Bell, CircleHelp, CircleUser, ListChecks, PanelLeft, Plus, Settings, SquareCheckBig } from 'lucide-react'
import { useInbox } from '@/hooks/useApprovals.js'
import { systemHealth } from '@/data/integrations.js'
import { useStoreVersion } from '@/data/store.js'
import BrandLogo from '@/components/common/BrandLogo.jsx'
import HeaderSearch from './HeaderSearch.jsx'
import ScopeBar, { ScopeButton } from './ScopeBar.jsx'
import Popover from './Popover.jsx'
import { PANELS } from './HeaderPanels.jsx'

function IconBtn({ id, pop, onPop, label, icon: Icon, count, className = '', children }) {
  const on = pop === id
  return (
    <button
      data-pop-trigger
      onClick={() => onPop(on ? '' : id)}
      aria-label={count ? `${label}, ${count}` : label}
      aria-expanded={on}
      title={label}
      className={`relative grid size-9 shrink-0 place-items-center rounded-lg text-[#e9e9e4] hover:bg-[#24252b] md:size-10 ${on ? 'bg-[#24252b]' : ''} ${className}`}
    >
      <Icon className="size-5" strokeWidth={1.9} />
      {count > 0 && (
        <i className="absolute right-0.5 top-[3px] h-[18px] min-w-[18px] rounded-full bg-accent px-1 font-mono text-[10.5px] font-bold not-italic leading-[18px] text-white">
          {count > 99 ? '99+' : count}
        </i>
      )}
      {children}
    </button>
  )
}

const POP_LABEL = { qc: 'Quick create', health: 'System health', appr: 'Approval inbox', task: 'Task inbox', notif: 'Notifications', help: 'Help centre', set: 'Settings', me: 'User profile' }

export default function Header({ onToggleSidebar, railHidden, drawerOpen }) {
  // rail visible: desktop = not hidden; phone = drawer open
  const railShown = window.innerWidth >= 1024 ? !railHidden : drawerOpen
  const [pop, setPop] = useState('')
  const close = useCallback(() => setPop(''), [])
  const [scopeOpen, setScopeOpen] = useState(false) // filters panel: closed by default
  const closeScope = useCallback(() => setScopeOpen(false), [])
  const { pathname } = useLocation()
  useEffect(() => setScopeOpen(false), [pathname])

  // Live inboxes for the header scope: the same items as Control Tower › Notifications & approvals.
  const inbox = useInbox()
  const approvals = inbox.pending.length
  const tasks = inbox.tasks.reduce((a, t) => a + t.count, 0)
  const unread = inbox.unread
  useStoreVersion()
  const SYSTEM_HEALTH = systemHealth()
  const degraded = SYSTEM_HEALTH.some((h) => h.status !== 'Operational')

  // Sticky bars and popovers under the header follow its real height (it wraps to two rows on phones).
  const bar = useRef(null)
  useEffect(() => {
    const el = bar.current
    if (!el) return
    const set = () => document.documentElement.style.setProperty('--hdr-h', `${el.offsetHeight}px`)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const Panel = PANELS[pop]
  const panelProps = { close, inbox, open: setPop }
  const btn = { pop, onPop: (id) => { setScopeOpen(false); setPop(id) } }

  return (
    <>
      <div ref={bar} className="sticky top-0 z-40 flex text-[#f2f2ee] min-h-[58px] flex-wrap items-center gap-1 gap-y-2 border-b border-shell-line bg-shell px-3 py-2 md:flex-nowrap md:gap-2.5 lg:px-[1.6vw]">
        <button
          onClick={onToggleSidebar}
          aria-controls="dms-sidebar"
          aria-expanded={railShown}
          aria-label="Collapse or expand the sidebar"
          title={window.innerWidth >= 1024 ? (railShown ? 'Collapse sidebar to icons' : 'Expand sidebar') : railShown ? 'Close menu' : 'Open menu'}
          className={`grid size-9 shrink-0 place-items-center rounded-lg text-[#e9e9e4] hover:bg-[#24252b] md:size-10 ${drawerOpen ? 'bg-[#24252b]' : ''} ${railHidden ? 'lg:text-[#8f8f88]' : 'lg:bg-[#24252b]'}`}
        >
          <PanelLeft className="size-5" strokeWidth={1.9} />
        </button>
        <Link to="/control-tower" aria-label="Delivez DMS home" className="shrink-0">
          <BrandLogo dark />
        </Link>

        <HeaderSearch />

        <ScopeButton open={scopeOpen} onToggle={() => { setPop(''); setScopeOpen((o) => !o) }} />

        <div className="ml-auto flex shrink-0 items-center gap-0.5 md:ml-0">
          <IconBtn id="qc" label="Quick create" icon={Plus} className="hidden sm:grid" {...btn} />
          <IconBtn id="health" label="System health" icon={Activity} className="hidden sm:grid" {...btn}>
            <i className={`absolute right-2 top-2 size-2 rounded-full ${degraded ? 'bg-[#f5b301]' : 'bg-[#3ddc84]'}`} />
          </IconBtn>
          <IconBtn id="appr" label="Approval inbox" icon={SquareCheckBig} count={approvals} {...btn} />
          <IconBtn id="task" label="Task inbox" icon={ListChecks} count={tasks} {...btn} />
          <IconBtn id="notif" label="Notifications" icon={Bell} count={unread} {...btn} />
          <IconBtn id="help" label="Help centre" icon={CircleHelp} className="hidden lg:grid" {...btn} />
          <IconBtn id="set" label="Settings" icon={Settings} className="hidden lg:grid" {...btn} />
          <IconBtn id="me" label="User profile" icon={CircleUser} {...btn} />
        </div>
        {scopeOpen && <ScopeBar onClose={closeScope} />}
      </div>

      {Panel && (
        <Popover key={pop} label={POP_LABEL[pop]} onClose={close}>
          <Panel {...panelProps} />
        </Popover>
      )}
    </>
  )
}
