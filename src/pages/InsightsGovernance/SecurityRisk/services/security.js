// Security & Risk: fraud signals, POD integrity, access and audit, shipment custody, GPS integrity,
// fake deliveries, COD fraud, duplicates, devices, geofences, sensitive cargo, maker-checker,
// privacy, incidents, SOS and business continuity.
// Every delivery check reads one set of POD facts (podFacts), so a shipment is flagged the same way on
// every screen. Actions change the owning module's records: dispatch COD holds, run-sheet cash,
// order status and holds, crew SOS, and the shared device list that dispatch checks.
import { STATIONS } from '@/config/scope.js'
import { NETWORK, RIDERS } from '@/data/network.js'
import { MFS, fo, gt } from '@/data/hub.js'
import { PICKUPS } from '@/data/pickups.js'
import { AUDIT, DEVS, audit, devOf, offLock } from '@/data/security.js'
import { bump } from '@/data/store.js'
import { systemHealth } from '@/data/integrations.js'
import { CODHOLD, RSK, crew, day0, setSt, stnName } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { incidents, sosList, trOf } from '@/pages/WorkforceFleet/CrewManagement/services/crew.js'
import { accidents, clmSt } from '@/pages/WorkforceFleet/FleetManagement/services/fleet.js'
import { CASES, caseSync } from '@/pages/OrderToDelivery/CourierBags/services/bags.js'
import { depPending } from '@/pages/FinanceCustomers/CodFinance/services/finance.js'
import { inr } from '@/utils/format.js'

const now = () => Date.now()
const MIN = 6e4
const HOUR = 36e5
const DAY = 864e5
const T0 = now()
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
export const stnLabel = (k) => (STATIONS[k] ? `${STATIONS[k].name}, ${STATIONS[k].cn}` : k)
const note = (o, txt) => o.ev.push({ t: now(), s: o.st, loc: 'Delivez DMS', note: txt })
const DEAD = ['CXL', 'SPL', 'CON']
const groupBy = (L, f) => L.reduce((g, x) => ((g[f(x)] ??= []).push(x), g), {})

export const SEC_RULE = { gpsTol: 0.5, hiVal: 50000, fastMin: 12, otpTries: 3 }
export const SEC_UI = { fr: 'All', axq: '', axu: '', incF: 'open' }

/* ---------- POD facts: one source for every delivery check ---------- */
// Distance from the address at capture, OTP tries, how it was verified, photo id and UPI ID.
// Live PODs may carry these fields; sample PODs get stable values per shipment.
const PF = {}
const delivered = () => NETWORK.orders.filter((o) => o.st === 'DEL' && o.pod)
export const runOf = (o) => NETWORK.drs.find((d) => d.id === o.pod?.drs) ?? NETWORK.drs.find((d) => d.ids.includes(o.id))
export function podFacts(o) {
  if (!o.pod) return null
  if (PF[o.id]) return PF[o.id]
  const h = h01(o.id + 'pd')
  const km = o.pod.km ?? +(h < 0.07 ? 0.6 + h01(o.id) * 2.4 : h01(o.id + 'pd2') * 0.3).toFixed(2)
  const tries = o.pod.otpTries ?? (h01(o.id + 'otp') < 0.08 ? 4 : 1)
  const via = o.pod.via ?? (h01(o.id + 'mv') < 0.1 ? 'Photo only' : o.val >= 10000 ? 'OTP and signature' : 'OTP')
  let photo = o.pod.photo ?? `IMG-${o.id}`
  if (!o.pod.photo && h01(o.id + 'dup') < 0.04) {
    const other = delivered().find((x) => x !== o && x.stn === o.stn && h01(x.id + 'dup') >= 0.04)
    if (other) photo = `IMG-${other.id}`
  }
  const vpa = o.pod.pm === 'UPI' ? o.pod.vpa ?? (h01(o.id + 'v') < 0.12 ? 'pay.collect88@okaxis' : `${o.phone.replace(/\D/g, '').slice(-10)}@upi`) : ''
  return (PF[o.id] = { km, tries, via, photo, vpa })
}
// Photo id → shipments sharing it (only ids used by more than one POD).
export function photoDups() {
  const g = {}
  delivered().forEach((o) => (g[podFacts(o).photo] ??= []).push(o))
  return new Map(Object.entries(g).filter(([, L]) => L.length > 1))
}
const dupIds = () => new Set([...photoDups().values()].flat().map((o) => o.id))

