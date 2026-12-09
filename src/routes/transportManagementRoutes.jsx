// Transport Management — 21 sub-menus. Screens live in src/pages/OrderToDelivery/TransportManagement/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const TransportOverview = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/TransportOverview.jsx'))
const FirstMile = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/FirstMile.jsx'))
const MiddleMile = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/MiddleMile.jsx'))
const LineHaulOps = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/LineHaulOps.jsx'))
const LineHaulTrips = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/LineHaulTrips.jsx'))
const LastMile = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/LastMile.jsx'))
const TripCreation = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/TripCreation.jsx'))
const TripManagement = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/TripManagement.jsx'))
const TripMonitoring = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/TripMonitoring.jsx'))
const LoadPlanning = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/LoadPlanning.jsx'))
const LoadSimulator = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/LoadSimulator.jsx'))
const Backhaul = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/Backhaul.jsx'))
const MilkRun = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/MilkRun.jsx'))
const TransportDocs = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/TransportDocs.jsx'))
const TripClosure = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/TripClosure.jsx'))
const TripExpenses = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/TripExpenses.jsx'))
const TransportScheduling = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/TransportScheduling.jsx'))
const DriverRelay = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/DriverRelay.jsx'))
const FreightConsolidation = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/FreightConsolidation.jsx'))
const EmptyKm = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/EmptyKm.jsx'))
const MultiModal = lazy(() => import('@/pages/OrderToDelivery/TransportManagement/MultiModal.jsx'))

const transportManagementRoutes = (
  <Route path="transport-management" element={<MenuGate moduleId="transport-management" />}>
    <Route index element={<MenuHome />} />
    <Route path="transport-overview/*" element={<MenuPage slug="transport-overview" page={TransportOverview} />} />
    <Route path="first-mile-operations/*" element={<MenuPage slug="first-mile-operations" page={FirstMile} />} />
    <Route path="middle-mile-operations/*" element={<MenuPage slug="middle-mile-operations" page={MiddleMile} />} />
    <Route path="line-haul-operations/*" element={<MenuPage slug="line-haul-operations" page={LineHaulOps} />} />
    <Route path="line-haul-and-feeder-trips/*" element={<MenuPage slug="line-haul-and-feeder-trips" page={LineHaulTrips} />} />
    <Route path="last-mile-operations/*" element={<MenuPage slug="last-mile-operations" page={LastMile} />} />
    <Route path="trip-creation/*" element={<MenuPage slug="trip-creation" page={TripCreation} />} />
    <Route path="trip-management/*" element={<MenuPage slug="trip-management" page={TripManagement} />} />
    <Route path="trip-monitoring/*" element={<MenuPage slug="trip-monitoring" page={TripMonitoring} />} />
    <Route path="load-planning/*" element={<MenuPage slug="load-planning" page={LoadPlanning} />} />
    <Route path="vehicle-load-simulator/*" element={<MenuPage slug="vehicle-load-simulator" page={LoadSimulator} />} />
    <Route path="backhaul/*" element={<MenuPage slug="backhaul" page={Backhaul} />} />
    <Route path="milk-run-planning/*" element={<MenuPage slug="milk-run-planning" page={MilkRun} />} />
    <Route path="transport-documentation/*" element={<MenuPage slug="transport-documentation" page={TransportDocs} />} />
    <Route path="trip-closure/*" element={<MenuPage slug="trip-closure" page={TripClosure} />} />
    <Route path="trip-expenses/*" element={<MenuPage slug="trip-expenses" page={TripExpenses} />} />
    <Route path="transport-scheduling/*" element={<MenuPage slug="transport-scheduling" page={TransportScheduling} />} />
    <Route path="driver-relay/*" element={<MenuPage slug="driver-relay" page={DriverRelay} />} />
    <Route path="freight-consolidation/*" element={<MenuPage slug="freight-consolidation" page={FreightConsolidation} />} />
    <Route path="empty-km-reduction/*" element={<MenuPage slug="empty-km-reduction" page={EmptyKm} />} />
    <Route path="multi-modal/*" element={<MenuPage slug="multi-modal" page={MultiModal} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default transportManagementRoutes
