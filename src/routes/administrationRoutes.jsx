// Administration — 21 sub-menus. Screens live in src/pages/System/Administration/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const RoleAccess = lazy(() => import('@/pages/System/Administration/RoleAccess.jsx'))
const Permissions = lazy(() => import('@/pages/System/Administration/Permissions.jsx'))
const Rules = lazy(() => import('@/pages/System/Administration/Rules.jsx'))
const Configurations = lazy(() => import('@/pages/System/Administration/Configurations.jsx'))
const ApiReference = lazy(() => import('@/pages/System/Administration/ApiReference.jsx'))
const OrgSettings = lazy(() => import('@/pages/System/Administration/OrgSettings.jsx'))
const UserManagement = lazy(() => import('@/pages/System/Administration/UserManagement.jsx'))
const ApprovalPolicies = lazy(() => import('@/pages/System/Administration/ApprovalPolicies.jsx'))
const CustomFields = lazy(() => import('@/pages/System/Administration/CustomFields.jsx'))
const WorkflowConfig = lazy(() => import('@/pages/System/Administration/WorkflowConfig.jsx'))
const SlaConfig = lazy(() => import('@/pages/System/Administration/SlaConfig.jsx'))
const Branding = lazy(() => import('@/pages/System/Administration/Branding.jsx'))
const NotificationSettings = lazy(() => import('@/pages/System/Administration/NotificationSettings.jsx'))
const FeatureFlags = lazy(() => import('@/pages/System/Administration/FeatureFlags.jsx'))
const DataRetention = lazy(() => import('@/pages/System/Administration/DataRetention.jsx'))
const SystemHealth = lazy(() => import('@/pages/System/Administration/SystemHealth.jsx'))
const BackupRecovery = lazy(() => import('@/pages/System/Administration/BackupRecovery.jsx'))
const Localisation = lazy(() => import('@/pages/System/Administration/Localisation.jsx'))
const StatusSystem = lazy(() => import('@/pages/System/Administration/StatusSystem.jsx'))
const RecordActions = lazy(() => import('@/pages/System/Administration/RecordActions.jsx'))
const UiStates = lazy(() => import('@/pages/System/Administration/UiStates.jsx'))

const administrationRoutes = (
  <Route path="administration" element={<MenuGate moduleId="administration" />}>
    <Route index element={<MenuHome />} />
    <Route path="role-based-access/*" element={<MenuPage slug="role-based-access" page={RoleAccess} />} />
    <Route path="permissions/*" element={<MenuPage slug="permissions" page={Permissions} />} />
    <Route path="rules/*" element={<MenuPage slug="rules" page={Rules} />} />
    <Route path="configurations/*" element={<MenuPage slug="configurations" page={Configurations} />} />
    <Route path="api-reference/*" element={<MenuPage slug="api-reference" page={ApiReference} />} />
    <Route path="organisation-settings/*" element={<MenuPage slug="organisation-settings" page={OrgSettings} />} />
    <Route path="user-management/*" element={<MenuPage slug="user-management" page={UserManagement} />} />
    <Route path="approval-policies/*" element={<MenuPage slug="approval-policies" page={ApprovalPolicies} />} />
    <Route path="custom-fields/*" element={<MenuPage slug="custom-fields" page={CustomFields} />} />
    <Route path="workflow-configuration/*" element={<MenuPage slug="workflow-configuration" page={WorkflowConfig} />} />
    <Route path="sla-configuration/*" element={<MenuPage slug="sla-configuration" page={SlaConfig} />} />
    <Route path="branding/*" element={<MenuPage slug="branding" page={Branding} />} />
    <Route path="notification-settings/*" element={<MenuPage slug="notification-settings" page={NotificationSettings} />} />
    <Route path="feature-flags/*" element={<MenuPage slug="feature-flags" page={FeatureFlags} />} />
    <Route path="data-retention/*" element={<MenuPage slug="data-retention" page={DataRetention} />} />
    <Route path="system-health/*" element={<MenuPage slug="system-health" page={SystemHealth} />} />
    <Route path="backup-and-recovery/*" element={<MenuPage slug="backup-and-recovery" page={BackupRecovery} />} />
    <Route path="localisation/*" element={<MenuPage slug="localisation" page={Localisation} />} />
    <Route path="status-system/*" element={<MenuPage slug="status-system" page={StatusSystem} />} />
    <Route path="record-actions/*" element={<MenuPage slug="record-actions" page={RecordActions} />} />
    <Route path="ui-states/*" element={<MenuPage slug="ui-states" page={UiStates} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default administrationRoutes