// The four fake-delivery checks: [check, passed, detail].
export function fakeChk(o, dups = dupIds()) {
  const f = podFacts(o)
  const d = runOf(o)
  const m = d ? (o.pod.t - d.t) / MIN : null
  const fast = m != null && m >= 0 && m < SEC_RULE.fastMin
  const sl = /^(\d\d):\d\d–(\d\d)/.exec(o.slot || '')
  const hr = new Date(o.pod.t).getHours()
  const slot = !!sl && (hr < +sl[1] || hr >= +sl[2])
  const otpBad = f.via === 'Photo only' || f.tries > SEC_RULE.otpTries
  return [
    ['Location', f.km <= SEC_RULE.gpsTol, `${f.km} km from address`],
    ['Time', !fast && !slot, fast ? `${Math.round(m)} min after the run started` : slot ? `Outside booked slot ${o.slot}` : 'Plausible'],
    ['OTP', !otpBad, f.via === 'Photo only' ? 'Not entered · photo only' : f.tries > 1 ? `Entered after ${f.tries - 1} failed tries` : 'First try'],
    ['Photo', !dups.has(o.id), dups.has(o.id) ? 'Matches another POD' : 'Unique'],
  ]
}

/* ---------- security incidents ---------- */
export const IS = ['Reported', 'Investigating', 'Action taken', 'Closed']
export const SI_TYPES = ['Theft', 'Tamper', 'Fraud', 'Data access', 'Assault', 'Unauthorised entry']
export const SI_OWN = ['Security desk', 'Finance controls', 'IT security', 'Station supervisor']
export const SECI = [
  { id: 'SI61', ty: 'Theft', d: 'Parcel stolen from rider bike at Koramangala signal', sev: 'High', t: T0 - 2 * DAY, own: 'Security desk', st: 'Investigating', ref: '', log: [[T0 - 2 * DAY, 'Security desk', 'Reported']] },
  { id: 'SI62', ty: 'Data access', d: 'Bulk export of customer phones attempted from a viewer account', sev: 'Medium', t: T0 - DAY, own: 'IT security', st: 'Action taken', ref: '', log: [[T0 - DAY, 'IT security', 'Reported']] },
]
let siSeq = 62
export function siNew({ ty, d, sev = 'Medium', own = 'Security desk', ref = '', by }) {
  if (!d || d.trim().length < 5) return { err: 'Describe what happened' }
  const id = `SI${++siSeq}`
  SECI.push({ id, ty, d: d.trim(), sev, t: now(), own, st: 'Reported', ref, log: [[now(), by, 'Reported']] })
  audit(by, `Security incident reported: ${ty}`, id, 'Incident management')
  bump()
  return { msg: `${id} opened · ${own} notified`, id }
}
export function siNext(i, by) {
  const nx = IS[IS.indexOf(i.st) + 1]
  if (!nx) return { err: 'Already closed' }
  audit(by, 'Incident status changed', i.id, 'Incident management', 'Done', i.st, nx)
  i.st = nx
  i.log.push([now(), by, nx])
  bump()
  return { msg: `${i.id} · ${nx}` }
}
export function siOwn(i, own, by) {
  audit(by, 'Incident owner changed', i.id, 'Incident management', 'Done', i.own, own)
  i.own = own
  bump()
}
const siOpenFor = (ref) => SECI.find((i) => i.ref === ref && i.st !== 'Closed')

/* ---------- GPS integrity ---------- */
export const GPSOK = {} // 'rider|type|day' → { t, by, why }
const dK = () => new Date(now()).toDateString()
const gpsKey = (e) => `${e.r}|${e.ty}|${dK()}`
export function gpsEv(stations) {
  return stations.flatMap((k) =>
    RIDERS[k].map((r) => {
      const h = h01(r + dK() + 'gs')
      const t = Math.max(day0(), T0 - h * 5e6)
      if (h < 0.12) return { r, k, t, ty: 'Impossible jump', sev: 'High', d: `Moved ${(8 + h * 60).toFixed(1)} km in 2 min (${Math.round(240 + h * 900)} km/h)` }
      if (h < 0.2) return { r, k, t, ty: 'Mock location app', sev: 'High', d: 'Developer mock-location setting detected on the phone' }
      if (h < 0.28) return { r, k, t, ty: 'Frozen coordinates', sev: 'Medium', d: 'Identical coordinates for 38 min while 4 deliveries were marked' }
      return null
    }).filter(Boolean),
  ).filter((e) => !GPSOK[gpsKey(e)])
}
export function gpsClear(e, why, by) {
  if (!why?.trim()) return { err: 'Give the explanation' }
  GPSOK[gpsKey(e)] = { t: now(), by, why: why.trim() }
  audit(by, `GPS flag explained: ${e.ty}`, e.r, 'GPS spoofing', 'Done', '', why.trim())
  bump()
  return { msg: 'Flag closed for today with the explanation' }
}
export function gpsInc(e, by) {
  const r = siNew({ ty: 'Fraud', d: `GPS spoofing · ${e.r}: ${e.ty}. ${e.d}`, sev: e.sev, ref: `gps:${e.r}`, by })
  if (r.err) return r
  GPSOK[gpsKey(e)] = { t: now(), by, why: `Incident ${r.id}` }
  bump()
  return r
}

