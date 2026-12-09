// Role → module access. Primary modules are 'edit', the rest 'view'; only admins open Administration.
import { ROLES } from './roles.js'

const ALL = '*'
export const PRIMARY = {
  [ROLES.SUPER_ADMIN]: ALL,
  [ROLES.NATIONAL_OPS_HEAD]: ['resource-assignment', 'outbound-dispatch', 'control-tower', 'planning', 'ai-automation', 'delivery-management', 'network-planning', 'transport-management', 'lastmile-dispatch', 'routing-engine', 'live-tracking', 'hub-operations', 'courier-bags', 'specialized-services', 'delivez-move', 'delivez-go', 'delivez-now', 'delivez-local', 'delivez-one', 'crew-management', 'fleet-management', 'pickup-management', 'exceptions-ndr', 'returns-rto', 'pod-compliance', 'cod-finance', 'reports-analytics', 'customer-experience', 'quality-compliance', 'offline-continuity', 'security-risk', 'master-data'],
  [ROLES.CITY_OPS_MANAGER]: ['resource-assignment', 'outbound-dispatch', 'control-tower', 'planning', 'ai-automation', 'delivery-management', 'network-planning', 'transport-management', 'lastmile-dispatch', 'routing-engine', 'live-tracking', 'hub-operations', 'courier-bags', 'specialized-services', 'delivez-move', 'delivez-go', 'delivez-now', 'delivez-local', 'delivez-one', 'crew-management', 'fleet-management', 'pickup-management', 'exceptions-ndr', 'returns-rto', 'pod-compliance', 'cod-finance', 'reports-analytics', 'customer-experience', 'quality-compliance', 'offline-continuity'],
  [ROLES.BUSINESS_OPS_MANAGER]: ['control-tower', 'planning', 'delivery-management', 'network-planning', 'lastmile-dispatch', 'live-tracking', 'specialized-services', 'delivez-move', 'delivez-go', 'delivez-now', 'delivez-local', 'delivez-one', 'pickup-management', 'exceptions-ndr', 'returns-rto', 'reports-analytics', 'customer-experience'],
  [ROLES.HUB_MANAGER]: ['resource-assignment', 'outbound-dispatch', 'control-tower', 'planning', 'hub-operations', 'courier-bags', 'lastmile-dispatch', 'live-tracking', 'pickup-management', 'exceptions-ndr', 'returns-rto', 'crew-management', 'offline-continuity'],
  [ROLES.DISPATCHER]: ['resource-assignment', 'outbound-dispatch', 'lastmile-dispatch', 'planning', 'routing-engine', 'live-tracking', 'pickup-management', 'delivery-management', 'exceptions-ndr'],
  [ROLES.FLEET_MANAGER]: ['resource-assignment', 'outbound-dispatch', 'fleet-management', 'transport-management', 'live-tracking'],
  [ROLES.CREW_SUPERVISOR]: ['crew-management', 'live-tracking'],
  [ROLES.WAREHOUSE_OPERATOR]: ['outbound-dispatch', 'hub-operations', 'courier-bags', 'integrations'],
  [ROLES.NDR_EXECUTIVE]: ['exceptions-ndr', 'returns-rto', 'customer-experience'],
  [ROLES.FINANCE_EXECUTIVE]: ['cod-finance', 'reports-analytics'],
  [ROLES.CUSTOMER_SUPPORT]: ['customer-experience', 'live-tracking'],
  [ROLES.AUDITOR]: [],
}

// Overrides set in Administration › Permissions: 'role|module' → 'edit' | 'view' | 'none'.
export const PERM_OVR = {}
export const ADMIN_LOCK = (role, moduleId) => role === ROLES.SUPER_ADMIN && moduleId === 'administration'

/** Role default, before any override. @returns {'edit' | 'view' | 'none'} */
export function permDefault(role, moduleId) {
  const primary = PRIMARY[role]
  if (primary === ALL) return 'edit'
  if (moduleId === 'administration') return 'none'
  if (role === ROLES.AUDITOR) return 'view'
  return primary?.includes(moduleId) ? 'edit' : 'view'
}

/** @returns {'edit' | 'view' | 'none'} */
export function permOf(role, moduleId) {
  if (ADMIN_LOCK(role, moduleId)) return 'edit' // a super administrator can never lose Administration
  return PERM_OVR[`${role}|${moduleId}`] ?? permDefault(role, moduleId)
}
