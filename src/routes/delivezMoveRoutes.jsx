// Delivez Move — 11 sub-menus. Screens live in src/pages/BusinessServices/DelivezMove/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const MoveBoard = lazy(() => import('@/pages/BusinessServices/DelivezMove/MoveBoard.jsx'))
const StagePage = lazy(() => import('@/pages/BusinessServices/DelivezMove/components/StagePage.jsx'))

const delivezMoveRoutes = (
  <Route path="delivez-move" element={<MenuGate moduleId="delivez-move" />}>
    <Route index element={<MenuHome />} />
    <Route path="move-board/*" element={<MenuPage slug="move-board" page={MoveBoard} />} />
    <Route path="site-survey/*" element={<MenuPage slug="site-survey" page={StagePage} props={{ st: 'survey' }} />} />
    <Route path="moving-inventory/*" element={<MenuPage slug="moving-inventory" page={StagePage} props={{ st: 'inv' }} />} />
    <Route path="packing-planner/*" element={<MenuPage slug="packing-planner" page={StagePage} props={{ st: 'pack' }} />} />
    <Route path="labour-planning/*" element={<MenuPage slug="labour-planning" page={StagePage} props={{ st: 'labour' }} />} />
    <Route path="vehicle-planning/*" element={<MenuPage slug="vehicle-planning" page={StagePage} props={{ st: 'veh' }} />} />
    <Route path="loading-checklist/*" element={<MenuPage slug="loading-checklist" page={StagePage} props={{ st: 'load' }} />} />
    <Route path="transit/*" element={<MenuPage slug="transit" page={StagePage} props={{ st: 'transit' }} />} />
    <Route path="unloading/*" element={<MenuPage slug="unloading" page={StagePage} props={{ st: 'unload' }} />} />
    <Route path="installation/*" element={<MenuPage slug="installation" page={StagePage} props={{ st: 'inst' }} />} />
    <Route path="relocation-closure/*" element={<MenuPage slug="relocation-closure" page={StagePage} props={{ st: 'close' }} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default delivezMoveRoutes