/* ---------- fraud dashboard ---------- */
export const FRINV = {} // event key → incident id
export function frEvents(orders, stations) {
  const L = []
  const dups = dupIds()
  orders.filter((o) => o.st === 'DEL' && o.pod && !o.podOk).forEach((o) => {
    const bad = fakeChk(o, dups).filter((c) => !c[1] && ['Location', 'Photo'].includes(c[0]))
    if (bad.length) L.push({ k: `del:${o.id}`, ty: 'Delivery', sev: 'High', o, ref: o.awb, who: o.rider || o.pod.rider || '—', why: bad.map((c) => `${c[0]}: ${c[2]}`).join(' · ') })
  })
  NETWORK.drs.filter((d) => stations.includes(d.stn) && d.st === 'Closed' && d.cash < d.cashExp).forEach((d) => L.push({ k: `cash:${d.id}`, ty: 'Payment', sev: 'High', ref: d.id, who: d.rider, why: `Cash handed in ${inr(d.cashExp - d.cash)} short of delivered COD` }))
  depPending(NETWORK.drs.filter((d) => stations.includes(d.stn))).filter((d) => now() - (d.ct || d.t) > DAY).forEach((d) => L.push({ k: `dep:${d.id}`, ty: 'Payment', sev: 'Medium', ref: d.id, who: stnLabel(d.stn), why: `${inr(d.cash)} collected but not deposited within 24 h` }))
  gpsEv(stations).forEach((e) => L.push({ k: `gps:${e.r}:${e.ty}`, ty: 'Location', sev: e.sev, ref: devOf(e.r).id, who: e.r, why: `${e.ty}: ${e.d}` }))
  return L
}
export function frInv(e, by) {
  if (FRINV[e.k]) return { err: 'Already under investigation' }
  const r = siNew({ ty: 'Fraud', d: `${e.ty} · ${e.ref}: ${e.why}`, sev: e.sev, own: e.ty === 'Payment' ? 'Finance controls' : 'Security desk', ref: e.k, by })
  if (r.id) FRINV[e.k] = r.id
  return r.err ? r : { msg: `${r.id} opened · no action taken against anyone yet` }
}

/* ---------- COD fraud ---------- */
export function codSignals(orders, stations) {
  const R = []
  NETWORK.drs.filter((d) => stations.includes(d.stn) && d.st === 'Closed' && d.cash < d.cashExp).forEach((d) => R.push({ k: `cash:${d.id}`, sig: 'Short hand-in', who: d.rider, rider: d.rider, d: `${d.id} short by ${inr(d.cashExp - d.cash)}`, sev: 'High', drs: d }))
  depPending(NETWORK.drs.filter((d) => stations.includes(d.stn))).filter((d) => now() - (d.ct || d.t) > DAY).forEach((d) => R.push({ k: `dep:${d.id}`, sig: 'Deposit delayed', who: stnLabel(d.stn), d: `${d.id}: ${inr(d.cash)} held for over 24 h`, sev: 'Medium' }))
  const C = orders.filter((o) => o.st === 'DEL' && o.pay === 'COD' && o.pod && o.rider)
  const avg = C.length ? C.filter((o) => o.pod.pm === 'Cash').length / C.length : 0
  Object.entries(groupBy(C, (o) => o.rider)).forEach(([r, L]) => {
    const c = L.filter((o) => o.pod.pm === 'Cash').length
    if (L.length >= 3 && c / L.length > 0.9 && c / L.length - avg > 0.25) R.push({ k: `cs:${r}`, sig: 'Unusual cash share', who: r, rider: r, d: `${c} of ${L.length} COD taken in cash vs ${Math.round(avg * 100)}% across this scope`, sev: 'Medium' })
  })
  Object.entries(groupBy(C.filter((o) => o.pod.pm === 'UPI'), (o) => podFacts(o).vpa)).forEach(([v, L]) => {
    const cu = new Set(L.map((o) => o.cust))
    if (cu.size >= 2) R.push({ k: `upi:${v}`, sig: 'One UPI ID paying many orders', who: v, d: `${L.length} orders for ${cu.size} different customers: ${L.map((o) => o.awb).join(', ')}`, sev: 'Medium' })
  })
  return R
}
export function codInvestigate(s, by) {
  if (siOpenFor(s.k)) return { err: 'Already under investigation' }
  return siNew({ ty: 'Fraud', d: `COD fraud · ${s.sig} · ${s.who}: ${s.d}`, sev: s.sev, own: 'Finance controls', ref: s.k, by })
}
export const invOf = (k) => siOpenFor(k) ?? SECI.find((i) => i.ref === k)
export function codHold(r, by) {
  if (CODHOLD[r]) return { err: `${r} is already on hold` }
  CODHOLD[r] = now()
  audit(by, 'Rider COD collection put on hold', r, 'COD fraud')
  bump()
  return { msg: `${r}: COD collection on hold · dispatch will not give COD shipments` }
}

