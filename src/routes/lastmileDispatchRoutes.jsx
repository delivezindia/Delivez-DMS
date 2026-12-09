// Last-mile Dispatch — 8 sub-menus. Screens live in src/pages/OrderToDelivery/LastMileDispatch/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const DispatchWorkspace = lazy(() => import('@/pages/OrderToDelivery/LastMileDispatch/DispatchWorkspace.jsx'))
const PendingAllocation = lazy(() => import('@/pages/OrderToDelivery/LastMileDispatch/PendingAllocation.jsx'))
const AutoDispatch = lazy(() => import('@/pages/OrderToDelivery/LastMileDispatch/AutoDispatch.jsx'))
const DispatchApproval = lazy(() => import('@/pages/OrderToDelivery/LastMileDispatch/DispatchApproval.jsx'))
const Reassignment = lazy(() => import('@/pages/OrderToDelivery/LastMileDispatch/Reassignment.jsx'))
const DispatchMonitor = lazy(() => import('@/pages/OrderToDelivery/LastMileDispatch/DispatchMonitor.jsx'))
const ManualDispatch = lazy(() => import('@/pages/OrderToDelivery/LastMileDispatch/ManualDispatch.jsx'))
const RidersOnRun = lazy(() => import('@/pages/OrderToDelivery/LastMileDispatch/RidersOnRun.jsx'))

const lastmileDispatchRoutes = (
  <Route path="lastmile-dispatch" element={<MenuGate moduleId="lastmile-dispatch" />}>
    <Route index element={<MenuHome />} />
    <Route path="dispatch-workspace/*" element={<MenuPage slug="dispatch-workspace" page={DispatchWorkspace} />} />
    <Route path="pending-allocation/*" element={<MenuPage slug="pending-allocation" page={PendingAllocation} />} />
    <Route path="auto-dispatch/*" element={<MenuPage slug="auto-dispatch" page={AutoDispatch} />} />
    <Route path="dispatch-approval/*" element={<MenuPage slug="dispatch-approval" page={DispatchApproval} />} />
    <Route path="reassignment/*" element={<MenuPage slug="reassignment" page={Reassignment} />} />
    <Route path="dispatch-monitor/*" element={<MenuPage slug="dispatch-monitor" page={DispatchMonitor} />} />
    <Route path="manual-dispatch/*" element={<MenuPage slug="manual-dispatch" page={ManualDispatch} />} />
    <Route path="riders-on-run/*" element={<MenuPage slug="riders-on-run" page={RidersOnRun} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default lastmileDispatchRoutes
