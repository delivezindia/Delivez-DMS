// Dummy accounts for the frontend-only phase. Replace with the real auth API later.
import { ROLES } from './roles.js'

export const DEMO_PASSWORD = 'demo123'
// One-time code accepted by the dummy sign-in and password-reset steps.
export const DEMO_OTP = '123456'

export const DUMMY_USERS = [
  { id: 'U001', empId: 'EMP-1001', phone: '9876500001', name: 'Aarav Mehta', email: 'admin@delivez.in', role: ROLES.SUPER_ADMIN, roleLabel: 'Super administrator', scope: 'All cities' },
  { id: 'U002', empId: 'EMP-1002', phone: '9876500002', name: 'Priya Nair', email: 'dispatcher@delivez.in', role: ROLES.DISPATCHER, roleLabel: 'Dispatcher', scope: 'Bengaluru' },
  { id: 'U003', empId: 'EMP-1003', phone: '9876500003', name: 'Rahul Verma', email: 'hub@delivez.in', role: ROLES.HUB_MANAGER, roleLabel: 'Hub manager', scope: 'Bengaluru FC' },
  { id: 'U004', empId: 'EMP-1004', phone: '9876500004', name: 'Sneha Iyer', email: 'finance@delivez.in', role: ROLES.FINANCE_EXECUTIVE, roleLabel: 'Finance executive', scope: 'Bengaluru' },
  { id: 'U005', empId: 'EMP-1005', phone: '9876500005', name: 'Vikram Rao', email: 'auditor@delivez.in', role: ROLES.AUDITOR, roleLabel: 'Auditor', scope: 'All cities' },
]

// Roles that must confirm a one-time code after the password (two-step sign-in).
export const TWO_STEP_ROLES = [ROLES.SUPER_ADMIN]