/* ---------- duplicate shipments ---------- */
export function dupSets(orders) {
  const live = orders.filter((o) => !DEAD.includes(o.st) && !o.notDup)
  const byCreated = (L) => L.slice().sort((a, b) => a.created - b.created)
  const A = Object.values(groupBy(live, (o) => `${o.ref}|${o.phone}`)).filter((L) => L.length > 1).map((L) => ({ pat: 'Same order reference', L: byCreated(L) }))
  const seen = new Set(A.flatMap((g) => g.L.map((o) => o.id)))
  const B = Object.values(groupBy(live.filter((o) => o.st === 'NEW' && !seen.has(o.id)), (o) => `${o.phone}|${o.items.map((i) => i.sku + i.q).join(',')}|${o.pin}`))
    .filter((L) => L.length > 1 && !L.every((o) => o.ref === L[0].ref))
    .map((L) => ({ pat: 'Same customer, items and address', L: byCreated(L) }))
  return [...A, ...B].map((g) => ({ ...g, open: g.L.slice(1).some((o) => !(o.dupHold && o.hold)) }))
}
export function dupHold(g, by) {
  const L = g.L.slice(1).filter((o) => !(o.dupHold && o.hold))
  L.forEach((o) => {
    o.hold = now()
    o.dupHold = 1
    note(o, `Held as possible duplicate of ${g.L[0].id}`)
  })
  audit(by, 'Later copies held as duplicates', L.map((o) => o.id).join(', '), 'Duplicate shipments')
  bump()
  return { msg: `${L.length} later cop${L.length === 1 ? 'y' : 'ies'} held · release from Exceptions › Shipment interception if needed` }
}
export function dupNo(g, by) {
  g.L.forEach((o) => {
    o.notDup = 1
    note(o, 'Checked: not a duplicate')
  })
  audit(by, 'Marked not a duplicate', g.L.map((o) => o.id).join(', '), 'Duplicate shipments')
  bump()
  return { msg: 'Marked as separate orders' }
}

/* ---------- shipment security ---------- */
export const hiVal = (o) => o.val > SEC_RULE.hiVal || o.items.some((i) => /^EL-(LP|PH)-/.test(i.sku))
export const mfOf = (o) => MFS.find((m) => m.ids.includes(o.id))
export function custody(o) {
  const m = mfOf(o)
  const t = m?.trip ? gt(m.trip) : null
  const bad = t?.sealOk === false || (m?.deb && !m.deb.seal)
  const who = o.st === 'OFD' ? `Rider ${o.rider}` : o.st === 'LH' && t ? `Driver ${t.drv} · ${t.id}` : o.st === 'DEL' ? 'Customer' : o.ev.at(-1)?.loc ?? '—'
  return { m, t, bad, who }
}

