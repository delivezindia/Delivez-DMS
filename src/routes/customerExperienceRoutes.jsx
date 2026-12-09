// Customer Experience — 19 sub-menus. Screens live in src/pages/FinanceCustomers/CustomerExperience/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const CustomerLookup = lazy(() => import('@/pages/FinanceCustomers/CustomerExperience/CustomerLookup.jsx'))
const SupportInbox = lazy(() => import('@/pages/FinanceCustomers/CustomerExperience/SupportInbox.jsx'))
const ShipmentSupport = lazy(() => import('@/pages/FinanceCustomers/CustomerExperience/ShipmentSupport.jsx'))
const UnifiedTracking = lazy(() => import('@/pages/FinanceCustomers/CustomerExperience/UnifiedTracking.jsx'))
const LiveEta = lazy(() => import('@/pages/FinanceCustomers/CustomerExperience/LiveEta.jsx'))
const DeliveryPreferences = lazy(() => import('@/pages/FinanceCustomers/CustomerExperience/DeliveryPreferences.jsx'))
const Rescheduling = lazy(() => import('@/pages/FinanceCustomers/CustomerExperience/Rescheduling.jsx'))
const AddressAmendment = lazy(() => import('@/pages/FinanceCustomers/CustomerExperience/AddressAmendment.jsx'))
const ContactMasking = lazy(() => import('@/pages/FinanceCustomers/CustomerExperience/ContactMasking.jsx'))
const CommunicationCentre = lazy(() => import('@/pages/FinanceCustomers/CustomerExperience/CommunicationCentre.jsx'))
const Feedback = lazy(() => import('@/pages/FinanceCustomers/CustomerExperience/Feedback.jsx'))
const Complaints = lazy(() => import('@/pages/FinanceCustomers/CustomerExperience/Complaints.jsx'))
const CxClaims = lazy(() => import('@/pages/FinanceCustomers/CustomerExperience/CxClaims.jsx'))
const EscalationManagement = lazy(() => import('@/pages/FinanceCustomers/CustomerExperience/EscalationManagement.jsx'))
const DeliveryAccessibility = lazy(() => import('@/pages/FinanceCustomers/CustomerExperience/DeliveryAccessibility.jsx'))
const SmsPage = lazy(() => import('@/pages/FinanceCustomers/CustomerExperience/SmsPage.jsx'))
const WhatsAppPage = lazy(() => import('@/pages/FinanceCustomers/CustomerExperience/WhatsAppPage.jsx'))
const EmailPage = lazy(() => import('@/pages/FinanceCustomers/CustomerExperience/EmailPage.jsx'))
const PushPage = lazy(() => import('@/pages/FinanceCustomers/CustomerExperience/PushPage.jsx'))

const customerExperienceRoutes = (
  <Route path="customer-experience" element={<MenuGate moduleId="customer-experience" />}>
    <Route index element={<MenuHome />} />
    <Route path="customer-lookup/*" element={<MenuPage slug="customer-lookup" page={CustomerLookup} />} />
    <Route path="support-inbox/*" element={<MenuPage slug="support-inbox" page={SupportInbox} />} />
    <Route path="shipment-support/*" element={<MenuPage slug="shipment-support" page={ShipmentSupport} />} />
    <Route path="unified-tracking/*" element={<MenuPage slug="unified-tracking" page={UnifiedTracking} />} />
    <Route path="live-delivery-eta/*" element={<MenuPage slug="live-delivery-eta" page={LiveEta} />} />
    <Route path="delivery-preferences/*" element={<MenuPage slug="delivery-preferences" page={DeliveryPreferences} />} />
    <Route path="rescheduling/*" element={<MenuPage slug="rescheduling" page={Rescheduling} />} />
    <Route path="address-amendment/*" element={<MenuPage slug="address-amendment" page={AddressAmendment} />} />
    <Route path="contact-masking/*" element={<MenuPage slug="contact-masking" page={ContactMasking} />} />
    <Route path="communication-centre/*" element={<MenuPage slug="communication-centre" page={CommunicationCentre} />} />
    <Route path="feedback/*" element={<MenuPage slug="feedback" page={Feedback} />} />
    <Route path="complaints/*" element={<MenuPage slug="complaints" page={Complaints} />} />
    <Route path="claims/*" element={<MenuPage slug="claims" page={CxClaims} />} />
    <Route path="escalation-management/*" element={<MenuPage slug="escalation-management" page={EscalationManagement} />} />
    <Route path="delivery-accessibility/*" element={<MenuPage slug="delivery-accessibility" page={DeliveryAccessibility} />} />
    <Route path="sms/*" element={<MenuPage slug="sms" page={SmsPage} />} />
    <Route path="whatsapp/*" element={<MenuPage slug="whatsapp" page={WhatsAppPage} />} />
    <Route path="email/*" element={<MenuPage slug="email" page={EmailPage} />} />
    <Route path="push-notifications/*" element={<MenuPage slug="push-notifications" page={PushPage} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default customerExperienceRoutes
