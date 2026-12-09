// Delivez Now — 9 sub-menus. Screens live in src/pages/BusinessServices/DelivezNow/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const LiveQueue = lazy(() => import('@/pages/BusinessServices/DelivezNow/LiveQueue.jsx'))
const MerchantPrep = lazy(() => import('@/pages/BusinessServices/DelivezNow/MerchantPrep.jsx'))
const PickupReadiness = lazy(() => import('@/pages/BusinessServices/DelivezNow/PickupReadiness.jsx'))
const RiderDispatch = lazy(() => import('@/pages/BusinessServices/DelivezNow/RiderDispatch.jsx'))
const OrderBatching = lazy(() => import('@/pages/BusinessServices/DelivezNow/OrderBatching.jsx'))
const LiveDelivery = lazy(() => import('@/pages/BusinessServices/DelivezNow/LiveDelivery.jsx'))
const MerchantDelays = lazy(() => import('@/pages/BusinessServices/DelivezNow/MerchantDelays.jsx'))
const DeliveryVerification = lazy(() => import('@/pages/BusinessServices/DelivezNow/DeliveryVerification.jsx'))
const FailedDelivery = lazy(() => import('@/pages/BusinessServices/DelivezNow/FailedDelivery.jsx'))

const delivezNowRoutes = (
  <Route path="delivez-now" element={<MenuGate moduleId="delivez-now" />}>
    <Route index element={<MenuHome />} />
    <Route path="live-order-queue/*" element={<MenuPage slug="live-order-queue" page={LiveQueue} />} />
    <Route path="merchant-preparation/*" element={<MenuPage slug="merchant-preparation" page={MerchantPrep} />} />
    <Route path="pickup-readiness/*" element={<MenuPage slug="pickup-readiness" page={PickupReadiness} />} />
    <Route path="rider-dispatch/*" element={<MenuPage slug="rider-dispatch" page={RiderDispatch} />} />
    <Route path="order-batching/*" element={<MenuPage slug="order-batching" page={OrderBatching} />} />
    <Route path="live-delivery/*" element={<MenuPage slug="live-delivery" page={LiveDelivery} />} />
    <Route path="merchant-delays/*" element={<MenuPage slug="merchant-delays" page={MerchantDelays} />} />
    <Route path="delivery-verification/*" element={<MenuPage slug="delivery-verification" page={DeliveryVerification} />} />
    <Route path="failed-delivery/*" element={<MenuPage slug="failed-delivery" page={FailedDelivery} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default delivezNowRoutes
