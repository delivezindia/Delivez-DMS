// POD & Compliance — 5 sub-menus. Screens live in src/pages/OrderToDelivery/PodCompliance/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const PodConfig = lazy(() => import('@/pages/OrderToDelivery/PodCompliance/PodConfig.jsx'))
const Otp = lazy(() => import('@/pages/OrderToDelivery/PodCompliance/Otp.jsx'))
const Signatures = lazy(() => import('@/pages/OrderToDelivery/PodCompliance/Signatures.jsx'))
const Photographs = lazy(() => import('@/pages/OrderToDelivery/PodCompliance/Photographs.jsx'))
const ChainOfCustody = lazy(() => import('@/pages/OrderToDelivery/PodCompliance/ChainOfCustody.jsx'))

const podComplianceRoutes = (
  <Route path="pod-compliance" element={<MenuGate moduleId="pod-compliance" />}>
    <Route index element={<MenuHome />} />
    <Route path="pod-configuration/*" element={<MenuPage slug="pod-configuration" page={PodConfig} />} />
    <Route path="otp/*" element={<MenuPage slug="otp" page={Otp} />} />
    <Route path="signatures/*" element={<MenuPage slug="signatures" page={Signatures} />} />
    <Route path="photographs/*" element={<MenuPage slug="photographs" page={Photographs} />} />
    <Route path="chain-of-custody/*" element={<MenuPage slug="chain-of-custody" page={ChainOfCustody} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default podComplianceRoutes
