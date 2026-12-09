// Control Tower — 9 sub-menus. Screens live in src/pages/Overview/ControlTower/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const NetworkOverview = lazy(() => import('@/pages/Overview/ControlTower/NetworkOverview.jsx'))
const NationalDashboard = lazy(() => import('@/pages/Overview/ControlTower/NationalDashboard.jsx'))
const RegionalDashboard = lazy(() => import('@/pages/Overview/ControlTower/RegionalDashboard.jsx'))
const CityDashboard = lazy(() => import('@/pages/Overview/ControlTower/CityDashboard.jsx'))
const BusinessDashboard = lazy(() => import('@/pages/Overview/ControlTower/BusinessDashboard.jsx'))
const HubDashboard = lazy(() => import('@/pages/Overview/ControlTower/HubDashboard.jsx'))
const WarRoom = lazy(() => import('@/pages/Overview/ControlTower/WarRoom.jsx'))
const AlertCentre = lazy(() => import('@/pages/Overview/ControlTower/AlertCentre.jsx'))
const NotificationsApprovals = lazy(() => import('@/pages/Overview/ControlTower/NotificationsApprovals.jsx'))

const controlTowerRoutes = (
  <Route path="control-tower" element={<MenuGate moduleId="control-tower" />}>
    <Route index element={<MenuHome />} />
    <Route path="network-overview/*" element={<MenuPage slug="network-overview" page={NetworkOverview} />} />
    <Route path="national-dashboard/*" element={<MenuPage slug="national-dashboard" page={NationalDashboard} />} />
    <Route path="regional-dashboard/*" element={<MenuPage slug="regional-dashboard" page={RegionalDashboard} />} />
    <Route path="city-dashboard/*" element={<MenuPage slug="city-dashboard" page={CityDashboard} />} />
    <Route path="business-dashboard/*" element={<MenuPage slug="business-dashboard" page={BusinessDashboard} />} />
    <Route path="hub-dashboard/*" element={<MenuPage slug="hub-dashboard" page={HubDashboard} />} />
    <Route path="operations-war-room/*" element={<MenuPage slug="operations-war-room" page={WarRoom} />} />
    <Route path="alert-centre/*" element={<MenuPage slug="alert-centre" page={AlertCentre} />} />
    <Route path="notifications-and-approvals/*" element={<MenuPage slug="notifications-and-approvals" page={NotificationsApprovals} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default controlTowerRoutes
