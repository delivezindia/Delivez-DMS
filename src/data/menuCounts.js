// Work-queue counts shown as sidebar badges, keyed by sub-menu path. Counted from the live data in the
// header scope, as in the reference design: a closed menu group shows the sum of its sub-menu badges.
import { useNetwork } from '@/hooks/useNetwork.js'
import { PICKUPS } from '@/data/pickups.js'
import { useAlerts } from '@/pages/Overview/ControlTower/hooks/useAlerts.js'
import { mntDue, scopeV } from '@/pages/WorkforceFleet/FleetManagement/services/fleet.js'
import { depPending } from '@/pages/FinanceCustomers/CodFinance/services/finance.js'

// Returns count(path) for the sidebar; re-renders on scope and store changes.
export function useMenuCount() {
  const net = useNetwork()
  const { alerts } = useAlerts()
  const c = {}
  net.orders.forEach((o) => (c[o.st] = (c[o.st] || 0) + 1))
  const counts = {
    '/control-tower/alert-centre': alerts.filter((a) => a.st !== 'Resolved' && (a.sev === 'P1' || a.sev === 'P2')).length,
    '/delivery-management/all-deliveries': c.NEW || 0,
    '/hub-operations/inbound-receiving': c.INB || 0,
    '/lastmile-dispatch/pending-allocation': c.DS || 0,
    '/lastmile-dispatch/riders-on-run': c.OFD || 0,
    '/exceptions-ndr/failed-deliveries': c.NDR || 0,
    '/returns-rto/returns-and-exchanges': net.returns.filter((r) => !['Received at FC', 'QC failed', 'Cancelled'].includes(r.st)).length,
    '/pickup-management/pickup-requests': PICKUPS.filter((p) => p.st === 'Requested').length,
    '/fleet-management/preventive-maintenance': scopeV(net.cityOK, '', net.stations).filter((f) => f.st === 'Maintenance' || mntDue(f)).length,
    '/cod-finance/bank-deposits': depPending(net.drs).length,
  }
  return (path) => counts[path] || 0
}
