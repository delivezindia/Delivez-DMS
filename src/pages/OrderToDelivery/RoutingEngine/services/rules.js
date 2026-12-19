// Routing profiles and their versioned weights. Shared by dispatch (match scoring) and the routing
// engine screens (studio, simulation, versioning). No imports from other modules, to avoid cycles.
import { bump } from '@/data/store.js'
import { tierIn } from '@/config/permissions.js'

export const RWK = [['dist', 'Distance'], ['time', 'Transit time'], ['sla', 'SLA urgency'], ['load', 'Vehicle load'], ['cong', 'Hub congestion'], ['cost', 'Operating cost'], ['work', 'Crew workload'], ['traf', 'Traffic conditions']]
export const RPROF = [
  ['hl', 'Hyperlocal delivery', 'Delivez Now and same-city express: speed and promise first'],
  ['ent', 'Enterprise distribution', 'Biz, Express and One last mile from delivery stations'],
  ['hub', 'Hub transfers', 'Bags and trips between hubs in the same region'],
  ['ic', 'Intercity transportation', 'Line-haul between cities by road, rail or air'],
]
export const profName = (k) => RPROF.find((p) => p[0] === k)?.[1] ?? k
const RDEF = { hl: [15, 30, 30, 5, 0, 5, 5, 10], ent: [20, 20, 20, 10, 10, 10, 5, 5], hub: [15, 15, 10, 20, 20, 15, 5, 0], ic: [20, 20, 15, 15, 5, 15, 10, 0] }
export const WCOL = ['#111', '#1f4fd1', '#d64545', '#e0a800', '#0b7a4b', '#7a4bd1', '#e06a00', '#5a6475']
export const wObj = (a) => Object.fromEntries(RWK.map(([k], i) => [k, a[i]]))
export const HARDC = [
  ['Safety', 'Duty-hour limits, no overloading, no two-wheeler runs in red-flagged zones at night'],
  ['Cargo compatibility', 'Dangerous goods segregated, cold chain only in refrigerated vehicles, food never with chemicals'],
  ['Statutory restrictions', 'City truck entry windows, e-way bill for goods over ₹50,000, interstate permits'],
  ['Vehicle capacity', 'Payload weight and cubic volume of the vehicle'],
]

const DAY = 864e5
export const RVER = Object.fromEntries(
  RPROF.map(([k]) => {
    const a = RDEF[k]
    const old = a.map((x, i) => (i === 2 ? Math.max(0, x - 10) : i === 0 ? x + 10 : x))
    return [k, [
      { v: 1, w: wObj(old), st: 'Retired', by: 'Network admin', ap: 'City operations manager', t: Date.now() - 46 * DAY, note: 'Initial rules at launch' },
      { v: 2, w: wObj(a), st: 'Active', by: 'City operations manager', ap: 'Network admin', t: Date.now() - 12 * DAY, note: 'More weight on SLA urgency after festive-week delays' },
    ]]
  }),
)
export const rAct = (k) => RVER[k].find((v) => v.st === 'Active') || RVER[k][0]
export const rWork = (k) => RVER[k].find((v) => v.st === 'Draft' || v.st === 'Approved')
export function wNorm(w) {
  const T = RWK.reduce((a, [k]) => a + (+w[k] || 0), 0)
  return { T, n: Object.fromEntries(RWK.map(([k]) => [k, T ? (+w[k] || 0) / T : 0])) }
}
export const rScore = (w, f) => {
  const { n } = wNorm(w)
  return Math.round(RWK.reduce((a, [k]) => a + n[k] * (1 - Math.min(1, Math.max(0, f[k] || 0))), 0) * 100)
}
export const pctOf = (w, k) => (wNorm(w).n[k] * 100).toFixed(1)
export const topFactors = (w, n = 3) => {
  const N = wNorm(w).n
  return RWK.slice().sort((a, b) => N[b[0]] - N[a[0]]).slice(0, n).map(([k, l]) => `${l} ${(N[k] * 100).toFixed(0)}%`).join(' · ')
}

/* ---------- version lifecycle: draft → approved (by someone else) → active (network admin) ---------- */
// 'admin' = network admin tier (super admin, national operations); 'city' = city-level roles.
export const ruleRole = (role) => (tierIn(role, 'admin') ? 'admin' : tierIn(role, 'city') ? 'city' : '')
export const canEdit = (role) => !!ruleRole(role)

export function rsEdit(k, f, val, user) {
  if (!canEdit(user.role)) return { err: 'Only city operations or the network admin can change routing rules' }
  let w = rWork(k)
  if (w && w.st === 'Approved') {
    w.st = 'Draft'
    w.ap = ''
  } else if (!w) {
    w = { v: Math.max(...RVER[k].map((x) => x.v)) + 1, w: { ...rAct(k).w }, st: 'Draft', by: user.name, t: Date.now(), note: 'Edited in rule studio' }
    RVER[k].push(w)
  }
  w.w[f] = +val
  w.by = user.name
  w.t = Date.now()
  bump()
  return {}
}
export function rsApprove(k, user) {
  const w = rWork(k)
  if (!canEdit(user.role)) return { err: 'Only city operations or the network admin can approve' }
  if (!w || w.st !== 'Draft') return {}
  if (w.by === user.name) return { err: 'The author cannot approve their own rules. Switch to another role to approve.' }
  w.st = 'Approved'
  w.ap = user.name
  bump()
  return { msg: `v${w.v} approved · ready to activate` }
}
export function rsActivate(k, user) {
  const w = rWork(k)
  if (ruleRole(user.role) !== 'admin') return { err: 'Only the network admin can activate routing rules' }
  if (!w || w.st !== 'Approved') return {}
  rAct(k).st = 'Retired'
  w.st = 'Active'
  w.at = Date.now()
  bump()
  return { msg: `${profName(k)} v${w.v} is now active` }
}
export function rsDiscard(k) {
  const w = rWork(k)
  if (!w) return {}
  RVER[k] = RVER[k].filter((v) => v !== w)
  bump()
  return { msg: `v${w.v} discarded` }
}
export function rsRoll(k, v, user) {
  if (ruleRole(user.role) !== 'admin') return { err: 'Only the network admin can roll back routing rules' }
  const src = RVER[k].find((x) => x.v === v)
  if (!src || rWork(k)) return {}
  const n = Math.max(...RVER[k].map((x) => x.v)) + 1
  RVER[k].push({ v: n, w: { ...src.w }, st: 'Approved', by: user.name, ap: `${user.name} (rollback)`, t: Date.now(), note: `Rollback to v${src.v} weights` })
  bump()
  return { msg: `v${n} created from v${src.v}; activate it to complete the rollback` }
}
