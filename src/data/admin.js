// Shared administration settings read outside the Administration module: system configuration,
// user account status (checked at sign-in), the approved theme and feature flags.
import { DUMMY_USERS } from '@/config/dummyUsers.js'

export const CFG = {
  company: 'Delivez Logistics Pvt Ltd',
  support: '+91 80 4000 1000',
  awb: 'DZ', // prefix of new AWBs (Delivery management › AWB generation)
  defSvc: 'Standard', // service used for bulk-upload rows that leave it blank
}

/* ---------- users ---------- */
// The same list sign-in checks. Invited users are added here.
export const USERS = DUMMY_USERS
export const USTAT = {} // email (lower case) → 'Invited' | 'Suspended' | 'Deactivated'; missing = Active
export const ustOf = (email) => USTAT[String(email).toLowerCase()] ?? 'Active'
export const canSignIn = (email) => !['Suspended', 'Deactivated'].includes(ustOf(email))

/* ---------- theme ---------- */
export const THEMES = ['Delivez standard', 'Delivez high contrast']
export const THEME = { th: THEMES[0] }
export function applyTheme() {
  if (typeof document !== 'undefined' && document.documentElement) document.documentElement.classList.toggle('hc', THEME.th === THEMES[1])
}

/* ---------- feature flags ---------- */
// s: 'Off' | 'Pilot' | 'On'; h: pilot station codes; b: business codes the feature applies to.
export const FLAGS = [
  { n: 'Drone delivery pilot', s: 'Pilot', h: ['BLR-KRM'], b: ['one'] },
  { n: 'AI dispatch auto-apply', s: 'Pilot', h: ['BLR-KRM', 'BLR-WFD'], b: ['exp'] },
  { n: 'Biometric attendance', s: 'On', h: [], b: ['biz', 'exp', 'one'] },
  { n: 'WhatsApp OTP', s: 'On', h: [], b: ['exp', 'one'] },
  { n: 'Dynamic pricing for Go', s: 'Off', h: [], b: ['go'] },
]
/** Is a feature live for this station and business? */
export function flagOn(n, stn, biz) {
  const f = FLAGS.find((x) => x.n === n)
  if (!f || f.s === 'Off') return false
  if (biz && !f.b.includes(biz)) return false
  return f.s === 'On' || (!!stn && f.h.includes(stn))
}