/* ---------- maker-checker ---------- */
export const MCT = ['Return-to-origin override', 'COD write-off', 'COD hold release', 'Credit limit change', 'POD reopen after closure', 'Rate card change', 'User role change', 'Manual status override', 'Customer refund']
export const MCOFF = {} // type → 1 when single approval is allowed
export const mcOn = (t) => !MCOFF[t]
export const MCQ = [
  { id: 'MC401', ty: 'Customer refund', d: 'Refund ₹2,499 for damaged headphones, claim CLM801', by: 'Rahul Verma', t: T0 - 5 * HOUR, st: 'Pending' },
  { id: 'MC402', ty: 'User role change', d: 'Give Imran P supervisor access at Koramangala DS', by: 'Aarav Mehta', t: T0 - DAY, st: 'Approved', ck: 'Vikram Rao', ct: T0 - 20 * HOUR },
]
let mcSeq = 402
// Applies an approved request's effect; returns an error string when the record has moved on.
function mcApply(a, by) {
  if (!a) return null
  if (a.fn) return a.fn(by) // actions raised by other modules (e.g. Administration › user role change)
  if (a.t === 'reopen') {
    const o = fo(a.o)
    if (!o || o.st !== 'DEL') return `${o?.awb || a.o} is no longer delivered`
    setSt(o, 'NDR', stnName(o.stn), 'Delivery reopened after maker-checker approval · reattempt with verified OTP')
    o.ndr = { r: 'POD invalid', t: now() }
    delete o.podOk
    return null
  }
  if (a.t === 'writeoff') {
    const d = NETWORK.drs.find((x) => x.id === a.drs)
    if (!d || d.cash >= d.cashExp) return 'Nothing left to write off on this run sheet'
    d.wo = { amt: d.cashExp - d.cash, by, t: now() }
    d.cashExp = d.cash
    return null
  }
  if (a.t === 'codrel') {
    if (!CODHOLD[a.r]) return `${a.r} is not on hold`
    delete CODHOLD[a.r]
    return null
  }
  return null
}
export const mcPendingFor = (a) => MCQ.find((q) => q.st === 'Pending' && q.act && q.act.t === a.t && (q.act.o ?? q.act.drs ?? q.act.r) === (a.o ?? a.drs ?? a.r))
export function mcRaise({ ty, d, act, by }) {
  if (!d || d.trim().length < 8) return { err: 'Describe the change in a few words' }
  if (act && mcPendingFor(act)) return { err: `${mcPendingFor(act).id} is already waiting for a checker` }
  if (!mcOn(ty)) {
    const e = mcApply(act, by)
    if (e) return { err: e }
    audit(by, `${ty} (single approval)`, act?.o ?? act?.drs ?? act?.r ?? '', 'Maker-checker')
    bump()
    return { msg: 'Done · dual approval is switched off for this action' }
  }
  const id = `MC${++mcSeq}`
  MCQ.push({ id, ty, d: d.trim(), by, t: now(), st: 'Pending', act })
  audit(by, `Maker-checker request: ${ty}`, id, 'Maker-checker')
  bump()
  return { msg: `${id} sent · another person must approve` }
}
export function mcOk(q, by) {
  if (q.st !== 'Pending') return { err: 'Already decided' }
  const off = offLock(by, 'Maker-checker approval', q.id)
  if (off) return { err: off }
  if (q.by === by) {
    audit(by, `Self-approval refused: ${q.ty}`, q.id, 'Maker-checker', 'Denied')
    bump()
    return { err: 'The maker cannot approve their own request' }
  }
  const e = mcApply(q.act, by)
  if (e) return { err: `Could not apply: ${e}. Reject it instead.` }
  q.st = 'Approved'
  q.ck = by
  q.ct = now()
  audit(by, `Approved: ${q.ty}`, q.id, 'Maker-checker', 'Done', 'Pending', 'Approved')
  bump()
  return { msg: 'Approved by a second person' }
}
export function mcNo(q, by, why) {
  if (q.st !== 'Pending') return { err: 'Already decided' }
  const self = q.by === by
  if (!self && !why?.trim()) return { err: 'Give a reason for rejecting' }
  q.st = self ? 'Withdrawn' : 'Rejected'
  q.ck = by
  q.ct = now()
  q.why = why?.trim() || ''
  audit(by, `${q.st}: ${q.ty}`, q.id, 'Maker-checker', 'Done', 'Pending', q.st)
  bump()
  return { msg: self ? 'Request withdrawn' : 'Rejected · maker informed' }
}
export function mcToggle(t, on, by, role) {
  if (role !== 'super_admin') return { err: 'Only a super administrator can change which actions need a checker' }
  if (on) delete MCOFF[t]
  else MCOFF[t] = 1
  audit(by, 'Maker-checker rule changed', t, 'Maker-checker', 'Done', on ? 'Single approval' : 'Required', on ? 'Required' : 'Single approval')
  bump()
  return { msg: `${t}: ${on ? 'dual approval required' : 'single approval'}` }
}

/* ---------- fake deliveries ---------- */
export function podOk(o, by) {
  o.podOk = now()
  note(o, 'POD verified by call with the customer')
  audit(by, 'Delivery verified by call', o.awb, 'Fake delivery detection')
  bump()
  return { msg: `${o.awb} verified · removed from POD checks` }
}
export const fkReq = (o, fails, by) => mcRaise({ ty: 'POD reopen after closure', d: `Reopen ${o.awb}: ${fails.join(', ')} check failed`, act: { t: 'reopen', o: o.id }, by })

