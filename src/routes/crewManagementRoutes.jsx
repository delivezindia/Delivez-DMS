// Crew Management — 22 sub-menus. Screens live in src/pages/WorkforceFleet/CrewManagement/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const CrewDirectory = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/CrewDirectory.jsx'))
const CrewProfile = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/CrewProfile.jsx'))
const ShiftCalendar = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/ShiftCalendar.jsx'))
const RosterCreation = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/RosterCreation.jsx'))
const AttendanceMonitor = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/AttendanceMonitor.jsx'))
const ShiftReplacement = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/ShiftReplacement.jsx'))
const Overtime = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/Overtime.jsx'))
const WorkforceDemand = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/WorkforceDemand.jsx'))
const WorkloadBalancing = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/WorkloadBalancing.jsx'))
const LeaveIntegration = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/LeaveIntegration.jsx'))
const PayrollRecon = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/PayrollRecon.jsx'))
const AttendanceIdentity = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/AttendanceIdentity.jsx'))
const RosterPlanning = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/RosterPlanning.jsx'))
const WorkingHours = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/WorkingHours.jsx'))
const Performance = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/Performance.jsx'))
const Training = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/Training.jsx'))
const SafetyManagement = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/SafetyManagement.jsx'))
const AssetAllocation = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/AssetAllocation.jsx'))
const VehicleCustody = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/VehicleCustody.jsx'))
const Compliance = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/Compliance.jsx'))
const EmployeeRecords = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/EmployeeRecords.jsx'))
const CrewAppSync = lazy(() => import('@/pages/WorkforceFleet/CrewManagement/CrewAppSync.jsx'))

const crewManagementRoutes = (
  <Route path="crew-management" element={<MenuGate moduleId="crew-management" />}>
    <Route index element={<MenuHome />} />
    <Route path="crew-directory/*" element={<MenuPage slug="crew-directory" page={CrewDirectory} />} />
    <Route path="crew-profile/*" element={<MenuPage slug="crew-profile" page={CrewProfile} />} />
    <Route path="shift-calendar/*" element={<MenuPage slug="shift-calendar" page={ShiftCalendar} />} />
    <Route path="roster-creation/*" element={<MenuPage slug="roster-creation" page={RosterCreation} />} />
    <Route path="attendance-monitor/*" element={<MenuPage slug="attendance-monitor" page={AttendanceMonitor} />} />
    <Route path="shift-replacement/*" element={<MenuPage slug="shift-replacement" page={ShiftReplacement} />} />
    <Route path="overtime/*" element={<MenuPage slug="overtime" page={Overtime} />} />
    <Route path="workforce-demand/*" element={<MenuPage slug="workforce-demand" page={WorkforceDemand} />} />
    <Route path="workload-balancing/*" element={<MenuPage slug="workload-balancing" page={WorkloadBalancing} />} />
    <Route path="leave-integration/*" element={<MenuPage slug="leave-integration" page={LeaveIntegration} />} />
    <Route path="payroll-reconciliation/*" element={<MenuPage slug="payroll-reconciliation" page={PayrollRecon} />} />
    <Route path="attendance-and-identity/*" element={<MenuPage slug="attendance-and-identity" page={AttendanceIdentity} />} />
    <Route path="roster-planning/*" element={<MenuPage slug="roster-planning" page={RosterPlanning} />} />
    <Route path="working-hours-and-limits/*" element={<MenuPage slug="working-hours-and-limits" page={WorkingHours} />} />
    <Route path="performance/*" element={<MenuPage slug="performance" page={Performance} />} />
    <Route path="training/*" element={<MenuPage slug="training" page={Training} />} />
    <Route path="safety-management/*" element={<MenuPage slug="safety-management" page={SafetyManagement} />} />
    <Route path="asset-allocation/*" element={<MenuPage slug="asset-allocation" page={AssetAllocation} />} />
    <Route path="vehicle-custody/*" element={<MenuPage slug="vehicle-custody" page={VehicleCustody} />} />
    <Route path="compliance/*" element={<MenuPage slug="compliance" page={Compliance} />} />
    <Route path="employee-records/*" element={<MenuPage slug="employee-records" page={EmployeeRecords} />} />
    <Route path="crew-app-sync/*" element={<MenuPage slug="crew-app-sync" page={CrewAppSync} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default crewManagementRoutes
