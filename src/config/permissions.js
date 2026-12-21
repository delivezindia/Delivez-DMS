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
  // Shown as the auditor's primary area; the auditor stays view-only everywhere (permDefault).
  [ROLES.AUDITOR]: ['security-risk'],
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

/* ---------- access tiers (artifact PROLES[k][2]) ---------- */
// admin = super admin + national ops head; city = city-level managers and desks; stn = station-level roles; view = auditor.
export const TIER = {
  [ROLES.SUPER_ADMIN]: 'admin', [ROLES.NATIONAL_OPS_HEAD]: 'admin', [ROLES.CITY_OPS_MANAGER]: 'city', [ROLES.BUSINESS_OPS_MANAGER]: 'city',
  [ROLES.HUB_MANAGER]: 'stn', [ROLES.DISPATCHER]: 'stn', [ROLES.FLEET_MANAGER]: 'city', [ROLES.CREW_SUPERVISOR]: 'stn',
  [ROLES.WAREHOUSE_OPERATOR]: 'stn', [ROLES.NDR_EXECUTIVE]: 'stn', [ROLES.FINANCE_EXECUTIVE]: 'city', [ROLES.CUSTOMER_SUPPORT]: 'city', [ROLES.AUDITOR]: 'view',
}
// Custom roles made on the DMS backend (api mode): their name and data tier, learnt from /me and /roles.
export const CUSTOM_ROLE = {}
export const registerRole = (r) => {
  if (r?.key && !TIER[r.key]) CUSTOM_ROLE[r.key] = { name: r.name || r.key, tier: r.tier || 'view' }
}
export const tierOf = (role) => TIER[role] ?? CUSTOM_ROLE[role]?.tier ?? 'view'
// tierIn(role, 'admin', 'city') — true when the role's tier is one of the given tiers.
export const tierIn = (role, ...tiers) => tiers.includes(tierOf(role))
// Actions station-level roles may not run (artifact NOSTN): order intake, manifests, line-haul trips, stock transfers, simulation, reset.
export const NOSTN = ['genAwb', 'mkMf', 'genOne', 'mfOne', 'mkAll', 'mkMfG', 'planTrip', 'planGo', 'dep', 'arr', 'arrGo', 'stoAdd', 'stoDel', 'stoNew', 'stoDisp', 'stoDGo', 'stoRcv', 'stoRGo', 'sim', 'reset']
export const stnBlocked = (role, action) => tierOf(role) === 'stn' && NOSTN.includes(action)
