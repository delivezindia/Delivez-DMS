// Sidebar: 7 menu groups → 34 modules → sub-menus (matches the DMS reference panel).
// Each sub-menu becomes the route /<module-id>/<slug>; the first one is the module's home.
import {
  BadgeCheck, Bike, Boxes, CalendarRange, Car, CarFront, ChartColumn, Container, Database, FileCheck,
  Headset, IndianRupee, MapPin, Network, PackageCheck, PackagePlus, Plug, RadioTower, Route, Settings,
  ShieldAlert, ShoppingBag, Snowflake, Sofa, Sparkles, Store, TriangleAlert, Truck, Undo2, UserCog,
  Users, Warehouse, WifiOff, Zap,
} from 'lucide-react'

const RAW = [
  ['Overview', [
    ['control-tower', 'Control Tower', RadioTower, ['Network overview', 'National dashboard', 'Regional dashboard', 'City dashboard', 'Business dashboard', 'Hub dashboard', 'Operations war room', 'Alert centre', 'Notifications & approvals']],
  ]],
  ['Order to delivery', [
    ['delivery-management', 'Delivery Management', PackageCheck, ['Delivery lifecycle', 'All deliveries', 'Create delivery', 'Scheduled deliveries', 'Slot management', 'Address intelligence', 'Bulk upload', 'Labels & documents']],
    ['pickup-management', 'Pickup Management', PackagePlus, ['Pickup dashboard', 'Pickup requests', 'Scheduled pickups', 'Bulk pickup', 'Pickup verification', 'Failed pickups', 'Merchant readiness', 'First-mile collection']],
    ['planning', 'Planning', CalendarRange, ['Planning', 'Shipment planner', 'Calendar', 'Shipment builder', 'Shipment pool', 'Pooling engine', 'Route builder', 'Optimization engine']],
    ['network-planning', 'Network Planning', Network, ['Serviceability', 'Capacity planning', 'Delivery promise', 'Demand forecasting', 'Order orchestration', 'Network planning']],
    ['hub-operations', 'Hub Operations', Warehouse, ['Hub dashboard', 'Hub master', 'Inbound and outbound scanning', 'Warehouse handover', 'Inbound receiving', 'Unloading', 'Sorting', 'Cross-docking', 'Staging', 'Outbound', 'Manifest management', 'Trip manifest', 'Hub transfer', 'Gate and yard workflow', 'Yard management', 'Dock management', 'Hub capacity', 'Hub inventory', 'Hub discrepancies', 'Returns', 'Stock transfers']],
    ['courier-bags', 'Courier Bags', ShoppingBag, ['Bag dashboard', 'Create bag', 'Bag filling', 'Bag sealing', 'Bag manifest', 'Bag transfer', 'Bag receiving', 'De-bagging', 'Misroute management', 'Bag inventory', 'Bag investigation', 'Nested bags and master containers', 'Custody trail', 'Bag lifecycle', 'Build board', 'Dynamic routing', 'Bag ageing']],
    ['outbound-dispatch', 'Outbound Dispatch', Truck, ['Outbound overview', 'Dispatch planning', 'Bag management', 'Load management', 'Dispatch readiness', 'Dispatch execution']],
    ['resource-assignment', 'Resource Assignment', UserCog, ['Assignment overview', 'Vehicle matching', 'Driver assignment', 'AWB / carrier booking']],
    ['transport-management', 'Transport Management', Container, ['Transport overview', 'First-mile operations', 'Middle-mile operations', 'Line-haul operations', 'Line-haul & feeder trips', 'Last-mile operations', 'Trip creation', 'Trip management', 'Trip monitoring', 'Load planning', 'Vehicle load simulator', 'Backhaul', 'Milk-run planning', 'Transport documentation', 'Trip closure', 'Trip expenses', 'Transport scheduling', 'Driver relay', 'Freight consolidation', 'Empty km reduction', 'Multi-modal']],
    ['lastmile-dispatch', 'Last-mile Dispatch', Bike, ['Dispatch workspace', 'Pending allocation', 'Auto-dispatch', 'Dispatch approval', 'Reassignment', 'Dispatch monitor', 'Manual dispatch', 'Riders on run']],
    ['routing-engine', 'Routing Engine', Route, ['Routing rule studio', 'Run sheet routes', 'Run sheet optimiser', 'Dynamic routing', 'Hub routing', 'Route templates', 'Route deviation', 'Simulation', 'Rule versioning', 'Multi-stop delivery']],
    ['live-tracking', 'Live Tracking', MapPin, ['Live map', 'Crew location', 'Shipment tracking', 'Geofencing']],
    ['pod-compliance', 'POD & Compliance', FileCheck, ['POD configuration', 'OTP', 'Signatures', 'Photographs', 'Chain of custody']],
    ['exceptions-ndr', 'Exceptions & NDR', TriangleAlert, ['Exception cases', 'Workflow simulator', 'Failed deliveries', 'Reattempts', 'Customer responses', 'Shipment interception']],
    ['returns-rto', 'Returns & RTO', Undo2, ['Return dashboard', 'Return authorisation', 'Reverse pickup', 'Return quality check', 'RTO approval', 'Return routing', 'Return receiving', 'WMS handover', 'Financial reconciliation', 'Return closure', 'Returns and exchanges']],
  ]],
  ['Business services', [
    ['specialized-services', 'Specialized Services', Snowflake, ['Service catalogue', 'Service console', 'Cold chain monitor', 'Cold Chain', 'Medical & Pharma', 'Fragile & White Glove', 'High-Value Secure', 'Industrial', 'Event & Exhibition', 'Confidential Documents', 'IT Asset Delivery', 'Hand Carry', 'Next Flight Out', 'Critical Spare Parts', 'Hybrid Drone', 'Packers & Movers', 'Airport Luggage', 'Workflow configuration']],
    ['delivez-move', 'Delivez Move', Sofa, ['Move board', 'Site survey', 'Moving inventory', 'Packing planner', 'Labour planning', 'Vehicle planning', 'Loading checklist', 'Transit', 'Unloading', 'Installation', 'Relocation closure']],
    ['delivez-go', 'Delivez Go', Car, ['Booking dashboard', 'Booking details', 'Driver allocation', 'Vehicle matching', 'Trip management', 'Waiting-time monitor', 'Additional charges', 'Trip verification', 'Trip closure']],
    ['delivez-now', 'Delivez Now', Zap, ['Live order queue', 'Merchant preparation', 'Pickup readiness', 'Rider dispatch', 'Order batching', 'Live delivery', 'Merchant delays', 'Delivery verification', 'Failed delivery']],
    ['delivez-local', 'Delivez Local', Store, ['Merchant pickup board', 'B2B shipment board', 'Bulk dispatch', 'Multi-merchant collections', 'Delivery scheduling', 'Handover verification', 'Merchant reconciliation']],
    ['delivez-one', 'Delivez One', Boxes, ['Personal delivery']],
  ]],
  ['Workforce and fleet', [
    ['crew-management', 'Crew Management', Users, ['Crew directory', 'Crew profile', 'Shift calendar', 'Roster creation', 'Attendance monitor', 'Shift replacement', 'Overtime', 'Workforce demand', 'Workload balancing', 'Leave integration', 'Payroll reconciliation', 'Attendance & identity', 'Roster planning', 'Working hours & limits', 'Performance', 'Training', 'Safety management', 'Asset allocation', 'Vehicle custody', 'Compliance', 'Employee records', 'Crew app sync']],
    ['fleet-management', 'Fleet Management', CarFront, ['Fleet dashboard', 'Vehicle master', 'Vehicle details', 'Daily inspection', 'Preventive maintenance', 'Maintenance calendar', 'Service job cards', 'Breakdown dashboard', 'Charging dashboard', 'Charging scheduler', 'Battery management', 'Fuel management', 'Tyre management', 'Accident management', 'Insurance claims', 'GPS devices', 'Asset recovery', 'Vehicle utilisation', 'Vehicle reservation', 'Total cost of ownership', 'Allocation', 'Capacity', 'Asset inventory']],
  ]],
  ['Finance and customers', [
    ['cod-finance', 'COD & Finance', IndianRupee, ['COD control centre', 'Unit economics', 'Delivery costing', 'Trip profitability', 'Hub profitability', 'Business profitability', 'COD collections', 'Crew cash custody', 'Hub cash custody', 'Bank deposits', 'Reconciliation', 'Billing events', 'Vault integration', 'Merchant settlements', 'Customer billing', 'Credit management', 'Claims', 'Revenue leakage', 'Internal cost allocation']],
    ['customer-experience', 'Customer Experience', Headset, ['Customer lookup', 'Support inbox', 'Shipment support', 'Unified tracking', 'Live delivery ETA', 'Delivery preferences', 'Rescheduling', 'Address amendment', 'Contact masking', 'Communication centre', 'Feedback', 'Complaints', 'Claims', 'Escalation management', 'Delivery accessibility', 'SMS', 'WhatsApp', 'Email', ['Notifications', 'push-notifications']]],
  ]],
  ['Insights and governance', [
    ['reports-analytics', 'Reports & Analytics', ChartColumn, ['Business comparison', 'Report library', 'Custom report builder', 'SLA', 'Utilisation', 'Cost', 'Productivity']],
    ['ai-automation', 'AI & Automation', Sparkles, ['Delivez Intelligence', 'Automation centre', 'Workflow builder', 'SLA risk prediction', 'Approval queue', 'AI Dispatch', 'AI Route Planning', 'AI ETA', 'AI Demand Forecasting', 'AI Hub Capacity', 'AI RTO Prediction', 'AI NDR Resolution', 'AI Address Correction', 'AI Fraud Detection', 'AI POD Verification', 'AI Fleet Maintenance', 'AI Workforce Planning', 'AI Cost Optimisation', 'AI Customer Support', 'AI Network Planning', 'AI Document Processing']],
    ['quality-compliance', 'Quality & Compliance', BadgeCheck, ['Quality assurance centre', 'Shipment QC', 'Vehicle QC', 'Hub QC', 'Crew QC', 'Cold-chain QC', 'Documentation QC', 'SOP library', 'Audit scheduling', 'Audit checklists', 'Nonconformance reports', 'Corrective and preventive actions', 'Incident investigations', 'Document expiry tracking', 'Training requirements', 'Quality performance reports', 'Compliance calendar']],
    ['security-risk', 'Security & Risk', ShieldAlert, ['Fraud dashboard', 'POD integrity', 'Access monitoring', 'Audit trail', 'Shipment security', 'GPS spoofing', 'Fake delivery detection', 'COD fraud', 'Duplicate shipments', 'Device security', 'Geofence validation', 'Sensitive cargo', 'Maker-checker', 'Data privacy', 'Incident management', 'Emergency response', 'Business continuity']],
    ['offline-continuity', 'Offline & Continuity', WifiOff, ['Offline operations', 'Offline scanning', 'Emergency manifest', 'Backup communication', 'Disaster recovery']],
  ]],
  ['System', [
    ['integrations', 'Integrations', Plug, ['Integration control centre', 'Monitoring centre', 'API monitoring', 'OMS event log', 'Event replay & webhooks', 'Failed transactions', 'Offline sync', 'Integration credentials', 'Event schema versions', 'Data reconciliation', 'Integration audit log', 'WMS', 'OMS', 'Crew', 'Finance', 'Merchant systems']],
    ['master-data', 'Master Data', Database, ['Master data overview', 'Master records']],
    ['administration', 'Administration', Settings, ['Role-based access', 'Permissions', 'Rules', 'Configurations', 'API reference', 'Organisation settings', 'User management', 'Approval policies', 'Custom fields', 'Workflow configuration', 'SLA configuration', 'Branding', 'Notification settings', 'Feature flags', 'Data retention', 'System health', 'Backup and recovery', 'Localisation', 'Status system', 'Record actions', 'UI states']],
  ]],
]

