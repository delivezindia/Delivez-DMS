// Fleet Management — 23 sub-menus. Screens live in src/pages/WorkforceFleet/FleetManagement/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const FleetDashboard = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/FleetDashboard.jsx'))
const VehicleMaster = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/VehicleMaster.jsx'))
const VehicleDetails = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/VehicleDetails.jsx'))
const DailyInspection = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/DailyInspection.jsx'))
const PreventiveMaintenance = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/PreventiveMaintenance.jsx'))
const MaintenanceCalendar = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/MaintenanceCalendar.jsx'))
const JobCards = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/JobCards.jsx'))
const BreakdownDashboard = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/BreakdownDashboard.jsx'))
const ChargingDashboard = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/ChargingDashboard.jsx'))
const ChargingScheduler = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/ChargingScheduler.jsx'))
const BatteryManagement = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/BatteryManagement.jsx'))
const FuelManagement = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/FuelManagement.jsx'))
const TyreManagement = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/TyreManagement.jsx'))
const AccidentManagement = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/AccidentManagement.jsx'))
const InsuranceClaims = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/InsuranceClaims.jsx'))
const GpsDevices = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/GpsDevices.jsx'))
const AssetRecovery = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/AssetRecovery.jsx'))
const VehicleUtilisation = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/VehicleUtilisation.jsx'))
const VehicleReservation = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/VehicleReservation.jsx'))
const TotalCost = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/TotalCost.jsx'))
const Allocation = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/Allocation.jsx'))
const Capacity = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/Capacity.jsx'))
const AssetInventory = lazy(() => import('@/pages/WorkforceFleet/FleetManagement/AssetInventory.jsx'))

const fleetManagementRoutes = (
  <Route path="fleet-management" element={<MenuGate moduleId="fleet-management" />}>
    <Route index element={<MenuHome />} />
    <Route path="fleet-dashboard/*" element={<MenuPage slug="fleet-dashboard" page={FleetDashboard} />} />
    <Route path="vehicle-master/*" element={<MenuPage slug="vehicle-master" page={VehicleMaster} />} />
    <Route path="vehicle-details/*" element={<MenuPage slug="vehicle-details" page={VehicleDetails} />} />
    <Route path="daily-inspection/*" element={<MenuPage slug="daily-inspection" page={DailyInspection} />} />
    <Route path="preventive-maintenance/*" element={<MenuPage slug="preventive-maintenance" page={PreventiveMaintenance} />} />
    <Route path="maintenance-calendar/*" element={<MenuPage slug="maintenance-calendar" page={MaintenanceCalendar} />} />
    <Route path="service-job-cards/*" element={<MenuPage slug="service-job-cards" page={JobCards} />} />
    <Route path="breakdown-dashboard/*" element={<MenuPage slug="breakdown-dashboard" page={BreakdownDashboard} />} />
    <Route path="charging-dashboard/*" element={<MenuPage slug="charging-dashboard" page={ChargingDashboard} />} />
    <Route path="charging-scheduler/*" element={<MenuPage slug="charging-scheduler" page={ChargingScheduler} />} />
    <Route path="battery-management/*" element={<MenuPage slug="battery-management" page={BatteryManagement} />} />
    <Route path="fuel-management/*" element={<MenuPage slug="fuel-management" page={FuelManagement} />} />
    <Route path="tyre-management/*" element={<MenuPage slug="tyre-management" page={TyreManagement} />} />
    <Route path="accident-management/*" element={<MenuPage slug="accident-management" page={AccidentManagement} />} />
    <Route path="insurance-claims/*" element={<MenuPage slug="insurance-claims" page={InsuranceClaims} />} />
    <Route path="gps-devices/*" element={<MenuPage slug="gps-devices" page={GpsDevices} />} />
    <Route path="asset-recovery/*" element={<MenuPage slug="asset-recovery" page={AssetRecovery} />} />
    <Route path="vehicle-utilisation/*" element={<MenuPage slug="vehicle-utilisation" page={VehicleUtilisation} />} />
    <Route path="vehicle-reservation/*" element={<MenuPage slug="vehicle-reservation" page={VehicleReservation} />} />
    <Route path="total-cost-of-ownership/*" element={<MenuPage slug="total-cost-of-ownership" page={TotalCost} />} />
    <Route path="allocation/*" element={<MenuPage slug="allocation" page={Allocation} />} />
    <Route path="capacity/*" element={<MenuPage slug="capacity" page={Capacity} />} />
    <Route path="asset-inventory/*" element={<MenuPage slug="asset-inventory" page={AssetInventory} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default fleetManagementRoutes
