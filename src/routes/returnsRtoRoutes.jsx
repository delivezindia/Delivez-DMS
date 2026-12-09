// Returns & RTO — 11 sub-menus. Screens live in src/pages/OrderToDelivery/ReturnsRto/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const ReturnDashboard = lazy(() => import('@/pages/OrderToDelivery/ReturnsRto/ReturnDashboard.jsx'))
const ReturnAuthorisation = lazy(() => import('@/pages/OrderToDelivery/ReturnsRto/ReturnAuthorisation.jsx'))
const ReversePickup = lazy(() => import('@/pages/OrderToDelivery/ReturnsRto/ReversePickup.jsx'))
const ReturnQC = lazy(() => import('@/pages/OrderToDelivery/ReturnsRto/ReturnQC.jsx'))
const RtoApproval = lazy(() => import('@/pages/OrderToDelivery/ReturnsRto/RtoApproval.jsx'))
const ReturnRouting = lazy(() => import('@/pages/OrderToDelivery/ReturnsRto/ReturnRouting.jsx'))
const ReturnReceiving = lazy(() => import('@/pages/OrderToDelivery/ReturnsRto/ReturnReceiving.jsx'))
const WmsHandover = lazy(() => import('@/pages/OrderToDelivery/ReturnsRto/WmsHandover.jsx'))
const FinancialRecon = lazy(() => import('@/pages/OrderToDelivery/ReturnsRto/FinancialRecon.jsx'))
const ReturnClosure = lazy(() => import('@/pages/OrderToDelivery/ReturnsRto/ReturnClosure.jsx'))
const ReturnsExchanges = lazy(() => import('@/pages/OrderToDelivery/ReturnsRto/ReturnsExchanges.jsx'))

const returnsRtoRoutes = (
  <Route path="returns-rto" element={<MenuGate moduleId="returns-rto" />}>
    <Route index element={<MenuHome />} />
    <Route path="return-dashboard/*" element={<MenuPage slug="return-dashboard" page={ReturnDashboard} />} />
    <Route path="return-authorisation/*" element={<MenuPage slug="return-authorisation" page={ReturnAuthorisation} />} />
    <Route path="reverse-pickup/*" element={<MenuPage slug="reverse-pickup" page={ReversePickup} />} />
    <Route path="return-quality-check/*" element={<MenuPage slug="return-quality-check" page={ReturnQC} />} />
    <Route path="rto-approval/*" element={<MenuPage slug="rto-approval" page={RtoApproval} />} />
    <Route path="return-routing/*" element={<MenuPage slug="return-routing" page={ReturnRouting} />} />
    <Route path="return-receiving/*" element={<MenuPage slug="return-receiving" page={ReturnReceiving} />} />
    <Route path="wms-handover/*" element={<MenuPage slug="wms-handover" page={WmsHandover} />} />
    <Route path="financial-reconciliation/*" element={<MenuPage slug="financial-reconciliation" page={FinancialRecon} />} />
    <Route path="return-closure/*" element={<MenuPage slug="return-closure" page={ReturnClosure} />} />
    <Route path="returns-and-exchanges/*" element={<MenuPage slug="returns-and-exchanges" page={ReturnsExchanges} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default returnsRtoRoutes
