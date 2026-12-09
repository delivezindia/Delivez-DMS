// Network Planning — 6 sub-menus. Screens live in src/pages/OrderToDelivery/NetworkPlanning/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const Serviceability = lazy(() => import('@/pages/OrderToDelivery/NetworkPlanning/Serviceability.jsx'))
const CapacityPlanning = lazy(() => import('@/pages/OrderToDelivery/NetworkPlanning/CapacityPlanning.jsx'))
const DeliveryPromise = lazy(() => import('@/pages/OrderToDelivery/NetworkPlanning/DeliveryPromise.jsx'))
const DemandForecasting = lazy(() => import('@/pages/OrderToDelivery/NetworkPlanning/DemandForecasting.jsx'))
const OrderOrchestration = lazy(() => import('@/pages/OrderToDelivery/NetworkPlanning/OrderOrchestration.jsx'))
const NetworkPlanning = lazy(() => import('@/pages/OrderToDelivery/NetworkPlanning/NetworkPlanning.jsx'))

const networkPlanningRoutes = (
  <Route path="network-planning" element={<MenuGate moduleId="network-planning" />}>
    <Route index element={<MenuHome />} />
    <Route path="serviceability/*" element={<MenuPage slug="serviceability" page={Serviceability} />} />
    <Route path="capacity-planning/*" element={<MenuPage slug="capacity-planning" page={CapacityPlanning} />} />
    <Route path="delivery-promise/*" element={<MenuPage slug="delivery-promise" page={DeliveryPromise} />} />
    <Route path="demand-forecasting/*" element={<MenuPage slug="demand-forecasting" page={DemandForecasting} />} />
    <Route path="order-orchestration/*" element={<MenuPage slug="order-orchestration" page={OrderOrchestration} />} />
    <Route path="network-planning/*" element={<MenuPage slug="network-planning" page={NetworkPlanning} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default networkPlanningRoutes
