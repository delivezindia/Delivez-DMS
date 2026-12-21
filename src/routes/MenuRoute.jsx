// Building blocks shared by every menu route file (routes/*Routes.jsx).
//   <MenuGate moduleId>  – parent route of one menu: blocks roles without access, opens the
//                          first sub-menu by default and lazy-loads the screens.
//   <MenuPage slug page> – one sub-menu screen; passes mod / sub / readOnly to the page.
import { Suspense, useEffect } from 'react'
import { Navigate, Outlet, useLocation, useOutletContext, useParams } from 'react-router-dom'
import { ShieldOff } from 'lucide-react'
import { getModule } from '@/config/modules.js'
import { permOf } from '@/config/permissions.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { audit } from '@/data/security.js'
import { useStoreVersion } from '@/data/store.js'
import Loader from '@/components/common/Loader.jsx'
import ModulePlaceholder from '@/components/common/ModulePlaceholder.jsx'
import ErrorBoundary from '@/components/common/ErrorBoundary.jsx'
import NotFound from '@/pages/NotFound.jsx'

export function MenuGate({ moduleId }) {
  const { user } = useAuth()
  const { pathname } = useLocation()
  useStoreVersion()
  const mod = getModule(moduleId)
  const access = permOf(user?.role, moduleId)
  // A role without access that opens the menu (e.g. by URL) is recorded for Security › Access monitoring.
  useEffect(() => {
    if (access === 'none') audit(user?.name, `Opened ${mod.name}`, moduleId, mod.name, 'Denied')
  }, [access, moduleId, mod.name, user?.name])

  if (access === 'none')
    return (
      <div className="flex flex-col items-center py-28 text-center">
        <ShieldOff className="size-10 text-[#c9c8bf]" />
        <p className="mt-3 font-semibold">You do not have access to {mod.name}</p>
        <p className="mt-1 text-sm text-muted">Ask an administrator if you need it.</p>
      </div>
    )

  return (
    <ErrorBoundary key={pathname}>
      <Suspense fallback={<Loader />}>
        <Outlet context={{ mod, readOnly: access === 'view' }} />
      </Suspense>
    </ErrorBoundary>
  )
}

/** Redirect from the menu root (/delivery-management) to its first sub-menu. */
export function MenuHome() {
  const { mod } = useOutletContext()
  return <Navigate to={mod.subs[0].slug} replace />
}

// depth: path segments the screen itself handles below its slug (1 for list/:id screens, else 0).
export function MenuPage({ slug, page: Page, props, depth = 0 }) {
  const { mod, readOnly } = useOutletContext()
  const rest = useParams()['*'] ?? ''
  const sub = mod.subs.find((s) => s.slug === slug)
  if (rest.split('/').filter(Boolean).length > depth) return <NotFound />
  if (!Page) return <ModulePlaceholder mod={mod} sub={sub} readOnly={readOnly} />
  // key: screens that share one component (e.g. service or stage pages) start fresh on each sub-menu
  return <Page key={slug} mod={mod} sub={sub} readOnly={readOnly} {...props} />
}
