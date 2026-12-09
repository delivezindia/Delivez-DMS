// Quality & Compliance — 17 sub-menus. Screens live in src/pages/InsightsGovernance/QualityCompliance/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const QaCentre = lazy(() => import('@/pages/InsightsGovernance/QualityCompliance/QaCentre.jsx'))
const ShipmentQc = lazy(() => import('@/pages/InsightsGovernance/QualityCompliance/ShipmentQc.jsx'))
const VehicleQc = lazy(() => import('@/pages/InsightsGovernance/QualityCompliance/VehicleQc.jsx'))
const HubQc = lazy(() => import('@/pages/InsightsGovernance/QualityCompliance/HubQc.jsx'))
const CrewQc = lazy(() => import('@/pages/InsightsGovernance/QualityCompliance/CrewQc.jsx'))
const ColdChainQc = lazy(() => import('@/pages/InsightsGovernance/QualityCompliance/ColdChainQc.jsx'))
const DocumentationQc = lazy(() => import('@/pages/InsightsGovernance/QualityCompliance/DocumentationQc.jsx'))
const SopLibrary = lazy(() => import('@/pages/InsightsGovernance/QualityCompliance/SopLibrary.jsx'))
const AuditScheduling = lazy(() => import('@/pages/InsightsGovernance/QualityCompliance/AuditScheduling.jsx'))
const AuditChecklists = lazy(() => import('@/pages/InsightsGovernance/QualityCompliance/AuditChecklists.jsx'))
const NcrPage = lazy(() => import('@/pages/InsightsGovernance/QualityCompliance/NcrPage.jsx'))
const CapaPage = lazy(() => import('@/pages/InsightsGovernance/QualityCompliance/CapaPage.jsx'))
const Incidents = lazy(() => import('@/pages/InsightsGovernance/QualityCompliance/Incidents.jsx'))
const DocExpiry = lazy(() => import('@/pages/InsightsGovernance/QualityCompliance/DocExpiry.jsx'))
const TrainingReq = lazy(() => import('@/pages/InsightsGovernance/QualityCompliance/TrainingReq.jsx'))
const QualityReports = lazy(() => import('@/pages/InsightsGovernance/QualityCompliance/QualityReports.jsx'))
const ComplianceCalendar = lazy(() => import('@/pages/InsightsGovernance/QualityCompliance/ComplianceCalendar.jsx'))

const qualityComplianceRoutes = (
  <Route path="quality-compliance" element={<MenuGate moduleId="quality-compliance" />}>
    <Route index element={<MenuHome />} />
    <Route path="quality-assurance-centre/*" element={<MenuPage slug="quality-assurance-centre" page={QaCentre} />} />
    <Route path="shipment-qc/*" element={<MenuPage slug="shipment-qc" page={ShipmentQc} />} />
    <Route path="vehicle-qc/*" element={<MenuPage slug="vehicle-qc" page={VehicleQc} />} />
    <Route path="hub-qc/*" element={<MenuPage slug="hub-qc" page={HubQc} />} />
    <Route path="crew-qc/*" element={<MenuPage slug="crew-qc" page={CrewQc} />} />
    <Route path="cold-chain-qc/*" element={<MenuPage slug="cold-chain-qc" page={ColdChainQc} />} />
    <Route path="documentation-qc/*" element={<MenuPage slug="documentation-qc" page={DocumentationQc} />} />
    <Route path="sop-library/*" element={<MenuPage slug="sop-library" page={SopLibrary} />} />
    <Route path="audit-scheduling/*" element={<MenuPage slug="audit-scheduling" page={AuditScheduling} />} />
    <Route path="audit-checklists/*" element={<MenuPage slug="audit-checklists" page={AuditChecklists} />} />
    <Route path="nonconformance-reports/*" element={<MenuPage slug="nonconformance-reports" page={NcrPage} />} />
    <Route path="corrective-and-preventive-actions/*" element={<MenuPage slug="corrective-and-preventive-actions" page={CapaPage} />} />
    <Route path="incident-investigations/*" element={<MenuPage slug="incident-investigations" page={Incidents} />} />
    <Route path="document-expiry-tracking/*" element={<MenuPage slug="document-expiry-tracking" page={DocExpiry} />} />
    <Route path="training-requirements/*" element={<MenuPage slug="training-requirements" page={TrainingReq} />} />
    <Route path="quality-performance-reports/*" element={<MenuPage slug="quality-performance-reports" page={QualityReports} />} />
    <Route path="compliance-calendar/*" element={<MenuPage slug="compliance-calendar" page={ComplianceCalendar} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default qualityComplianceRoutes
