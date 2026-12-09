// Shipment status, label shown in UI, and the module that sets it.
export const SHIPMENT_STATUS = {
  RECEIVED: { label: 'Awaiting fulfilment', setBy: 'delivery-management' },
  AWB_READY: { label: 'Ready for pickup', setBy: 'delivery-management' },
  MANIFESTED: { label: 'Manifested', setBy: 'courier-bags' },
  IN_LINE_HAUL: { label: 'In transit', setBy: 'outbound-dispatch' },
  AT_HUB_INBOUND_DUE: { label: 'Hub received', setBy: 'transport-management' },
  AT_STATION: { label: 'Sorting', setBy: 'hub-operations' },
  OUT_FOR_DELIVERY: { label: 'Out for delivery', setBy: 'lastmile-dispatch' },
  HELD_FOR_PICKUP: { label: 'Exception', setBy: 'exceptions-ndr' },
  UNDELIVERED: { label: 'Delivery failed', setBy: 'pod-compliance' },
  DELIVERED: { label: 'Delivered', setBy: 'pod-compliance' },
  RETURN_TO_ORIGIN: { label: 'Returned', setBy: 'returns-rto' },
}
