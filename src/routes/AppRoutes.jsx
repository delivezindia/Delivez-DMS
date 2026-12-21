// All routes of the panel. Every menu has its own route file in this folder (one <Route> per
// sub-menu); this file only binds them under the login guard and the main layout.
import { Navigate, Route, Routes } from 'react-router-dom'
import MainLayout from '@/components/layout/MainLayout.jsx'
import ProtectedRoute from '@/components/auth/ProtectedRoute.jsx'
import NotFound from '@/pages/NotFound.jsx'
import Login from '@/pages/Auth/Login.jsx'
import SearchResults from '@/pages/SearchResults.jsx'
import { homePage } from '@/config/prefs.js'

import controlTowerRoutes from './controlTowerRoutes.jsx'
import deliveryManagementRoutes from './deliveryManagementRoutes.jsx'
import pickupManagementRoutes from './pickupManagementRoutes.jsx'
import planningRoutes from './planningRoutes.jsx'
import networkPlanningRoutes from './networkPlanningRoutes.jsx'
import hubOperationsRoutes from './hubOperationsRoutes.jsx'
import courierBagsRoutes from './courierBagsRoutes.jsx'
import outboundDispatchRoutes from './outboundDispatchRoutes.jsx'
import resourceAssignmentRoutes from './resourceAssignmentRoutes.jsx'
import transportManagementRoutes from './transportManagementRoutes.jsx'
import lastmileDispatchRoutes from './lastmileDispatchRoutes.jsx'
import routingEngineRoutes from './routingEngineRoutes.jsx'
import liveTrackingRoutes from './liveTrackingRoutes.jsx'
import podComplianceRoutes from './podComplianceRoutes.jsx'
import exceptionsNdrRoutes from './exceptionsNdrRoutes.jsx'
import returnsRtoRoutes from './returnsRtoRoutes.jsx'
import specializedServicesRoutes from './specializedServicesRoutes.jsx'
import delivezMoveRoutes from './delivezMoveRoutes.jsx'
import delivezGoRoutes from './delivezGoRoutes.jsx'
import delivezNowRoutes from './delivezNowRoutes.jsx'
import delivezLocalRoutes from './delivezLocalRoutes.jsx'
import delivezOneRoutes from './delivezOneRoutes.jsx'
import crewManagementRoutes from './crewManagementRoutes.jsx'
import fleetManagementRoutes from './fleetManagementRoutes.jsx'
import codFinanceRoutes from './codFinanceRoutes.jsx'
import customerExperienceRoutes from './customerExperienceRoutes.jsx'
import reportsAnalyticsRoutes from './reportsAnalyticsRoutes.jsx'
import aiAutomationRoutes from './aiAutomationRoutes.jsx'
import qualityComplianceRoutes from './qualityComplianceRoutes.jsx'
import securityRiskRoutes from './securityRiskRoutes.jsx'
import offlineContinuityRoutes from './offlineContinuityRoutes.jsx'
import integrationsRoutes from './integrationsRoutes.jsx'
import masterDataRoutes from './masterDataRoutes.jsx'
import administrationRoutes from './administrationRoutes.jsx'

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<MainLayout />}>
          <Route index element={<Navigate to={homePage()} replace />} />
        {/* Overview */}
        {controlTowerRoutes}
        {/* Order to delivery */}
        {deliveryManagementRoutes}
        {pickupManagementRoutes}
        {planningRoutes}
        {networkPlanningRoutes}
        {hubOperationsRoutes}
        {courierBagsRoutes}
        {outboundDispatchRoutes}
        {resourceAssignmentRoutes}
        {transportManagementRoutes}
        {lastmileDispatchRoutes}
        {routingEngineRoutes}
        {liveTrackingRoutes}
        {podComplianceRoutes}
        {exceptionsNdrRoutes}
        {returnsRtoRoutes}
        {/* Business services */}
        {specializedServicesRoutes}
        {delivezMoveRoutes}
        {delivezGoRoutes}
        {delivezNowRoutes}
        {delivezLocalRoutes}
        {delivezOneRoutes}
        {/* Workforce and fleet */}
        {crewManagementRoutes}
        {fleetManagementRoutes}
        {/* Finance and customers */}
        {codFinanceRoutes}
        {customerExperienceRoutes}
        {/* Insights and governance */}
        {reportsAnalyticsRoutes}
        {aiAutomationRoutes}
        {qualityComplianceRoutes}
        {securityRiskRoutes}
        {offlineContinuityRoutes}
        {/* System */}
        {integrationsRoutes}
        {masterDataRoutes}
        {administrationRoutes}
          <Route path="search" element={<SearchResults />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </Routes>
  )
}
