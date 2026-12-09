// Courier Bags — 17 sub-menus. Screens live in src/pages/OrderToDelivery/CourierBags/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const BagDashboard = lazy(() => import('@/pages/OrderToDelivery/CourierBags/BagDashboard.jsx'))
const CreateBag = lazy(() => import('@/pages/OrderToDelivery/CourierBags/CreateBag.jsx'))
const BagFilling = lazy(() => import('@/pages/OrderToDelivery/CourierBags/BagFilling.jsx'))
const BagSealing = lazy(() => import('@/pages/OrderToDelivery/CourierBags/BagSealing.jsx'))
const BagManifest = lazy(() => import('@/pages/OrderToDelivery/CourierBags/BagManifest.jsx'))
const BagTransfer = lazy(() => import('@/pages/OrderToDelivery/CourierBags/BagTransfer.jsx'))
const BagReceiving = lazy(() => import('@/pages/OrderToDelivery/CourierBags/BagReceiving.jsx'))
const Debagging = lazy(() => import('@/pages/OrderToDelivery/CourierBags/Debagging.jsx'))
const MisrouteManagement = lazy(() => import('@/pages/OrderToDelivery/CourierBags/MisrouteManagement.jsx'))
const BagInventory = lazy(() => import('@/pages/OrderToDelivery/CourierBags/BagInventory.jsx'))
const BagInvestigation = lazy(() => import('@/pages/OrderToDelivery/CourierBags/BagInvestigation.jsx'))
const NestedBags = lazy(() => import('@/pages/OrderToDelivery/CourierBags/NestedBags.jsx'))
const CustodyTrail = lazy(() => import('@/pages/OrderToDelivery/CourierBags/CustodyTrail.jsx'))
const BagLifecycle = lazy(() => import('@/pages/OrderToDelivery/CourierBags/BagLifecycle.jsx'))
const BuildBoard = lazy(() => import('@/pages/OrderToDelivery/CourierBags/BuildBoard.jsx'))
const DynamicRouting = lazy(() => import('@/pages/OrderToDelivery/CourierBags/DynamicRouting.jsx'))
const BagAgeing = lazy(() => import('@/pages/OrderToDelivery/CourierBags/BagAgeing.jsx'))

const courierBagsRoutes = (
  <Route path="courier-bags" element={<MenuGate moduleId="courier-bags" />}>
    <Route index element={<MenuHome />} />
    <Route path="bag-dashboard/*" element={<MenuPage slug="bag-dashboard" page={BagDashboard} />} />
    <Route path="create-bag/*" element={<MenuPage slug="create-bag" page={CreateBag} />} />
    <Route path="bag-filling/*" element={<MenuPage slug="bag-filling" page={BagFilling} />} />
    <Route path="bag-sealing/*" element={<MenuPage slug="bag-sealing" page={BagSealing} />} />
    <Route path="bag-manifest/*" element={<MenuPage slug="bag-manifest" page={BagManifest} />} />
    <Route path="bag-transfer/*" element={<MenuPage slug="bag-transfer" page={BagTransfer} />} />
    <Route path="bag-receiving/*" element={<MenuPage slug="bag-receiving" page={BagReceiving} />} />
    <Route path="de-bagging/*" element={<MenuPage slug="de-bagging" page={Debagging} />} />
    <Route path="misroute-management/*" element={<MenuPage slug="misroute-management" page={MisrouteManagement} />} />
    <Route path="bag-inventory/*" element={<MenuPage slug="bag-inventory" page={BagInventory} />} />
    <Route path="bag-investigation/*" element={<MenuPage slug="bag-investigation" page={BagInvestigation} />} />
    <Route path="nested-bags-and-master-containers/*" element={<MenuPage slug="nested-bags-and-master-containers" page={NestedBags} />} />
    <Route path="custody-trail/*" element={<MenuPage slug="custody-trail" page={CustodyTrail} />} />
    <Route path="bag-lifecycle/*" element={<MenuPage slug="bag-lifecycle" page={BagLifecycle} />} />
    <Route path="build-board/*" element={<MenuPage slug="build-board" page={BuildBoard} />} />
    <Route path="dynamic-routing/*" element={<MenuPage slug="dynamic-routing" page={DynamicRouting} />} />
    <Route path="bag-ageing/*" element={<MenuPage slug="bag-ageing" page={BagAgeing} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default courierBagsRoutes
