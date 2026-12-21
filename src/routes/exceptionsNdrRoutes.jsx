// Exceptions & NDR — 6 sub-menus. Screens live in src/pages/OrderToDelivery/ExceptionsNdr/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const ExceptionCases = lazy(() => import('@/pages/OrderToDelivery/ExceptionsNdr/ExceptionCases.jsx'))
const WorkflowSimulator = lazy(() => import('@/pages/OrderToDelivery/ExceptionsNdr/WorkflowSimulator.jsx'))
const FailedDeliveries = lazy(() => import('@/pages/OrderToDelivery/ExceptionsNdr/FailedDeliveries.jsx'))
const Reattempts = lazy(() => import('@/pages/OrderToDelivery/ExceptionsNdr/Reattempts.jsx'))
const CustomerResponses = lazy(() => import('@/pages/OrderToDelivery/ExceptionsNdr/CustomerResponses.jsx'))
const Interception = lazy(() => import('@/pages/OrderToDelivery/ExceptionsNdr/Interception.jsx'))

const exceptionsNdrRoutes = (
  <Route path="exceptions-ndr" element={<MenuGate moduleId="exceptions-ndr" />}>
    <Route index element={<MenuHome />} />
    <Route path="exception-cases/*" element={<MenuPage slug="exception-cases" page={ExceptionCases} depth={1} />} />
    <Route path="workflow-simulator/*" element={<MenuPage slug="workflow-simulator" page={WorkflowSimulator} />} />
    <Route path="failed-deliveries/*" element={<MenuPage slug="failed-deliveries" page={FailedDeliveries} />} />
    <Route path="reattempts/*" element={<MenuPage slug="reattempts" page={Reattempts} />} />
    <Route path="customer-responses/*" element={<MenuPage slug="customer-responses" page={CustomerResponses} />} />
    <Route path="shipment-interception/*" element={<MenuPage slug="shipment-interception" page={Interception} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default exceptionsNdrRoutes
