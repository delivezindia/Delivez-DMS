// Master Data — 2 sub-menus. Screens live in src/pages/System/MasterData/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const MasterOverview = lazy(() => import('@/pages/System/MasterData/MasterOverview.jsx'))
const MasterRecords = lazy(() => import('@/pages/System/MasterData/MasterRecords.jsx'))

const masterDataRoutes = (
  <Route path="master-data" element={<MenuGate moduleId="master-data" />}>
    <Route index element={<MenuHome />} />
    <Route path="master-data-overview/*" element={<MenuPage slug="master-data-overview" page={MasterOverview} />} />
    <Route path="master-records/*" element={<MenuPage slug="master-records" page={MasterRecords} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default masterDataRoutes
