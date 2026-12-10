// Static header content: quick-create shortcuts and help topics.
// Approvals, tasks and notifications are live: see src/hooks/useApprovals.js.
export const QUICK_CREATE = [
  { label: 'Create delivery', sub: 'New shipment from an order', go: '/delivery-management/create-delivery' },
  { label: 'Pickup request', sub: 'Collect goods from a merchant', go: '/pickup-management/pickup-requests' },
  { label: 'Create manifest', sub: 'Bag ready shipments', go: '/courier-bags/create-bag' },
  { label: 'Plan a line-haul trip', sub: 'Assign a vehicle to closed manifests', go: '/outbound-dispatch/dispatch-planning' },
  { label: 'Return or RTO', sub: 'From a delivered shipment', go: '/returns-rto/return-authorisation' },
  { label: 'Print a label or document', sub: 'AWB, manifest, run sheet, POD', go: '/delivery-management/labels-and-documents' },
]

export const HELP_TOPICS = [
  ['Keyboard shortcuts', 'Press / to search, Esc to close panels and dialogs.'],
  ['Scope', 'Business, region, city, hub and date range filter every screen, count and inbox.'],
  ['Roles', 'Your role decides which modules you can change; others are read-only.'],
  ['Delivery flow', 'Order → AWB → hub → bag → line-haul → station → run sheet → delivery or NDR.'],
]
