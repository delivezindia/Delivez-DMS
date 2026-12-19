// Shared security records used across modules: the audit log, sign-in attempts and crew phone status.
// Kept outside the Security module so login, routing and dispatch can write and read them without
// loading the module itself.
import { RIDERS } from './network.js'

const now = () => Date.now()
const MIN = 6e4
const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000

/* ---------- audit log ---------- */
// { t, by, a: action, tg: record, v: screen, s: 'Done' | 'Denied', b: before, af: after }
export const AUDIT = []
export function audit(by, a, tg = '', v = '', s = 'Done', b, af) {
  AUDIT.push({ t: now(), by: by || 'Unknown', a, tg, v, s, b, af })
  if (AUDIT.length > 2000) AUDIT.splice(0, AUDIT.length - 2000)
}

/* ---------- sign-in attempts ---------- */
export const SIGNINS = [
  ['ravi.s@delivez.com', 'Success', 'Chrome · Bengaluru', 3],
  ['meena.p@delivez.com', 'Success', 'Edge · Bengaluru', 40],
  ['unknown@delivez.com', 'Failed: no such user', 'Python script · Frankfurt', 95],
  ['audit@delivez.com', 'Success', 'Safari · Mumbai', 130],
  ['meena.p@delivez.com', 'Failed: wrong password', 'Edge · Bengaluru', 200],
  ['meena.p@delivez.com', 'Failed: wrong password', 'Edge · Bengaluru', 201],
  ['ravi.s@delivez.com', 'Blocked: new device needs approval', 'Android · Hyderabad', 320],
].map(([u, r, d, m]) => ({ u, r, d, t: now() - m * MIN }))
export function signIn(email, r) {
  SIGNINS.push({ u: String(email || '').trim().toLowerCase() || '(blank)', r, d: 'This browser', t: now() })
}

/* ---------- crew phones ---------- */
// Overrides written by Security › Device security (artifact devOf: id, model, OS and app from one hash).
export const DEVS = {} // rider name → { st, root, mdm, id, model }
const MODELS = ['Samsung Galaxy M14', 'Redmi 13C', 'Moto G54', 'Realme Narzo 60']
const T0 = now()
export function devOf(r) {
  const h = h01(r + 'dv')
  const s = DEVS[r] || {}
  const root = s.root ?? h < 0.06
  return {
    id: s.id ?? `DEV-${5000 + Math.floor(h * 4999)}`,
    model: s.model ?? MODELS[Math.floor(h * 4)],
    os: `Android ${12 + Math.floor(h * 3)}`,
    app: s.app ?? (h < 0.2 ? '3.7.9' : '3.8.2'),
    root,
    mdm: s.mdm ?? h > 0.08,
    st: s.st ?? (root ? 'Blocked: rooted' : 'Authorised'),
    seen: s.seen ?? T0 - Math.round(h * 90) * MIN,
  }
}
export const devBlocked = (r) => devOf(r).st !== 'Authorised'
export const allRiders = () => Object.entries(RIDERS).flatMap(([k, L]) => L.map((r) => [r, k]))

/* ---------- offline mode ---------- */
// Set by Offline & Continuity. While a site is offline, actions that need live authorisation are locked
// in their own modules (offLock) and every refused attempt is written to the audit log as Denied.
export const OFFLINE = { on: 0, k: '' }
// [action, module] · the actions the artifact locks while offline (only some modules call offLock yet).
export const CRIT = [['Credit limit approval', 'COD & Finance'], ['Credit hold release', 'COD & Finance'], ['Discard failed transaction', 'Integrations'], ['Mark deposit credited', 'COD & Finance'], ['Pay merchant settlement', 'COD & Finance'], ['Maker-checker approval', 'Security & Risk'], ['Approve high-risk AI action', 'AI & Automation'], ['Send payroll to HRMS', 'Crew management'], ['Generate invoices', 'COD & Finance'], ['Raise all leakage charges', 'COD & Finance']]
export function offLock(by, what, tg = '') {
  if (!OFFLINE.on) return null
  audit(by, `${what} (offline)`, tg, 'Offline lock', 'Denied')
  return 'Needs live authorisation · locked until connectivity is restored'
}
