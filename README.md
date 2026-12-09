# Delivez DMS (frontend)

React + Vite + Tailwind. 34 menus in 7 menu groups, as in the DMS Module Guide. Folder structure and
per-menu route files follow the Inventory panel (`../frontend`); colours and theme follow the DMS
reference artifact (dark header and scope bar, black rail, yellow #FFCC00, red #D40511).

```
npm install
cp .env.example .env
npm run dev
```

## Structure

```
src/
  App.jsx, main.jsx
  routes/
    AppRoutes.jsx              binds every menu route file below (login guard + MainLayout)
    MenuRoute.jsx              MenuGate (role access, lazy loading), MenuHome, MenuPage
    <menu>Routes.jsx           one file per menu, one <Route> per sub-menu (34 files)
  pages/
    <Group>/<Menu>/            one folder per menu, e.g. pages/OrderToDelivery/DeliveryManagement/
      <Screen>.jsx             one file per sub-menu screen (AllDeliveries.jsx, BulkUpload.jsx …)
      components/              parts used only by this menu (shared.jsx, parts.jsx …)
      services/                this menu's dummy-data store and API stub
    Auth/Login.jsx, NotFound.jsx
  components/
    layout/                    MainLayout, Header (dark bar + sidebar button), HeaderSearch, HeaderPanels, ScopeBar
    sidebar/                   Navigation (black rail; hidden/shown by the header button, drawer on phones)
    ui/                        Card, Kpis, Table, Button, Modal, PageHead, Tabs, Toast …
    common/, auth/, shipment/
  config/                      modules.js (menu tree), permissions, roles, scope, env
  context/                     Auth, Scope, AppProviders
  data/                        cross-menu dummy data (network, hubs, fleet, security …)
  services/, hooks/, utils/, constants/, styles/
```

Groups: `Overview`, `OrderToDelivery`, `BusinessServices`, `WorkforceFleet`, `FinanceCustomers`,
`InsightsGovernance`, `System`.

To add a sub-menu: add its name in `config/modules.js`, create the screen in the menu's folder under
`src/pages/`, and add a `<Route>` for it in that menu's `src/routes/<menu>Routes.jsx`.
To add a menu: also create its `<menu>Routes.jsx` and bind it in `routes/AppRoutes.jsx`.
