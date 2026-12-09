// Routing Engine — 10 sub-menus. Screens live in src/pages/OrderToDelivery/RoutingEngine/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const RuleStudio = lazy(() => import('@/pages/OrderToDelivery/RoutingEngine/RuleStudio.jsx'))
const RunSheetRoutes = lazy(() => import('@/pages/OrderToDelivery/RoutingEngine/RunSheetRoutes.jsx'))
const RunSheetOptimiser = lazy(() => import('@/pages/OrderToDelivery/RoutingEngine/RunSheetOptimiser.jsx'))
const DynamicRouting = lazy(() => import('@/pages/OrderToDelivery/RoutingEngine/DynamicRouting.jsx'))
const HubRouting = lazy(() => import('@/pages/OrderToDelivery/RoutingEngine/HubRouting.jsx'))
const RouteTemplates = lazy(() => import('@/pages/OrderToDelivery/RoutingEngine/RouteTemplates.jsx'))
const RouteDeviation = lazy(() => import('@/pages/OrderToDelivery/RoutingEngine/RouteDeviation.jsx'))
const Simulation = lazy(() => import('@/pages/OrderToDelivery/RoutingEngine/Simulation.jsx'))
const RuleVersioning = lazy(() => import('@/pages/OrderToDelivery/RoutingEngine/RuleVersioning.jsx'))
const MultiStop = lazy(() => import('@/pages/OrderToDelivery/RoutingEngine/MultiStop.jsx'))

const routingEngineRoutes = (
  <Route path="routing-engine" element={<MenuGate moduleId="routing-engine" />}>
    <Route index element={<MenuHome />} />
    <Route path="routing-rule-studio/*" element={<MenuPage slug="routing-rule-studio" page={RuleStudio} />} />
    <Route path="run-sheet-routes/*" element={<MenuPage slug="run-sheet-routes" page={RunSheetRoutes} />} />
    <Route path="run-sheet-optimiser/*" element={<MenuPage slug="run-sheet-optimiser" page={RunSheetOptimiser} />} />
    <Route path="dynamic-routing/*" element={<MenuPage slug="dynamic-routing" page={DynamicRouting} />} />
    <Route path="hub-routing/*" element={<MenuPage slug="hub-routing" page={HubRouting} />} />
    <Route path="route-templates/*" element={<MenuPage slug="route-templates" page={RouteTemplates} />} />
    <Route path="route-deviation/*" element={<MenuPage slug="route-deviation" page={RouteDeviation} />} />
    <Route path="simulation/*" element={<MenuPage slug="simulation" page={Simulation} />} />
    <Route path="rule-versioning/*" element={<MenuPage slug="rule-versioning" page={RuleVersioning} />} />
    <Route path="multi-stop-delivery/*" element={<MenuPage slug="multi-stop-delivery" page={MultiStop} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default routingEngineRoutes
