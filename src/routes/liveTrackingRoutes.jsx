// Live Tracking — 4 sub-menus. Screens live in src/pages/OrderToDelivery/LiveTracking/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const LiveMap = lazy(() => import('@/pages/OrderToDelivery/LiveTracking/LiveMap.jsx'))
const CrewLocation = lazy(() => import('@/pages/OrderToDelivery/LiveTracking/CrewLocation.jsx'))
const ShipmentTracking = lazy(() => import('@/pages/OrderToDelivery/LiveTracking/ShipmentTracking.jsx'))
const Geofencing = lazy(() => import('@/pages/OrderToDelivery/LiveTracking/Geofencing.jsx'))

const liveTrackingRoutes = (
  <Route path="live-tracking" element={<MenuGate moduleId="live-tracking" />}>
    <Route index element={<MenuHome />} />
    <Route path="live-map/*" element={<MenuPage slug="live-map" page={LiveMap} />} />
    <Route path="crew-location/*" element={<MenuPage slug="crew-location" page={CrewLocation} />} />
    <Route path="shipment-tracking/*" element={<MenuPage slug="shipment-tracking" page={ShipmentTracking} />} />
    <Route path="geofencing/*" element={<MenuPage slug="geofencing" page={Geofencing} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default liveTrackingRoutes
