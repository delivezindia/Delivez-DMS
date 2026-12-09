// Delivez Local — 7 sub-menus. Screens live in src/pages/BusinessServices/DelivezLocal/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const PickupBoard = lazy(() => import('@/pages/BusinessServices/DelivezLocal/PickupBoard.jsx'))
const B2BBoard = lazy(() => import('@/pages/BusinessServices/DelivezLocal/B2BBoard.jsx'))
const BulkDispatch = lazy(() => import('@/pages/BusinessServices/DelivezLocal/BulkDispatch.jsx'))
const MultiCollections = lazy(() => import('@/pages/BusinessServices/DelivezLocal/MultiCollections.jsx'))
const DeliveryScheduling = lazy(() => import('@/pages/BusinessServices/DelivezLocal/DeliveryScheduling.jsx'))
const HandoverVerification = lazy(() => import('@/pages/BusinessServices/DelivezLocal/HandoverVerification.jsx'))
const MerchantRecon = lazy(() => import('@/pages/BusinessServices/DelivezLocal/MerchantRecon.jsx'))

const delivezLocalRoutes = (
  <Route path="delivez-local" element={<MenuGate moduleId="delivez-local" />}>
    <Route index element={<MenuHome />} />
    <Route path="merchant-pickup-board/*" element={<MenuPage slug="merchant-pickup-board" page={PickupBoard} />} />
    <Route path="b2b-shipment-board/*" element={<MenuPage slug="b2b-shipment-board" page={B2BBoard} />} />
    <Route path="bulk-dispatch/*" element={<MenuPage slug="bulk-dispatch" page={BulkDispatch} />} />
    <Route path="multi-merchant-collections/*" element={<MenuPage slug="multi-merchant-collections" page={MultiCollections} />} />
    <Route path="delivery-scheduling/*" element={<MenuPage slug="delivery-scheduling" page={DeliveryScheduling} />} />
    <Route path="handover-verification/*" element={<MenuPage slug="handover-verification" page={HandoverVerification} />} />
    <Route path="merchant-reconciliation/*" element={<MenuPage slug="merchant-reconciliation" page={MerchantRecon} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default delivezLocalRoutes
