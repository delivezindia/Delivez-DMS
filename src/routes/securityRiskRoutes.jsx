// Security & Risk — 17 sub-menus. Screens live in src/pages/InsightsGovernance/SecurityRisk/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const FraudDashboard = lazy(() => import('@/pages/InsightsGovernance/SecurityRisk/FraudDashboard.jsx'))
const PodIntegrity = lazy(() => import('@/pages/InsightsGovernance/SecurityRisk/PodIntegrity.jsx'))
const AccessMonitoring = lazy(() => import('@/pages/InsightsGovernance/SecurityRisk/AccessMonitoring.jsx'))
const AuditTrail = lazy(() => import('@/pages/InsightsGovernance/SecurityRisk/AuditTrail.jsx'))
const ShipmentSecurity = lazy(() => import('@/pages/InsightsGovernance/SecurityRisk/ShipmentSecurity.jsx'))
const GpsSpoofing = lazy(() => import('@/pages/InsightsGovernance/SecurityRisk/GpsSpoofing.jsx'))
const FakeDelivery = lazy(() => import('@/pages/InsightsGovernance/SecurityRisk/FakeDelivery.jsx'))
const CodFraud = lazy(() => import('@/pages/InsightsGovernance/SecurityRisk/CodFraud.jsx'))
const DuplicateShipments = lazy(() => import('@/pages/InsightsGovernance/SecurityRisk/DuplicateShipments.jsx'))
const DeviceSecurity = lazy(() => import('@/pages/InsightsGovernance/SecurityRisk/DeviceSecurity.jsx'))
const GeofenceValidation = lazy(() => import('@/pages/InsightsGovernance/SecurityRisk/GeofenceValidation.jsx'))
const SensitiveCargo = lazy(() => import('@/pages/InsightsGovernance/SecurityRisk/SensitiveCargo.jsx'))
const MakerChecker = lazy(() => import('@/pages/InsightsGovernance/SecurityRisk/MakerChecker.jsx'))
const DataPrivacy = lazy(() => import('@/pages/InsightsGovernance/SecurityRisk/DataPrivacy.jsx'))
const IncidentManagement = lazy(() => import('@/pages/InsightsGovernance/SecurityRisk/IncidentManagement.jsx'))
const EmergencyResponse = lazy(() => import('@/pages/InsightsGovernance/SecurityRisk/EmergencyResponse.jsx'))
const BusinessContinuity = lazy(() => import('@/pages/InsightsGovernance/SecurityRisk/BusinessContinuity.jsx'))

const securityRiskRoutes = (
  <Route path="security-risk" element={<MenuGate moduleId="security-risk" />}>
    <Route index element={<MenuHome />} />
    <Route path="fraud-dashboard/*" element={<MenuPage slug="fraud-dashboard" page={FraudDashboard} />} />
    <Route path="pod-integrity/*" element={<MenuPage slug="pod-integrity" page={PodIntegrity} />} />
    <Route path="access-monitoring/*" element={<MenuPage slug="access-monitoring" page={AccessMonitoring} />} />
    <Route path="audit-trail/*" element={<MenuPage slug="audit-trail" page={AuditTrail} />} />
    <Route path="shipment-security/*" element={<MenuPage slug="shipment-security" page={ShipmentSecurity} />} />
    <Route path="gps-spoofing/*" element={<MenuPage slug="gps-spoofing" page={GpsSpoofing} />} />
    <Route path="fake-delivery-detection/*" element={<MenuPage slug="fake-delivery-detection" page={FakeDelivery} />} />
    <Route path="cod-fraud/*" element={<MenuPage slug="cod-fraud" page={CodFraud} />} />
    <Route path="duplicate-shipments/*" element={<MenuPage slug="duplicate-shipments" page={DuplicateShipments} />} />
    <Route path="device-security/*" element={<MenuPage slug="device-security" page={DeviceSecurity} />} />
    <Route path="geofence-validation/*" element={<MenuPage slug="geofence-validation" page={GeofenceValidation} />} />
    <Route path="sensitive-cargo/*" element={<MenuPage slug="sensitive-cargo" page={SensitiveCargo} />} />
    <Route path="maker-checker/*" element={<MenuPage slug="maker-checker" page={MakerChecker} />} />
    <Route path="data-privacy/*" element={<MenuPage slug="data-privacy" page={DataPrivacy} />} />
    <Route path="incident-management/*" element={<MenuPage slug="incident-management" page={IncidentManagement} />} />
    <Route path="emergency-response/*" element={<MenuPage slug="emergency-response" page={EmergencyResponse} />} />
    <Route path="business-continuity/*" element={<MenuPage slug="business-continuity" page={BusinessContinuity} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default securityRiskRoutes
