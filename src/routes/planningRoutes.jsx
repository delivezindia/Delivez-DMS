// Planning — 8 sub-menus. Screens live in src/pages/OrderToDelivery/Planning/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const PlanningHome = lazy(() => import('@/pages/OrderToDelivery/Planning/PlanningHome.jsx'))
const ShipmentPlanner = lazy(() => import('@/pages/OrderToDelivery/Planning/ShipmentPlanner.jsx'))
const PlanningCalendar = lazy(() => import('@/pages/OrderToDelivery/Planning/PlanningCalendar.jsx'))
const ShipmentBuilder = lazy(() => import('@/pages/OrderToDelivery/Planning/ShipmentBuilder.jsx'))
const ShipmentPool = lazy(() => import('@/pages/OrderToDelivery/Planning/ShipmentPool.jsx'))
const PoolingEngine = lazy(() => import('@/pages/OrderToDelivery/Planning/PoolingEngine.jsx'))
const RouteBuilder = lazy(() => import('@/pages/OrderToDelivery/Planning/RouteBuilder.jsx'))
const OptimizationEngine = lazy(() => import('@/pages/OrderToDelivery/Planning/OptimizationEngine.jsx'))

const planningRoutes = (
  <Route path="planning" element={<MenuGate moduleId="planning" />}>
    <Route index element={<MenuHome />} />
    <Route path="planning/*" element={<MenuPage slug="planning" page={PlanningHome} />} />
    <Route path="shipment-planner/*" element={<MenuPage slug="shipment-planner" page={ShipmentPlanner} />} />
    <Route path="calendar/*" element={<MenuPage slug="calendar" page={PlanningCalendar} />} />
    <Route path="shipment-builder/*" element={<MenuPage slug="shipment-builder" page={ShipmentBuilder} />} />
    <Route path="shipment-pool/*" element={<MenuPage slug="shipment-pool" page={ShipmentPool} />} />
    <Route path="pooling-engine/*" element={<MenuPage slug="pooling-engine" page={PoolingEngine} />} />
    <Route path="route-builder/*" element={<MenuPage slug="route-builder" page={RouteBuilder} />} />
    <Route path="optimization-engine/*" element={<MenuPage slug="optimization-engine" page={OptimizationEngine} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default planningRoutes
