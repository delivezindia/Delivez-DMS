// Dummy accounts for the frontend-only phase. Replace with the real auth API later.
import { ROLES } from './roles.js'

export const DEMO_PASSWORD = 'demo123'

export const DUMMY_USERS = [
  { id: 'U001', name: 'Aarav Mehta', email: 'admin@delivez.in', role: ROLES.SUPER_ADMIN, roleLabel: 'Super administrator', scope: 'All cities' },
  { id: 'U002', name: 'Priya Nair', email: 'dispatcher@delivez.in', role: ROLES.DISPATCHER, roleLabel: 'Dispatcher', scope: 'Bengaluru' },
  { id: 'U003', name: 'Rahul Verma', email: 'hub@delivez.in', role: ROLES.HUB_MANAGER, roleLabel: 'Hub manager', scope: 'Bengaluru FC' },
  { id: 'U004', name: 'Sneha Iyer', email: 'finance@delivez.in', role: ROLES.FINANCE_EXECUTIVE, roleLabel: 'Finance executive', scope: 'Bengaluru' },
  { id: 'U005', name: 'Vikram Rao', email: 'auditor@delivez.in', role: ROLES.AUDITOR, roleLabel: 'Auditor', scope: 'All cities' },
]