/* ---------- devices ---------- */
export const MIN_APP = '3.8.0'
export const UNK = [
  { id: 'UD1', r: RIDERS['BLR-KRM'][1], k: 'BLR-KRM', dev: 'Vivo Y16 (not registered)', emu: false, t: T0 - 40 * MIN, st: 'Pending' },
  { id: 'UD2', r: RIDERS['BOM-ADH'][0], k: 'BOM-ADH', dev: 'Emulator (Android SDK)', emu: true, t: T0 - 3 * HOUR, st: 'Pending' },
]
export function udOk(u, by) {
  if (u.emu) return { err: 'An emulator cannot be bound to a crew account · block it' }
  DEVS[u.r] = { id: `DEV-${5000 + Math.floor(h01(u.id + u.r) * 4999)}`, model: u.dev.replace(' (not registered)', ''), app: '3.8.2', root: false, mdm: true, st: 'Authorised', seen: now() }
  u.st = 'Approved'
  audit(by, 'New phone approved and bound', u.r, 'Device security', 'Done', devOf(u.r).id, u.dev)
  bump()
  return { msg: `${u.r}: new phone bound · old phone signed out` }
}
export function udNo(u, by) {
  u.st = 'Blocked'
  audit(by, 'Unknown phone blocked', u.r, 'Device security', 'Done', '', u.dev)
  bump()
  return { msg: 'Sign-in blocked · rider asked to use the company phone' }
}
const devSet = (r, st, by, msg) => {
  const b = devOf(r).st
  DEVS[r] = { ...DEVS[r], st }
  audit(by, `Phone ${st.toLowerCase()}`, r, 'Device security', 'Done', b, st)
  bump()
  return { msg }
}
export const devRevoke = (r, by) => devSet(r, 'Revoked', by, `${r}: phone revoked · signed out, dispatch blocked until re-authorised`)
export const devWipe = (r, by) => devSet(r, 'Wiped', by, `${r}: remote wipe sent · company data removed`)
export function devReauth(r, by) {
  const d = devOf(r)
  if (d.root) return { err: 'A rooted phone cannot be re-authorised · issue a new phone' }
  if (d.st === 'Wiped') return { err: 'The phone was wiped · bind it again as a new phone from the crew app' }
  DEVS[r] = { ...DEVS[r], mdm: true }
  return devSet(r, 'Authorised', by, `${r}: phone authorised again`)
}

/* ---------- geofence ---------- */
const PK = {}
export const pkKm = (p) => (PK[p.id] ??= +(h01(p.id + 'pg') < 0.1 ? 0.7 + h01(p.id) * 1.5 : h01(p.id + 'p2') * 0.25).toFixed(2))
export const pickupsIn = (stations) => PICKUPS.filter((p) => ['Picked', 'Failed'].includes(p.st) && stations.includes(p.stn))

/* ---------- sensitive cargo ---------- */
export const CARGO = [
  ['High value (over ₹50,000)', (o) => o.val > SEC_RULE.hiVal, 'hv', 'High-value secure custody certificate'],
  ['Serialised electronics', (o) => o.qc, 'qc', 'Doorstep QC skill'],
  ['Open-box delivery', (o) => o.ob, 'ob', 'Open-box skill'],
  ['B2B dock delivery', (o) => o.ch === 'B2B', 'b2b', 'B2B dock skill'],
]
const crewOf = (r, k) => crew().find((c) => c.n === r && c.stn === k)
export function canCarry(r, k, key) {
  if (key !== 'hv') return !!RSK(r)[key]
  const c = crewOf(r, k)
  return !!c && trOf(c, 'hv').st === 'Certified'
}
export const cargoViol = (orders) => orders.filter((o) => o.st === 'OFD' && o.rider).flatMap((o) => CARGO.filter((c) => c[1](o) && !canCarry(o.rider, o.stn, c[2])).map((c) => ({ o, c })))
export function cargoCounts(stations) {
  const R = stations.flatMap((k) => RIDERS[k].map((r) => [r, k]))
  const C = crew().filter((c) => stations.includes(c.stn))
  return [
    ...CARGO.map((c) => [c[0], c[3], R.filter(([r, k]) => canCarry(r, k, c[2])).length, R.length]),
    ['Pharma (Schedule H/X)', 'Pharma good distribution practice', C.filter((c) => trOf(c, 'med').st === 'Certified').length, C.length],
    ['Confidential documents', 'Confidential document handling', C.filter((c) => trOf(c, 'conf').st === 'Certified').length, C.length],
  ]
}

