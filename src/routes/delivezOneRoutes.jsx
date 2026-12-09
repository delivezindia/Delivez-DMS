// Delivez One — 1 sub-menus. Screens live in src/pages/BusinessServices/DelivezOne/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const PersonalDelivery = lazy(() => import('@/pages/BusinessServices/DelivezOne/PersonalDelivery.jsx'))

const delivezOneRoutes = (
  <Route path="delivez-one" element={<MenuGate moduleId="delivez-one" />}>
    <Route index element={<MenuHome />} />
    <Route path="personal-delivery/*" element={<MenuPage slug="personal-delivery" page={PersonalDelivery} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default delivezOneRoutes
