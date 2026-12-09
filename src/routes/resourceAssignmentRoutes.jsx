// Resource Assignment — 4 sub-menus. Screens live in src/pages/OrderToDelivery/ResourceAssignment/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const AssignmentOverview = lazy(() => import('@/pages/OrderToDelivery/ResourceAssignment/AssignmentOverview.jsx'))
const VehicleMatching = lazy(() => import('@/pages/OrderToDelivery/ResourceAssignment/VehicleMatching.jsx'))
const DriverAssignment = lazy(() => import('@/pages/OrderToDelivery/ResourceAssignment/DriverAssignment.jsx'))
const CarrierBooking = lazy(() => import('@/pages/OrderToDelivery/ResourceAssignment/CarrierBooking.jsx'))

const resourceAssignmentRoutes = (
  <Route path="resource-assignment" element={<MenuGate moduleId="resource-assignment" />}>
    <Route index element={<MenuHome />} />
    <Route path="assignment-overview/*" element={<MenuPage slug="assignment-overview" page={AssignmentOverview} />} />
    <Route path="vehicle-matching/*" element={<MenuPage slug="vehicle-matching" page={VehicleMatching} />} />
    <Route path="driver-assignment/*" element={<MenuPage slug="driver-assignment" page={DriverAssignment} />} />
    <Route path="awb-carrier-booking/*" element={<MenuPage slug="awb-carrier-booking" page={CarrierBooking} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default resourceAssignmentRoutes
