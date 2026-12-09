// Integrations — 16 sub-menus. Screens live in src/pages/System/Integrations/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const ControlCentre = lazy(() => import('@/pages/System/Integrations/ControlCentre.jsx'))
const MonitoringCentre = lazy(() => import('@/pages/System/Integrations/MonitoringCentre.jsx'))
const ApiMonitoring = lazy(() => import('@/pages/System/Integrations/ApiMonitoring.jsx'))
const OmsEventLog = lazy(() => import('@/pages/System/Integrations/OmsEventLog.jsx'))
const EventReplay = lazy(() => import('@/pages/System/Integrations/EventReplay.jsx'))
const FailedTransactions = lazy(() => import('@/pages/System/Integrations/FailedTransactions.jsx'))
const OfflineSync = lazy(() => import('@/pages/System/Integrations/OfflineSync.jsx'))
const Credentials = lazy(() => import('@/pages/System/Integrations/Credentials.jsx'))
const SchemaVersions = lazy(() => import('@/pages/System/Integrations/SchemaVersions.jsx'))
const DataReconciliation = lazy(() => import('@/pages/System/Integrations/DataReconciliation.jsx'))
const IntegrationAudit = lazy(() => import('@/pages/System/Integrations/IntegrationAudit.jsx'))
const WmsIntegration = lazy(() => import('@/pages/System/Integrations/WmsIntegration.jsx'))
const OmsIntegration = lazy(() => import('@/pages/System/Integrations/OmsIntegration.jsx'))
const CrewIntegration = lazy(() => import('@/pages/System/Integrations/CrewIntegration.jsx'))
const FinanceIntegration = lazy(() => import('@/pages/System/Integrations/FinanceIntegration.jsx'))
const MerchantIntegration = lazy(() => import('@/pages/System/Integrations/MerchantIntegration.jsx'))

const integrationsRoutes = (
  <Route path="integrations" element={<MenuGate moduleId="integrations" />}>
    <Route index element={<MenuHome />} />
    <Route path="integration-control-centre/*" element={<MenuPage slug="integration-control-centre" page={ControlCentre} />} />
    <Route path="monitoring-centre/*" element={<MenuPage slug="monitoring-centre" page={MonitoringCentre} />} />
    <Route path="api-monitoring/*" element={<MenuPage slug="api-monitoring" page={ApiMonitoring} />} />
    <Route path="oms-event-log/*" element={<MenuPage slug="oms-event-log" page={OmsEventLog} />} />
    <Route path="event-replay-and-webhooks/*" element={<MenuPage slug="event-replay-and-webhooks" page={EventReplay} />} />
    <Route path="failed-transactions/*" element={<MenuPage slug="failed-transactions" page={FailedTransactions} />} />
    <Route path="offline-sync/*" element={<MenuPage slug="offline-sync" page={OfflineSync} />} />
    <Route path="integration-credentials/*" element={<MenuPage slug="integration-credentials" page={Credentials} />} />
    <Route path="event-schema-versions/*" element={<MenuPage slug="event-schema-versions" page={SchemaVersions} />} />
    <Route path="data-reconciliation/*" element={<MenuPage slug="data-reconciliation" page={DataReconciliation} />} />
    <Route path="integration-audit-log/*" element={<MenuPage slug="integration-audit-log" page={IntegrationAudit} />} />
    <Route path="wms/*" element={<MenuPage slug="wms" page={WmsIntegration} />} />
    <Route path="oms/*" element={<MenuPage slug="oms" page={OmsIntegration} />} />
    <Route path="crew/*" element={<MenuPage slug="crew" page={CrewIntegration} />} />
    <Route path="finance/*" element={<MenuPage slug="finance" page={FinanceIntegration} />} />
    <Route path="merchant-systems/*" element={<MenuPage slug="merchant-systems" page={MerchantIntegration} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default integrationsRoutes
