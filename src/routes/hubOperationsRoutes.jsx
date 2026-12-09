// Hub Operations — 21 sub-menus. Screens live in src/pages/OrderToDelivery/HubOperations/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const HubDashboard = lazy(() => import('@/pages/OrderToDelivery/HubOperations/HubDashboard.jsx'))
const HubMaster = lazy(() => import('@/pages/OrderToDelivery/HubOperations/HubMaster.jsx'))
const Scanning = lazy(() => import('@/pages/OrderToDelivery/HubOperations/Scanning.jsx'))
const WarehouseHandover = lazy(() => import('@/pages/OrderToDelivery/HubOperations/WarehouseHandover.jsx'))
const InboundReceiving = lazy(() => import('@/pages/OrderToDelivery/HubOperations/InboundReceiving.jsx'))
const Unloading = lazy(() => import('@/pages/OrderToDelivery/HubOperations/Unloading.jsx'))
const Sorting = lazy(() => import('@/pages/OrderToDelivery/HubOperations/Sorting.jsx'))
const CrossDocking = lazy(() => import('@/pages/OrderToDelivery/HubOperations/CrossDocking.jsx'))
const Staging = lazy(() => import('@/pages/OrderToDelivery/HubOperations/Staging.jsx'))
const Outbound = lazy(() => import('@/pages/OrderToDelivery/HubOperations/Outbound.jsx'))
const ManifestManagement = lazy(() => import('@/pages/OrderToDelivery/HubOperations/ManifestManagement.jsx'))
const TripManifest = lazy(() => import('@/pages/OrderToDelivery/HubOperations/TripManifest.jsx'))
const HubTransfer = lazy(() => import('@/pages/OrderToDelivery/HubOperations/HubTransfer.jsx'))
const GateYard = lazy(() => import('@/pages/OrderToDelivery/HubOperations/GateYard.jsx'))
const YardManagement = lazy(() => import('@/pages/OrderToDelivery/HubOperations/YardManagement.jsx'))
const DockManagement = lazy(() => import('@/pages/OrderToDelivery/HubOperations/DockManagement.jsx'))
const HubCapacity = lazy(() => import('@/pages/OrderToDelivery/HubOperations/HubCapacity.jsx'))
const HubInventory = lazy(() => import('@/pages/OrderToDelivery/HubOperations/HubInventory.jsx'))
const HubDiscrepancies = lazy(() => import('@/pages/OrderToDelivery/HubOperations/HubDiscrepancies.jsx'))
const HubReturns = lazy(() => import('@/pages/OrderToDelivery/HubOperations/HubReturns.jsx'))
const StockTransfers = lazy(() => import('@/pages/OrderToDelivery/HubOperations/StockTransfers.jsx'))

const hubOperationsRoutes = (
  <Route path="hub-operations" element={<MenuGate moduleId="hub-operations" />}>
    <Route index element={<MenuHome />} />
    <Route path="hub-dashboard/*" element={<MenuPage slug="hub-dashboard" page={HubDashboard} />} />
    <Route path="hub-master/*" element={<MenuPage slug="hub-master" page={HubMaster} />} />
    <Route path="inbound-and-outbound-scanning/*" element={<MenuPage slug="inbound-and-outbound-scanning" page={Scanning} />} />
    <Route path="warehouse-handover/*" element={<MenuPage slug="warehouse-handover" page={WarehouseHandover} />} />
    <Route path="inbound-receiving/*" element={<MenuPage slug="inbound-receiving" page={InboundReceiving} />} />
    <Route path="unloading/*" element={<MenuPage slug="unloading" page={Unloading} />} />
    <Route path="sorting/*" element={<MenuPage slug="sorting" page={Sorting} />} />
    <Route path="cross-docking/*" element={<MenuPage slug="cross-docking" page={CrossDocking} />} />
    <Route path="staging/*" element={<MenuPage slug="staging" page={Staging} />} />
    <Route path="outbound/*" element={<MenuPage slug="outbound" page={Outbound} />} />
    <Route path="manifest-management/*" element={<MenuPage slug="manifest-management" page={ManifestManagement} />} />
    <Route path="trip-manifest/*" element={<MenuPage slug="trip-manifest" page={TripManifest} />} />
    <Route path="hub-transfer/*" element={<MenuPage slug="hub-transfer" page={HubTransfer} />} />
    <Route path="gate-and-yard-workflow/*" element={<MenuPage slug="gate-and-yard-workflow" page={GateYard} />} />
    <Route path="yard-management/*" element={<MenuPage slug="yard-management" page={YardManagement} />} />
    <Route path="dock-management/*" element={<MenuPage slug="dock-management" page={DockManagement} />} />
    <Route path="hub-capacity/*" element={<MenuPage slug="hub-capacity" page={HubCapacity} />} />
    <Route path="hub-inventory/*" element={<MenuPage slug="hub-inventory" page={HubInventory} />} />
    <Route path="hub-discrepancies/*" element={<MenuPage slug="hub-discrepancies" page={HubDiscrepancies} />} />
    <Route path="returns/*" element={<MenuPage slug="returns" page={HubReturns} />} />
    <Route path="stock-transfers/*" element={<MenuPage slug="stock-transfers" page={StockTransfers} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default hubOperationsRoutes
