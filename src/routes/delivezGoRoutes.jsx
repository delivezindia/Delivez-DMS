// Delivez Go — 9 sub-menus. Screens live in src/pages/BusinessServices/DelivezGo/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const GoDashboard = lazy(() => import('@/pages/BusinessServices/DelivezGo/GoDashboard.jsx'))
const BookingDetails = lazy(() => import('@/pages/BusinessServices/DelivezGo/BookingDetails.jsx'))
const DriverAllocation = lazy(() => import('@/pages/BusinessServices/DelivezGo/DriverAllocation.jsx'))
const VehicleMatching = lazy(() => import('@/pages/BusinessServices/DelivezGo/VehicleMatching.jsx'))
const TripManagement = lazy(() => import('@/pages/BusinessServices/DelivezGo/TripManagement.jsx'))
const WaitingMonitor = lazy(() => import('@/pages/BusinessServices/DelivezGo/WaitingMonitor.jsx'))
const AdditionalCharges = lazy(() => import('@/pages/BusinessServices/DelivezGo/AdditionalCharges.jsx'))
const TripVerification = lazy(() => import('@/pages/BusinessServices/DelivezGo/TripVerification.jsx'))
const TripClosure = lazy(() => import('@/pages/BusinessServices/DelivezGo/TripClosure.jsx'))

const delivezGoRoutes = (
  <Route path="delivez-go" element={<MenuGate moduleId="delivez-go" />}>
    <Route index element={<MenuHome />} />
    <Route path="booking-dashboard/*" element={<MenuPage slug="booking-dashboard" page={GoDashboard} />} />
    <Route path="booking-details/*" element={<MenuPage slug="booking-details" page={BookingDetails} />} />
    <Route path="driver-allocation/*" element={<MenuPage slug="driver-allocation" page={DriverAllocation} />} />
    <Route path="vehicle-matching/*" element={<MenuPage slug="vehicle-matching" page={VehicleMatching} />} />
    <Route path="trip-management/*" element={<MenuPage slug="trip-management" page={TripManagement} />} />
    <Route path="waiting-time-monitor/*" element={<MenuPage slug="waiting-time-monitor" page={WaitingMonitor} />} />
    <Route path="additional-charges/*" element={<MenuPage slug="additional-charges" page={AdditionalCharges} />} />
    <Route path="trip-verification/*" element={<MenuPage slug="trip-verification" page={TripVerification} />} />
    <Route path="trip-closure/*" element={<MenuPage slug="trip-closure" page={TripClosure} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default delivezGoRoutes
