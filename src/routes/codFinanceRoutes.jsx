// COD & Finance — 19 sub-menus. Screens live in src/pages/FinanceCustomers/CodFinance/
import { lazy } from 'react'
import { Route } from 'react-router-dom'
import NotFound from '@/pages/NotFound.jsx'
import { MenuGate, MenuHome, MenuPage } from './MenuRoute.jsx'

const CodControl = lazy(() => import('@/pages/FinanceCustomers/CodFinance/CodControl.jsx'))
const UnitEconomics = lazy(() => import('@/pages/FinanceCustomers/CodFinance/UnitEconomics.jsx'))
const DeliveryCosting = lazy(() => import('@/pages/FinanceCustomers/CodFinance/DeliveryCosting.jsx'))
const TripProfitability = lazy(() => import('@/pages/FinanceCustomers/CodFinance/TripProfitability.jsx'))
const HubProfitability = lazy(() => import('@/pages/FinanceCustomers/CodFinance/HubProfitability.jsx'))
const BusinessProfitability = lazy(() => import('@/pages/FinanceCustomers/CodFinance/BusinessProfitability.jsx'))
const CodCollections = lazy(() => import('@/pages/FinanceCustomers/CodFinance/CodCollections.jsx'))
const CrewCash = lazy(() => import('@/pages/FinanceCustomers/CodFinance/CrewCash.jsx'))
const HubCash = lazy(() => import('@/pages/FinanceCustomers/CodFinance/HubCash.jsx'))
const BankDeposits = lazy(() => import('@/pages/FinanceCustomers/CodFinance/BankDeposits.jsx'))
const Reconciliation = lazy(() => import('@/pages/FinanceCustomers/CodFinance/Reconciliation.jsx'))
const BillingEvents = lazy(() => import('@/pages/FinanceCustomers/CodFinance/BillingEvents.jsx'))
const VaultIntegration = lazy(() => import('@/pages/FinanceCustomers/CodFinance/VaultIntegration.jsx'))
const MerchantSettlements = lazy(() => import('@/pages/FinanceCustomers/CodFinance/MerchantSettlements.jsx'))
const CustomerBilling = lazy(() => import('@/pages/FinanceCustomers/CodFinance/CustomerBilling.jsx'))
const CreditManagement = lazy(() => import('@/pages/FinanceCustomers/CodFinance/CreditManagement.jsx'))
const Claims = lazy(() => import('@/pages/FinanceCustomers/CodFinance/Claims.jsx'))
const RevenueLeakage = lazy(() => import('@/pages/FinanceCustomers/CodFinance/RevenueLeakage.jsx'))
const CostAllocation = lazy(() => import('@/pages/FinanceCustomers/CodFinance/CostAllocation.jsx'))

const codFinanceRoutes = (
  <Route path="cod-finance" element={<MenuGate moduleId="cod-finance" />}>
    <Route index element={<MenuHome />} />
    <Route path="cod-control-centre/*" element={<MenuPage slug="cod-control-centre" page={CodControl} />} />
    <Route path="unit-economics/*" element={<MenuPage slug="unit-economics" page={UnitEconomics} />} />
    <Route path="delivery-costing/*" element={<MenuPage slug="delivery-costing" page={DeliveryCosting} />} />
    <Route path="trip-profitability/*" element={<MenuPage slug="trip-profitability" page={TripProfitability} />} />
    <Route path="hub-profitability/*" element={<MenuPage slug="hub-profitability" page={HubProfitability} />} />
    <Route path="business-profitability/*" element={<MenuPage slug="business-profitability" page={BusinessProfitability} />} />
    <Route path="cod-collections/*" element={<MenuPage slug="cod-collections" page={CodCollections} />} />
    <Route path="crew-cash-custody/*" element={<MenuPage slug="crew-cash-custody" page={CrewCash} />} />
    <Route path="hub-cash-custody/*" element={<MenuPage slug="hub-cash-custody" page={HubCash} />} />
    <Route path="bank-deposits/*" element={<MenuPage slug="bank-deposits" page={BankDeposits} />} />
    <Route path="reconciliation/*" element={<MenuPage slug="reconciliation" page={Reconciliation} />} />
    <Route path="billing-events/*" element={<MenuPage slug="billing-events" page={BillingEvents} />} />
    <Route path="vault-integration/*" element={<MenuPage slug="vault-integration" page={VaultIntegration} />} />
    <Route path="merchant-settlements/*" element={<MenuPage slug="merchant-settlements" page={MerchantSettlements} />} />
    <Route path="customer-billing/*" element={<MenuPage slug="customer-billing" page={CustomerBilling} />} />
    <Route path="credit-management/*" element={<MenuPage slug="credit-management" page={CreditManagement} />} />
    <Route path="claims/*" element={<MenuPage slug="claims" page={Claims} />} />
    <Route path="revenue-leakage/*" element={<MenuPage slug="revenue-leakage" page={RevenueLeakage} />} />
    <Route path="internal-cost-allocation/*" element={<MenuPage slug="internal-cost-allocation" page={CostAllocation} />} />
    <Route path="*" element={<NotFound />} />
  </Route>
)

export default codFinanceRoutes