/* ---------- data privacy ---------- */
export const PRIV_ROLES = [['super_admin', 'Super administrator'], ['national_ops_head', 'National operations head'], ['city_ops_manager', 'City operations manager'], ['dispatcher', 'Dispatcher'], ['hub_manager', 'Hub manager'], ['customer_support', 'Customer support'], ['finance_executive', 'Finance executive'], ['auditor', 'Auditor']]
export const PRIV = {
  super_admin: { n: 1, ph: 1, ad: 1 }, national_ops_head: { n: 1, ph: 0, ad: 1 }, city_ops_manager: { n: 1, ph: 0, ad: 1 }, dispatcher: { n: 1, ph: 0, ad: 1 },
  hub_manager: { n: 1, ph: 0, ad: 0 }, customer_support: { n: 1, ph: 1, ad: 1 }, finance_executive: { n: 1, ph: 0, ad: 0 }, auditor: { n: 0, ph: 0, ad: 0 },
}
export const PRIV_F = [['n', 'Customer name'], ['ph', 'Phone'], ['ad', 'Full address']]
export const privOf = (role) => PRIV[role] ?? { n: 0, ph: 0, ad: 0 }
export const mPh = (p) => String(p).replace(/(\+91\s?\d{2})\d+(\d{3})$/, '$1•••••$2')
export const mName = (n) => n.split(' ').map((w) => `${w[0]}.`).join(' ')
export const REV_WHY = ['Customer called about delivery', 'Rider cannot find address', 'Claim investigation', 'Police or legal request']
export const REV_MIN = 15
export const REVEALS = [] // { t, o, awb, by, why, exp }
export const revealed = (o, by) => REVEALS.some((r) => r.o === o.id && r.by === by && r.exp > now())
export function reveal(o, by, why) {
  if (!why) return { err: 'Choose why you need the details' }
  REVEALS.push({ t: now(), o: o.id, awb: o.awb || o.id, by, why, exp: now() + REV_MIN * MIN })
  audit(by, 'Customer details revealed', o.awb || o.id, 'Data privacy', 'Done', '', why)
  bump()
  return { msg: `Revealed for ${REV_MIN} min · logged with reason` }
}
export function privSet(r, f, v, by, myRole) {
  if (myRole !== 'super_admin') return { err: 'Only a super administrator can change privacy settings' }
  PRIV[r][f] = v ? 1 : 0
  audit(by, 'Privacy setting changed', `${r} · ${f}`, 'Data privacy', 'Done', v ? 'Masked' : 'Visible', v ? 'Visible' : 'Masked')
  bump()
  return { msg: 'Privacy setting saved' }
}

/* ---------- incident management ---------- */
const P = (m, s) => `/${m}/${s}`
export function incAll(stations) {
  caseSync()
  const cs = (id) => crew().find((c) => c.id === id)
  return [
    ...SECI.map((i) => ({ ...i, src: 'Security', open: i.st !== 'Closed', x: i })),
    ...incidents().filter((i) => stations.includes(cs(i.c)?.stn)).map((i) => ({ id: i.id, src: 'Crew safety', ty: i.ty, d: `${cs(i.c)?.n ?? i.c} · ${i.act}`, sev: i.sev, t: i.t, own: 'Safety desk', st: i.st, open: i.st !== 'Closed', to: P('crew-management', 'safety-management') })),
    ...CASES.filter((c) => ['Tamper', 'Lost bag', 'Missing shipment'].includes(c.type)).map((c) => ({ id: c.id, src: 'Courier bags', ty: c.type, d: `${c.bag} · ${c.note}`, sev: c.type === 'Missing shipment' ? 'Medium' : 'High', t: c.t, own: c.own || 'Unassigned', st: c.st, open: c.st !== 'Closed', to: P('courier-bags', 'bag-investigation') })),
    ...accidents().map((a) => ({ id: a.id, src: 'Fleet', ty: 'Vehicle accident', d: `${a.veh} · ${a.desc}`, sev: /none/i.test(a.inj) ? 'Medium' : 'High', t: a.t, own: 'Fleet', st: clmSt(a), open: clmSt(a) !== 'Settled', to: P('fleet-management', 'accident-management') })),
  ].sort((a, b) => b.t - a.t)
}

