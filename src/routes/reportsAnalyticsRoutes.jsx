// Reports & Analytics — 7 sub-menus. Screens live in src/pages/InsightsGovernance/ReportsAnalytics/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const BusinessComparison = lazy(() => import('@/pages/InsightsGovernance/ReportsAnalytics/BusinessComparison.jsx'))
const ReportLibrary = lazy(() => import('@/pages/InsightsGovernance/ReportsAnalytics/ReportLibrary.jsx'))
const CustomReportBuilder = lazy(() => import('@/pages/InsightsGovernance/ReportsAnalytics/CustomReportBuilder.jsx'))
const SlaReport = lazy(() => import('@/pages/InsightsGovernance/ReportsAnalytics/SlaReport.jsx'))
const UtilisationReport = lazy(() => import('@/pages/InsightsGovernance/ReportsAnalytics/UtilisationReport.jsx'))
const CostReport = lazy(() => import('@/pages/InsightsGovernance/ReportsAnalytics/CostReport.jsx'))
const ProductivityReport = lazy(() => import('@/pages/InsightsGovernance/ReportsAnalytics/ProductivityReport.jsx'))

const reportsAnalyticsRoutes = (
  <Route path="reports-analytics" element={<MenuGate moduleId="reports-analytics" />}>
    <Route index element={<MenuHome />} />
    <Route path="business-comparison/*" element={<MenuPage slug="business-comparison" page={BusinessComparison} />} />
    <Route path="report-library/*" element={<MenuPage slug="report-library" page={ReportLibrary} />} />
    <Route path="custom-report-builder/*" element={<MenuPage slug="custom-report-builder" page={CustomReportBuilder} />} />
    <Route path="sla/*" element={<MenuPage slug="sla" page={SlaReport} />} />
    <Route path="utilisation/*" element={<MenuPage slug="utilisation" page={UtilisationReport} />} />
    <Route path="cost/*" element={<MenuPage slug="cost" page={CostReport} />} />
    <Route path="productivity/*" element={<MenuPage slug="productivity" page={ProductivityReport} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default reportsAnalyticsRoutes
