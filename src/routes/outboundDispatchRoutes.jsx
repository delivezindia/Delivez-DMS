// Outbound Dispatch — 6 sub-menus. Screens live in src/pages/OrderToDelivery/OutboundDispatch/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const OutboundOverview = lazy(() => import('@/pages/OrderToDelivery/OutboundDispatch/OutboundOverview.jsx'))
const DispatchPlanning = lazy(() => import('@/pages/OrderToDelivery/OutboundDispatch/DispatchPlanning.jsx'))
const BagManagement = lazy(() => import('@/pages/OrderToDelivery/OutboundDispatch/BagManagement.jsx'))
const LoadManagement = lazy(() => import('@/pages/OrderToDelivery/OutboundDispatch/LoadManagement.jsx'))
const DispatchReadiness = lazy(() => import('@/pages/OrderToDelivery/OutboundDispatch/DispatchReadiness.jsx'))
const DispatchExecution = lazy(() => import('@/pages/OrderToDelivery/OutboundDispatch/DispatchExecution.jsx'))

const outboundDispatchRoutes = (
  <Route path="outbound-dispatch" element={<MenuGate moduleId="outbound-dispatch" />}>
    <Route index element={<MenuHome />} />
    <Route path="outbound-overview/*" element={<MenuPage slug="outbound-overview" page={OutboundOverview} />} />
    <Route path="dispatch-planning/*" element={<MenuPage slug="dispatch-planning" page={DispatchPlanning} />} />
    <Route path="bag-management/*" element={<MenuPage slug="bag-management" page={BagManagement} />} />
    <Route path="load-management/*" element={<MenuPage slug="load-management" page={LoadManagement} />} />
    <Route path="dispatch-readiness/*" element={<MenuPage slug="dispatch-readiness" page={DispatchReadiness} />} />
    <Route path="dispatch-execution/*" element={<MenuPage slug="dispatch-execution" page={DispatchExecution} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default outboundDispatchRoutes
