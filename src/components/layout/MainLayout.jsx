// Panel shell (artifact theme): dark header on top, black module rail on the left, page content on the right.
// The header's sidebar button collapses the rail to icons on desktop (remembered) and opens it as a drawer on phones.
import { useCallback, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Header from './Header.jsx'
import Navigation from '@/components/sidebar/Navigation.jsx'
import OfflineBanner from './OfflineBanner.jsx'
import { ToastProvider } from '@/components/ui/Toast.jsx'
import { ShipmentDrawerProvider } from '@/components/shipment/ShipmentDrawer.jsx'

const HIDDEN_KEY = 'dms_rail_hidden'

// Same breakpoint as Tailwind's lg: rail beside the page from 1024px, drawer below it.
const isDesktop = () => window.innerWidth >= 1024

export default function MainLayout() {
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDDEN_KEY) === '1')
  const [mobileOpen, setMobileOpen] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => localStorage.setItem(HIDDEN_KEY, hidden ? '1' : '0'), [hidden])
  useEffect(() => {
    setMobileOpen(false)
    window.scrollTo(0, 0)
  }, [pathname])

  // Drawer: Escape closes it, the page behind does not scroll, and it closes when the screen becomes desktop-wide.
  useEffect(() => {
    if (!mobileOpen) return
    const key = (e) => e.key === 'Escape' && setMobileOpen(false)
    const wide = () => isDesktop() && setMobileOpen(false)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', key)
    window.addEventListener('resize', wide)
    return () => {
      document.body.style.overflow = prev
      document.removeEventListener('keydown', key)
      window.removeEventListener('resize', wide)
    }
  }, [mobileOpen])

  const toggle = useCallback(() => (isDesktop() ? setHidden((h) => !h) : setMobileOpen((o) => !o)), [])
  const closeMobile = useCallback(() => setMobileOpen(false), [])

  return (
    <ToastProvider>
    <ShipmentDrawerProvider>
    <div className="min-h-screen">
      <Header onToggleSidebar={toggle} railHidden={hidden} drawerOpen={mobileOpen} />
      <div className="flex">
        <Navigation hidden={hidden} mobileOpen={mobileOpen} onCloseMobile={closeMobile} />
        <main className="min-w-0 flex-1 px-4 pb-[70px] pt-[22px] lg:px-[2.4vw]">
          <Outlet />
        </main>
      </div>
      <OfflineBanner />
    </div>
    </ShipmentDrawerProvider>
    </ToastProvider>
  )
}
