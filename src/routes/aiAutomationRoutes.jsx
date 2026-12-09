// AI & Automation — 21 sub-menus. Screens live in src/pages/InsightsGovernance/AiAutomation/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const Intelligence = lazy(() => import('@/pages/InsightsGovernance/AiAutomation/Intelligence.jsx'))
const AutomationCentre = lazy(() => import('@/pages/InsightsGovernance/AiAutomation/AutomationCentre.jsx'))
const WorkflowBuilder = lazy(() => import('@/pages/InsightsGovernance/AiAutomation/WorkflowBuilder.jsx'))
const SlaRisk = lazy(() => import('@/pages/InsightsGovernance/AiAutomation/SlaRisk.jsx'))
const ApprovalQueue = lazy(() => import('@/pages/InsightsGovernance/AiAutomation/ApprovalQueue.jsx'))
const EnginePage = lazy(() => import('@/pages/InsightsGovernance/AiAutomation/EnginePage.jsx'))
const AiSupport = lazy(() => import('@/pages/InsightsGovernance/AiAutomation/AiSupport.jsx'))
const AiDocs = lazy(() => import('@/pages/InsightsGovernance/AiAutomation/AiDocs.jsx'))

const aiAutomationRoutes = (
  <Route path="ai-automation" element={<MenuGate moduleId="ai-automation" />}>
    <Route index element={<MenuHome />} />
    <Route path="delivez-intelligence/*" element={<MenuPage slug="delivez-intelligence" page={Intelligence} />} />
    <Route path="automation-centre/*" element={<MenuPage slug="automation-centre" page={AutomationCentre} />} />
    <Route path="workflow-builder/*" element={<MenuPage slug="workflow-builder" page={WorkflowBuilder} />} />
    <Route path="sla-risk-prediction/*" element={<MenuPage slug="sla-risk-prediction" page={SlaRisk} />} />
    <Route path="approval-queue/*" element={<MenuPage slug="approval-queue" page={ApprovalQueue} />} />
    <Route path="ai-dispatch/*" element={<MenuPage slug="ai-dispatch" page={EnginePage} props={{ k: 'dispatch' }} />} />
    <Route path="ai-route-planning/*" element={<MenuPage slug="ai-route-planning" page={EnginePage} props={{ k: 'route' }} />} />
    <Route path="ai-eta/*" element={<MenuPage slug="ai-eta" page={EnginePage} props={{ k: 'eta' }} />} />
    <Route path="ai-demand-forecasting/*" element={<MenuPage slug="ai-demand-forecasting" page={EnginePage} props={{ k: 'demand' }} />} />
    <Route path="ai-hub-capacity/*" element={<MenuPage slug="ai-hub-capacity" page={EnginePage} props={{ k: 'hub' }} />} />
    <Route path="ai-rto-prediction/*" element={<MenuPage slug="ai-rto-prediction" page={EnginePage} props={{ k: 'rto' }} />} />
    <Route path="ai-ndr-resolution/*" element={<MenuPage slug="ai-ndr-resolution" page={EnginePage} props={{ k: 'ndr' }} />} />
    <Route path="ai-address-correction/*" element={<MenuPage slug="ai-address-correction" page={EnginePage} props={{ k: 'addr' }} />} />
    <Route path="ai-fraud-detection/*" element={<MenuPage slug="ai-fraud-detection" page={EnginePage} props={{ k: 'fraud' }} />} />
    <Route path="ai-pod-verification/*" element={<MenuPage slug="ai-pod-verification" page={EnginePage} props={{ k: 'pod' }} />} />
    <Route path="ai-fleet-maintenance/*" element={<MenuPage slug="ai-fleet-maintenance" page={EnginePage} props={{ k: 'fleet' }} />} />
    <Route path="ai-workforce-planning/*" element={<MenuPage slug="ai-workforce-planning" page={EnginePage} props={{ k: 'work' }} />} />
    <Route path="ai-cost-optimisation/*" element={<MenuPage slug="ai-cost-optimisation" page={EnginePage} props={{ k: 'cost' }} />} />
    <Route path="ai-customer-support/*" element={<MenuPage slug="ai-customer-support" page={AiSupport} />} />
    <Route path="ai-network-planning/*" element={<MenuPage slug="ai-network-planning" page={EnginePage} props={{ k: 'net' }} />} />
    <Route path="ai-document-processing/*" element={<MenuPage slug="ai-document-processing" page={AiDocs} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default aiAutomationRoutes
