// Pickup Management — 8 sub-menus. Screens live in src/pages/OrderToDelivery/PickupManagement/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const PickupDashboard = lazy(() => import('@/pages/OrderToDelivery/PickupManagement/PickupDashboard.jsx'))
const PickupRequests = lazy(() => import('@/pages/OrderToDelivery/PickupManagement/PickupRequests.jsx'))
const ScheduledPickups = lazy(() => import('@/pages/OrderToDelivery/PickupManagement/ScheduledPickups.jsx'))
const BulkPickup = lazy(() => import('@/pages/OrderToDelivery/PickupManagement/BulkPickup.jsx'))
const PickupVerification = lazy(() => import('@/pages/OrderToDelivery/PickupManagement/PickupVerification.jsx'))
const FailedPickups = lazy(() => import('@/pages/OrderToDelivery/PickupManagement/FailedPickups.jsx'))
const MerchantReadiness = lazy(() => import('@/pages/OrderToDelivery/PickupManagement/MerchantReadiness.jsx'))
const FirstMileCollection = lazy(() => import('@/pages/OrderToDelivery/PickupManagement/FirstMileCollection.jsx'))

const pickupManagementRoutes = (
  <Route path="pickup-management" element={<MenuGate moduleId="pickup-management" />}>
    <Route index element={<MenuHome />} />
    <Route path="pickup-dashboard/*" element={<MenuPage slug="pickup-dashboard" page={PickupDashboard} />} />
    <Route path="pickup-requests/*" element={<MenuPage slug="pickup-requests" page={PickupRequests} />} />
    <Route path="scheduled-pickups/*" element={<MenuPage slug="scheduled-pickups" page={ScheduledPickups} />} />
    <Route path="bulk-pickup/*" element={<MenuPage slug="bulk-pickup" page={BulkPickup} />} />
    <Route path="pickup-verification/*" element={<MenuPage slug="pickup-verification" page={PickupVerification} />} />
    <Route path="failed-pickups/*" element={<MenuPage slug="failed-pickups" page={FailedPickups} />} />
    <Route path="merchant-readiness/*" element={<MenuPage slug="merchant-readiness" page={MerchantReadiness} />} />
    <Route path="first-mile-collection/*" element={<MenuPage slug="first-mile-collection" page={FirstMileCollection} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default pickupManagementRoutes
