// 13 roles. Outside its primary modules a role is read-only; only admins open Administration.
export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  NATIONAL_OPS_HEAD: 'national_ops_head',
  CITY_OPS_MANAGER: 'city_ops_manager',
  BUSINESS_OPS_MANAGER: 'business_ops_manager',
  HUB_MANAGER: 'hub_manager',
  DISPATCHER: 'dispatcher',
  FLEET_MANAGER: 'fleet_manager',
  CREW_SUPERVISOR: 'crew_supervisor',
  WAREHOUSE_OPERATOR: 'warehouse_operator',
  NDR_EXECUTIVE: 'ndr_executive',
  FINANCE_EXECUTIVE: 'finance_executive',
  CUSTOMER_SUPPORT: 'customer_support',
  AUDITOR: 'auditor',
}

// Primary (full-access) modules per role; filled in when permissions are built.
export const ROLE_PRIMARY_MODULES = {}
