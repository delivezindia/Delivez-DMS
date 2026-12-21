// Delivery Management — 8 sub-menus. Screens live in src/pages/OrderToDelivery/DeliveryManagement/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const DeliveryLifecycle = lazy(() => import('@/pages/OrderToDelivery/DeliveryManagement/DeliveryLifecycle.jsx'))
const AllDeliveries = lazy(() => import('@/pages/OrderToDelivery/DeliveryManagement/AllDeliveries.jsx'))
const CreateDelivery = lazy(() => import('@/pages/OrderToDelivery/DeliveryManagement/CreateDelivery.jsx'))
const ScheduledDeliveries = lazy(() => import('@/pages/OrderToDelivery/DeliveryManagement/ScheduledDeliveries.jsx'))
const SlotManagement = lazy(() => import('@/pages/OrderToDelivery/DeliveryManagement/SlotManagement.jsx'))
const AddressIntelligence = lazy(() => import('@/pages/OrderToDelivery/DeliveryManagement/AddressIntelligence.jsx'))
const BulkUpload = lazy(() => import('@/pages/OrderToDelivery/DeliveryManagement/BulkUpload.jsx'))
const LabelsDocuments = lazy(() => import('@/pages/OrderToDelivery/DeliveryManagement/LabelsDocuments.jsx'))

const deliveryManagementRoutes = (
  <Route path="delivery-management" element={<MenuGate moduleId="delivery-management" />}>
    <Route index element={<MenuHome />} />
    <Route path="delivery-lifecycle/*" element={<MenuPage slug="delivery-lifecycle" page={DeliveryLifecycle} />} />
    <Route path="all-deliveries/*" element={<MenuPage slug="all-deliveries" page={AllDeliveries} depth={1} />} />
    <Route path="create-delivery/*" element={<MenuPage slug="create-delivery" page={CreateDelivery} />} />
    <Route path="scheduled-deliveries/*" element={<MenuPage slug="scheduled-deliveries" page={ScheduledDeliveries} />} />
    <Route path="slot-management/*" element={<MenuPage slug="slot-management" page={SlotManagement} />} />
    <Route path="address-intelligence/*" element={<MenuPage slug="address-intelligence" page={AddressIntelligence} />} />
    <Route path="bulk-upload/*" element={<MenuPage slug="bulk-upload" page={BulkUpload} />} />
    <Route path="labels-and-documents/*" element={<MenuPage slug="labels-and-documents" page={LabelsDocuments} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default deliveryManagementRoutes