export const slugify = (s) =>
  s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export const MENU_GROUPS = RAW.map(([name, mods]) => ({
  id: slugify(name),
  name,
  modules: mods.map(([id, label, icon, subs]) => ({
    id,
    name: label,
    path: `/${id}`,
    icon,
    // A sub-menu is a label, or [label, slug] when the label differs from its route.
    subs: subs.map((s) => {
      const [name, slug] = Array.isArray(s) ? s : [s, slugify(s)]
      return { name, slug, path: `/${id}/${slug}` }
    }),
  })),
}))

export const ALL_MODULES = MENU_GROUPS.flatMap((g) =>
  g.modules.map((m) => ({ ...m, group: g.id, groupName: g.name })),
)

export const getModule = (id) => ALL_MODULES.find((m) => m.id === id)

export const findModuleByPath = (pathname) =>
  ALL_MODULES.find((m) => pathname === m.path || pathname.startsWith(`${m.path}/`))

// Module + sub-menu for a pathname (sub-menu falls back to the module's first page).
export function findLocation(pathname) {
  const mod = findModuleByPath(pathname)
  if (!mod) return {}
  const slug = pathname.slice(mod.path.length + 1).split('/')[0]
  return { mod, sub: mod.subs.find((s) => s.slug === slug) ?? mod.subs[0] }
}
