// Work-queue counts shown as sidebar badges, keyed by sub-menu path. Most are dummy numbers;
// LIVE ones are computed from the in-memory data for the stations in the header scope.
import { useNetwork } from '@/hooks/useNetwork.js'
import { PICKUPS } from '@/data/pickups.js'

export const MENU_COUNTS = {
  '/control-tower/alert-centre': 4,
  '/delivery-management/all-deliveries': 12,
  '/hub-operations/inbound-receiving': 9,
  '/lastmile-dispatch/pending-allocation': 14,
  '/lastmile-dispatch/riders-on-run': 22,
  '/exceptions-ndr/failed-deliveries': 5,
  '/returns-rto/returns-and-exchanges': 3,
  '/fleet-management/preventive-maintenance': 2,
  '/cod-finance/bank-deposits': 1,
}

const LIVE = {
  // Open requests still waiting for approval, packing or a crew (Pickup requests).
  '/pickup-management/pickup-requests': (stations) => PICKUPS.filter((p) => p.st === 'Requested' && stations.includes(p.stn)).length,
}

// Returns count(path) for the sidebar; re-renders on scope and store changes.
export function useMenuCount() {
  const { stations } = useNetwork()
  return (path) => (LIVE[path] ? LIVE[path](stations) : MENU_COUNTS[path] || 0)
}
