// Specialized Services — 18 sub-menus. Screens live in src/pages/BusinessServices/SpecializedServices/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const ServiceCatalogue = lazy(() => import('@/pages/BusinessServices/SpecializedServices/ServiceCatalogue.jsx'))
const ServiceConsole = lazy(() => import('@/pages/BusinessServices/SpecializedServices/ServiceConsole.jsx'))
const ColdChainMonitor = lazy(() => import('@/pages/BusinessServices/SpecializedServices/ColdChainMonitor.jsx'))
const ServicePage = lazy(() => import('@/pages/BusinessServices/SpecializedServices/components/ServicePage.jsx'))
const WorkflowConfig = lazy(() => import('@/pages/BusinessServices/SpecializedServices/WorkflowConfig.jsx'))

const specializedServicesRoutes = (
  <Route path="specialized-services" element={<MenuGate moduleId="specialized-services" />}>
    <Route index element={<MenuHome />} />
    <Route path="service-catalogue/*" element={<MenuPage slug="service-catalogue" page={ServiceCatalogue} />} />
    <Route path="service-console/*" element={<MenuPage slug="service-console" page={ServiceConsole} />} />
    <Route path="cold-chain-monitor/*" element={<MenuPage slug="cold-chain-monitor" page={ColdChainMonitor} />} />
    <Route path="cold-chain/*" element={<MenuPage slug="cold-chain" page={ServicePage} props={{ k: 'cold' }} />} />
    <Route path="medical-and-pharma/*" element={<MenuPage slug="medical-and-pharma" page={ServicePage} props={{ k: 'med' }} />} />
    <Route path="fragile-and-white-glove/*" element={<MenuPage slug="fragile-and-white-glove" page={ServicePage} props={{ k: 'fragile' }} />} />
    <Route path="high-value-secure/*" element={<MenuPage slug="high-value-secure" page={ServicePage} props={{ k: 'hv' }} />} />
    <Route path="industrial/*" element={<MenuPage slug="industrial" page={ServicePage} props={{ k: 'ind' }} />} />
    <Route path="event-and-exhibition/*" element={<MenuPage slug="event-and-exhibition" page={ServicePage} props={{ k: 'event' }} />} />
    <Route path="confidential-documents/*" element={<MenuPage slug="confidential-documents" page={ServicePage} props={{ k: 'conf' }} />} />
    <Route path="it-asset-delivery/*" element={<MenuPage slug="it-asset-delivery" page={ServicePage} props={{ k: 'it' }} />} />
    <Route path="hand-carry/*" element={<MenuPage slug="hand-carry" page={ServicePage} props={{ k: 'hand' }} />} />
    <Route path="next-flight-out/*" element={<MenuPage slug="next-flight-out" page={ServicePage} props={{ k: 'nfo' }} />} />
    <Route path="critical-spare-parts/*" element={<MenuPage slug="critical-spare-parts" page={ServicePage} props={{ k: 'spare' }} />} />
    <Route path="hybrid-drone/*" element={<MenuPage slug="hybrid-drone" page={ServicePage} props={{ k: 'drone' }} />} />
    <Route path="packers-and-movers/*" element={<MenuPage slug="packers-and-movers" page={ServicePage} props={{ k: 'pm' }} />} />
    <Route path="airport-luggage/*" element={<MenuPage slug="airport-luggage" page={ServicePage} props={{ k: 'lug' }} />} />
    <Route path="workflow-configuration/*" element={<MenuPage slug="workflow-configuration" page={WorkflowConfig} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default specializedServicesRoutes
