// Offline & Continuity — 5 sub-menus. Screens live in src/pages/InsightsGovernance/OfflineContinuity/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const OfflineOperations = lazy(() => import('@/pages/InsightsGovernance/OfflineContinuity/OfflineOperations.jsx'))
const OfflineScanning = lazy(() => import('@/pages/InsightsGovernance/OfflineContinuity/OfflineScanning.jsx'))
const EmergencyManifest = lazy(() => import('@/pages/InsightsGovernance/OfflineContinuity/EmergencyManifest.jsx'))
const BackupCommunication = lazy(() => import('@/pages/InsightsGovernance/OfflineContinuity/BackupCommunication.jsx'))
const DisasterRecovery = lazy(() => import('@/pages/InsightsGovernance/OfflineContinuity/DisasterRecovery.jsx'))

const offlineContinuityRoutes = (
  <Route path="offline-continuity" element={<MenuGate moduleId="offline-continuity" />}>
    <Route index element={<MenuHome />} />
    <Route path="offline-operations/*" element={<MenuPage slug="offline-operations" page={OfflineOperations} />} />
    <Route path="offline-scanning/*" element={<MenuPage slug="offline-scanning" page={OfflineScanning} />} />
    <Route path="emergency-manifest/*" element={<MenuPage slug="emergency-manifest" page={EmergencyManifest} />} />
    <Route path="backup-communication/*" element={<MenuPage slug="backup-communication" page={BackupCommunication} />} />
    <Route path="disaster-recovery/*" element={<MenuPage slug="disaster-recovery" page={DisasterRecovery} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default offlineContinuityRoutes
