// Dummy data for the header inboxes until the APIs are connected.
export const APPROVALS = [
  { id: 'LH905', kind: 'Seal exception', text: 'LH905 arrived at BOM with seal TS2255039 instead of TS2255031', go: '/transport-management' },
  { id: 'DRS437', kind: 'COD cash short', text: 'DRS437 · Manjunath K deposited ₹41,800 of ₹42,300', go: '/cod-finance' },
  { id: 'DZ5020001066', kind: 'RTO approval', text: 'DZ5020001066: 3 failed attempts (Customer not available). Approve return to origin?', go: '/exceptions-ndr' },
  { id: 'STO56', kind: 'Transfer write-off', text: 'STO56: write off 5 units short or damaged (BOM-FC1 → DEL-FC1)', go: '/hub-operations' },
]

export const TASKS = [
  { count: 12, text: 'Generate AWBs and labels for new orders', go: '/delivery-management/labels-and-documents' },
  { count: 8, text: 'Bag ready shipments into manifests', go: '/courier-bags/bag-filling' },
  { count: 3, text: 'Plan vehicles for closed manifests', go: '/outbound-dispatch/dispatch-planning' },
  { count: 14, text: 'Inbound-scan shipments at stations', go: '/hub-operations/inbound-and-outbound-scanning' },
  { count: 5, text: 'Decide on undelivered shipments', go: '/exceptions-ndr/failed-deliveries' },
  { count: 2, text: 'Assign riders to reverse pickups', go: '/returns-rto/reverse-pickup' },
]

const mins = (m) => Date.now() - m * 60_000
export const NOTIFICATIONS = [
  { id: 'n1', status: 'Delivered', tone: 'g', text: 'DZ5020001022: Delivered · OTP verified · ₹18,999 by UPI', t: mins(6) },
  { id: 'n2', status: 'Undelivered', tone: 'r', text: 'DZ5020001066: Attempt 1 failed: Customer not available', t: mins(24) },
  { id: 'n3', status: 'In line-haul', tone: 'b', text: 'DZ5020002175: Departed on LH910 · KA 41 HM 1200 (24 ft)', t: mins(70) },
  { id: 'n4', status: 'Hub received', tone: 'b', text: 'DZ5020001988: Arrived at Mumbai Gateway · seal intact', t: mins(140) },
  { id: 'n5', status: 'Returned', tone: 'r', text: 'DZ5020001501: Auto return-to-origin after 3 failed attempts', t: mins(300) },
]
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