/* ---------- emergency response ---------- */
export const ESC = [[0, 'Station supervisor'], [10, 'City operations head'], [20, 'National control tower and 112']]
const lvAt = (s, t) => Math.max(s.lv ?? 0, ESC.filter((e) => (t - s.t) / MIN >= e[0]).length - 1)
// Escalation climbs on its own only while nobody has acknowledged the alert.
export const sosLv = (s) => (s.st === 'Active' ? lvAt(s, now()) : s.lv ?? lvAt(s, s.r ?? s.t))
export const sosCrew = (s) => crew().find((c) => c.id === s.c)
export function sosSim(stations, by) {
  const busy = new Set(sosList().filter((s) => s.st !== 'Resolved').map((s) => s.c))
  const C = crew().filter((c) => c.r === 'Rider' && stations.includes(c.stn) && !busy.has(c.id))
  if (!C.length) return { err: 'No rider in this scope without an open alert' }
  const c = C[sosList().length % C.length]
  sosList().push({ id: `SOS${90 + sosList().length}`, c: c.id, t: now(), loc: `${STATIONS[c.stn].area} · live location shared`, st: 'Active', why: 'SOS button pressed in crew app' })
  audit(by, 'SOS test alert raised', c.n, 'Emergency response')
  bump()
  return { msg: `SOS from ${c.n} · ${ESC[0][1]} alerted` }
}
export function sosAck(s, by) {
  s.lv = sosLv(s)
  s.st = 'Help on the way'
  s.r = now()
  s.by = by
  audit(by, 'SOS acknowledged', s.id, 'Emergency response')
  bump()
  return { msg: 'Help on the way · rider called back' }
}
export function sosEsc(s, by) {
  const lv = Math.min(2, sosLv(s) + 1)
  s.lv = lv
  audit(by, 'SOS escalated', s.id, 'Emergency response', 'Done', '', ESC[lv][1])
  bump()
  return { msg: `Escalated to ${ESC[lv][1]}` }
}
export function sosOk(s, by) {
  s.lv = sosLv(s)
  s.st = 'Resolved'
  s.rt = now()
  audit(by, 'SOS resolved', s.id, 'Emergency response')
  bump()
  return { msg: `${s.id} resolved` }
}

/* ---------- business continuity ---------- */
export const BCP = [
  ['OMS unavailable', 'Orders stop arriving', 'Switch to WMS-only intake; queue OMS events; reconcile on recovery', '30 min', '0 (events queued)'],
  ['WMS unavailable', 'No pick, pack or staging events', 'Manual readiness confirmation at dock; paper staging list; backfill events', '1 h', '15 min'],
  ['Hub internet outage', 'Scanners cannot sync', 'Crew app offline mode; 4G backup router; sync when back', '15 min', '0 (on device)'],
  ['Power failure at hub', 'Lights, scanners, chargers down', 'DG set auto-start; prioritise EV charging; manual scans', '5 min', '0'],
  ['Flood or curfew', 'Area unreachable', 'Suspend PINs; hold shipments at nearest station; notify customers', '4 h', '—'],
  ['Cloud region failure', 'DMS unavailable', 'Fail over to secondary region; read-only mode until DNS switch', '1 h', '5 min'],
]
// Live service status comes from the shared integration state (Integrations › Monitoring centre).
export const health = () => systemHealth().map((h) => [h.name, h.status, h.ms])
const BCPS = {}
export const bcpOf = (n) => (BCPS[n] ??= { on: 0, log: [], drill: day0() - (20 + BCP.findIndex((b) => b[0] === n) * 17) * DAY })
export function bcpSet(n, on, by) {
  const b = bcpOf(n)
  if (!!b.on === on) return { err: on ? 'Already active' : 'Not active' }
  b.on = on ? now() : 0
  b.log.push([now(), on ? `Activated by ${by}` : `Recovered · confirmed by ${by}`])
  audit(by, on ? 'Continuity plan activated' : 'Continuity plan closed', n, 'Business continuity')
  bump()
  return { msg: on ? 'Plan activated · teams notified' : 'Marked recovered' }
}
export function bcpDrill(n, by) {
  const b = bcpOf(n)
  b.drill = now()
  b.log.push([now(), `Drill completed · ${by}`])
  audit(by, 'Continuity drill recorded', n, 'Business continuity')
  bump()
  return { msg: 'Drill recorded' }
}

/* ---------- audit trail ---------- */
export function auditRows(orders, ST) {
  const T = AUDIT.map((a) => ({ t: a.t, u: a.by, a: a.a, e: a.tg || '—', b: a.b ?? '—', af: a.af ?? '—', s: a.s, v: a.v }))
  orders.forEach((o) => o.ev.forEach((e, i) => {
    const p = o.ev[i - 1]
    if (p && p.s !== e.s) T.push({ t: e.t, u: e.by || 'System', a: 'Status changed', e: o.awb || o.id, b: ST[p.s]?.[0] ?? p.s, af: ST[e.s]?.[0] ?? e.s, s: 'Done', v: 'Shipment' })
  }))
  return T.sort((a, b) => b.t - a.t)
}
