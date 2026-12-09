// Customer experience: purpose-based customer lookup, support tickets with SLA and escalation,
// shipment support, unified tracking, live ETA, preferences, rescheduling, address changes, masked
// contacts, notifications and channel templates, feedback, claim evidence and accessibility needs.
import { STATIONS } from '@/config/scope.js'
import { NETWORK, RIDERS } from '@/data/network.js'
import { fo } from '@/data/hub.js'
import { PICKUPS } from '@/data/pickups.js'
import { UI_STATE, bump } from '@/data/store.js'
import { nnSeq } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { setSt, stnName } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { SJ, SVX, svSteps } from '@/pages/BusinessServices/SpecializedServices/services/specialized.js'

export const now = () => Date.now()
const DAY = 864e5
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
const day0 = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime()
const ymd = (t) => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
const pk = (a, s) => a[Math.floor(h01(s) * a.length)]
const rnd = (a) => a[Math.floor(Math.random() * a.length)]
const lcLog = (o, loc, note) => o.ev.push({ t: now(), s: o.st, loc, note })

export const CX_UI = { pur: '', q: '', s: '' }
export const OUTBOX = [] // updates sent back to OMS
const oOut = (msg, ref, d) => OUTBOX.push({ t: now(), msg, ref, d })

/* ---------- privacy ---------- */
export const CXP = ['Delivery support', 'Complaint investigation', 'Claim processing', 'Address amendment']
export const mskP = (o) => {
  const d = String(o.phone || '').replace(/\D/g, '')
  return d ? `+91 ••••• •${d.slice(-4)}` : '—'
}
export const custId = (o) => `CU-${100000 + Math.floor(h01(o.cust + (o.phone || '')) * 899999)}`
export const CXLOG = []
// Every committed search is logged with who searched and why.
export function cxSearch(q, pur, by) {
  CX_UI.q = q
  if (q.trim()) CXLOG.unshift({ t: now(), by, pur, q: q.trim() })
  bump()
}
export function lookup(orders, q) {
  if (!q.trim()) return []
  const s = q.trim().toLowerCase()
  const digits = s.replace(/\D/g, '')
  const hit = orders.filter((o) => o.cust.toLowerCase().includes(s) || custId(o).toLowerCase() === s || (o.awb || '').toLowerCase() === s || o.id.toLowerCase() === s || (digits.length >= 4 && String(o.phone).replace(/\D/g, '').endsWith(digits)))
  const g = {}
  hit.forEach((o) => (g[custId(o)] ??= []).push(o))
  return Object.entries(g).slice(0, 5)
}

/* ---------- tickets ---------- */
export const PRI = { P1: 4, P2: 24, P3: 72 }
export const ELV = ['L1 · CX agent', 'L2 · CX supervisor', 'L3 · City operations head', 'L4 · Head of customer experience']
export const OWNERS = ['Asha (CX agent)', 'Ravi (CX agent)', 'Meera (CX lead)', 'Sameer (CX agent)']
export const CATS = ['Late delivery', 'Damaged item', 'Rider behaviour', 'Wrong COD amount', 'Delivery marked but not received', 'Address change']
export const TSTEPS = ['Open', 'In progress', 'Resolved', 'Closed']
let TIX = null
export const tickets = () => {
  if (TIX) return TIX
  const D = NETWORK.orders.filter((o) => o.st === 'DEL').slice(-30)
  TIX = [[D[2], 'Late delivery', 'P2', 'WhatsApp', 30], [D[5], 'Rider behaviour', 'P1', 'Call centre', 6], [D[9], 'Damaged item', 'P1', 'Email', 2], [D[14], 'Wrong COD amount', 'P2', 'App', 50], [D[20], 'Delivery marked but not received', 'P1', 'Call centre', 3]]
    .filter((x) => x[0])
    .map(([o, cat, pri, ch, ago], i) => ({ id: `TK${3300 + i}`, o: o.id, cat, pri, ch, t: now() - ago * 36e5, st: i === 3 ? 'Resolved' : i === 4 ? 'Open' : 'In progress', own: OWNERS[i % 3], lv: 0, log: [[now() - ago * 36e5, `Created from ${ch}`]] }))
  return TIX
}
export const tkSla = (t) => t.t + PRI[t.pri] * 36e5
export const tkOpen = (t) => !['Resolved', 'Closed'].includes(t.st)
export function tkLv(t) {
  if (!tkOpen(t)) return t.lv || 0
  const f = (now() - t.t) / (PRI[t.pri] * 36e5)
  return Math.max(t.lv || 0, f > 2 ? 3 : f > 1 ? 2 : f > 0.5 ? 1 : 0)
}
export function tkNew(o, cat, pri, ch) {
  const t = { id: `TK${3300 + tickets().length}`, o: o.id, cat, pri, ch, t: now(), st: 'Open', own: 'Unassigned', lv: 0, log: [[now(), `Created from ${ch}`]] }
  tickets().push(t)
  bump()
  return t
}
export function tkCreate(awb, cat, pri) {
  const o = fo(awb.trim().toUpperCase())
  if (!o) return { err: 'Enter a valid AWB' }
  const t = tkNew(o, cat, pri, 'Call centre')
  return { msg: `${t.id} created` }
}
export function tkNext(t, by) {
  t.st = TSTEPS[TSTEPS.indexOf(t.st) + 1]
  if (t.own === 'Unassigned') t.own = by
  t.log.push([now(), t.st])
  bump()
}
export function tkOwn(t, own) {
  t.own = own
  t.log.push([now(), `Assigned to ${own}`])
  bump()
}
export function tkEsc(t) {
  t.lv = Math.min(3, tkLv(t) + 1)
  t.log.push([now(), `Escalated to ${ELV[t.lv]}`])
  bump()
  return `Escalated to ${ELV[t.lv]}`
}

/* ---------- live ETA ---------- */
// Arrival window from the rider's remaining stops in route order.
export function etaOf(o) {
  if (o.st !== 'OFD') return null
  const d = NETWORK.drs.find((x) => x.st === 'Open' && x.ids.includes(o.id))
  const pend = d ? nnSeq(d.ids.map(fo).filter((x) => x && x.st === 'OFD')) : [o]
  const i = Math.max(0, pend.findIndex((x) => x.id === o.id))
  const traffic = h01(`${o.id}tf${new Date().getHours()}`) > 0.6
  const mid = now() + (i + 1) * 14 * 6e4 * (traffic ? 1.3 : 1)
  const why = [`${i} stops ahead`, traffic ? 'heavy traffic' : 'normal traffic']
  return { lo: mid - 15 * 6e4, hi: mid + 15 * 6e4, mins: Math.round((mid - now()) / 6e4), late: mid + 15 * 6e4 > o.sla, why }
}
export function shareLink(o) {
  lcLog(o, 'Customer comms', 'Live tracking link sent by WhatsApp')
  oOut('Updated ETA', o.id, 'Live link sent')
  bump()
}

/* ---------- preferences and accessibility ---------- */
export const PREFS = ['Call before arriving', 'Leave with security', 'Do not ring the bell', 'Deliver to neighbour if away', 'Hand to adult only']
export const CPREF = {}
export function prefSample(o) {
  const a = rnd(PREFS)
  const b = rnd(PREFS)
  CPREF[o.phone] = { ins: [...new Set([a, b])], win: rnd(['Weekdays 18:00–21:00', 'Weekends 10:00–13:00', 'Any day after 16:00']), safe: rnd(['', 'With security at gate', 'Shoe rack outside door']) }
  bump()
}
export const ACCN = [['wc', 'Wheelchair user', 'Deliver to the door, no steps; rider carries inside'], ['hi', 'Hearing impaired', 'No calls: SMS and WhatsApp only; OTP shown, not spoken'], ['vi', 'Visually impaired', 'Voice OTP; rider reads items aloud'], ['eld', 'Senior citizen', 'Extra time; help unpacking; no rushing'], ['lang', 'Regional language', "Rider who speaks the customer's language"]]
const CACC = {}
export function accOf(o) {
  if (CACC[o.phone]) return CACC[o.phone]
  const h = h01(`${o.phone}acc`)
  return h < 0.06 ? ['wc'] : h < 0.1 ? ['eld'] : h < 0.13 ? ['hi'] : h < 0.15 ? ['vi'] : []
}
export function accAdd(awb, need) {
  const o = fo(awb.trim().toUpperCase())
  if (!o) return { err: 'Enter a valid AWB' }
  CACC[o.phone] = [...new Set([...accOf(o), need])]
  bump()
  return { msg: 'Added · rider will see it' }
}
export function accClear(o) {
  CACC[o.phone] = []
  bump()
}

/* ---------- rescheduling ---------- */
export const SLOTS = ['10:00–13:00', '13:00–16:00', '16:00–19:00', '19:00–21:00']
let RSQ = null
export const rsRequests = () =>
  (RSQ ??= NETWORK.orders.filter((o) => ['NDR', 'DS', 'OFD', 'INB'].includes(o.st)).slice(0, 4).map((o, i) => ({ id: `RS${810 + i}`, o: o.id, d: ymd(day0() + ((i % 2) + 1) * DAY), s: SLOTS[i % 4], via: ['WhatsApp', 'Tracking page', 'IVR', 'App'][i], t: now() - (i + 1) * 25 * 6e4, st: 'Pending' })))
// Same capacity rule as Delivery management › Slot management.
export function slotLeft(o, s) {
  const cap = UI_STATE.slotCap[`${o.stn}|${s}`] ?? RIDERS[o.stn].length * 5
  const used = NETWORK.orders.filter((x) => x.stn === o.stn && x.slot === s && !['DEL', 'RTO', 'CXL'].includes(x.st)).length
  return cap - used
}
function detachRun(o) {
  const d = NETWORK.drs.find((x) => x.id === o.drs)
  if (d && d.st === 'Open') d.ids = d.ids.filter((i) => i !== o.id)
  delete o.drs
  o.rider = ''
}
export function rsConfirm(r) {
  const o = fo(r.o)
  if (r.st !== 'Pending') return { err: `Request already ${r.st.toLowerCase()}` }
  if (slotLeft(o, r.s) <= 0) return { err: 'Slot is full · offer the next slot' }
  o.slot = r.s
  o.sla = new Date(`${r.d}T00:00:00`).getTime() + +r.s.slice(6, 8) * 36e5
  const when = `${new Date(o.sla).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} ${r.s}`
  if (['NDR', 'OFD'].includes(o.st)) {
    if (o.st === 'OFD') detachRun(o)
    setSt(o, 'DS', stnName(o.stn), `Rescheduled by customer to ${when}`)
  } else lcLog(o, 'Customer', `Rescheduled to ${when}`)
  r.st = 'Confirmed'
  oOut('Updated ETA', o.id, `Rescheduled ${r.d} ${r.s}`)
  bump()
  return { msg: 'Confirmed · customer notified' }
}
export function rsDecline(r) {
  r.st = 'Declined'
  bump()
  return 'Slot full · next free slot offered to customer'
}

/* ---------- address amendment ---------- */
const STREETS = ['80 Feet Road', '5th Cross', 'Main Road', 'Link Road', 'Station Road', 'Lake View Layout', 'Ring Road']
let ADQ = null
export const adRequests = () =>
  (ADQ ??= NETWORK.orders.filter((o) => ['RTD', 'MAN', 'LH', 'DS', 'OFD'].includes(o.st)).slice(2, 6).map((o, i) => ({ id: `AQ${510 + i}`, o: o.id, na: `${12 + i * 7}, ${pk(STREETS, o.id)}, ${STATIONS[o.stn].area}`, km: +(0.3 + i * 1.1).toFixed(1), t: now() - (i + 1) * 40 * 6e4, otp: i !== 2, st: 'Pending' })))
export const adRule = (o, q) => (!q.otp ? 'Customer OTP not verified' : o.st === 'OFD' ? 'Out for delivery: supervisor must approve' : q.km > 2 ? `${q.km} km away: reroute charge ₹49 applies` : 'Within rules')
const SUP_ROLES = ['super_admin', 'national_ops_head', 'city_ops_manager', 'hub_manager', 'crew_supervisor']
export function adApply(q, user) {
  const o = fo(q.o)
  if (q.st !== 'Pending') return { err: `Request already ${q.st.toLowerCase()}` }
  if (!q.otp) return { err: 'Verify the customer OTP before changing the address' }
  if (o.st === 'OFD' && !SUP_ROLES.includes(user.role)) return { err: 'Out for delivery: a supervisor must approve this change' }
  o.addr = q.na
  lcLog(o, 'Delivez DMS', `Address changed by customer${q.km > 2 ? ' · reroute charge ₹49' : ''}${o.st === 'OFD' ? ` · approved by ${user.name}, rider notified` : ''}`)
  q.st = 'Applied'
  oOut('Updated ETA', o.id, 'Address updated')
  bump()
  return { msg: 'Address updated' }
}
export function adReject(q) {
  if (q.st !== 'Pending') return
  q.st = 'Rejected'
  bump()
}

/* ---------- masking and feedback ---------- */
export const vnum = (o, w) => `+91 80 4000 ${String(1000 + Math.floor(h01(o.id + w) * 8999))}`
export const ratingOf = (o) => {
  const h = h01(`${o.id}rt`)
  return { s: h < 0.05 ? 2 : h < 0.12 ? 3 : h < 0.4 ? 4 : 5, c: h < 0.05 ? 'Rider was rude and left without OTP' : h < 0.12 ? 'Arrived late, no call before' : h < 0.4 ? 'Good, packaging could be better' : 'Quick and polite delivery' }
}

/* ---------- notifications and templates ---------- */
export const NT_EV = ['Shipment created', 'Out for delivery', 'ETA changed', 'Delivery attempted', 'Delivered', 'Return picked up', 'Payment link']
export const NT_CH = ['SMS', 'WhatsApp', 'Email', 'Push']
const NTF = {}
export const ntOn = (e, c) => NTF[`${e}|${c}`] ?? !(c === 'Email' && ['ETA changed', 'Delivery attempted'].includes(e))
export function ntSet(e, c, on) {
  NTF[`${e}|${c}`] = on
  bump()
}
export const CMEV = [['RTD', 'Shipped'], ['OFD', 'Out for delivery'], ['DEL', 'Delivered'], ['NDR', 'Delivery failed']]
export const CHANNELS = { sms: ['SMS', 'SMS'], wa: ['WhatsApp', 'WhatsApp'], email: ['Email', 'Email'], push: ['App notifications', 'Push'] }
export const TPL = {
  sms: { RTD: 'Your order {order} has shipped with Delivez. Track: delivez.com/track/{awb}', OFD: 'Your Delivez parcel {awb} is out for delivery today. OTP: {otp}. Rider: {rider}', DEL: 'Delivered: {awb} received by {receiver}. Thank you for choosing Delivez.', NDR: 'We could not deliver {awb}: {reason}. Pick a new slot: delivez.com/r/{awb}' },
  wa: { RTD: 'Hi {name}, your order {order} is on its way. Track live: delivez.com/track/{awb}', OFD: 'Hi {name}, {rider} is bringing {awb} today. Share OTP {otp} only at handover.', DEL: 'Delivered! {awb} was received by {receiver}. Rate your delivery: delivez.com/rate/{awb}', NDR: 'Hi {name}, we missed you ({reason}). Reply 1 to re-attempt tomorrow, 2 to collect from the station.' },
  email: { RTD: 'Subject: Your order {order} has shipped\n\nHi {name}, your parcel {awb} is on its way.', OFD: 'Subject: Out for delivery today\n\nHi {name}, {awb} will reach you today. Your OTP is {otp}.', DEL: 'Subject: Delivered\n\nHi {name}, {awb} was delivered to {receiver}.', NDR: 'Subject: We missed you\n\nHi {name}, delivery of {awb} failed: {reason}. Choose a new slot at delivez.com/r/{awb}' },
  push: { RTD: 'Shipped · {awb}', OFD: 'Out for delivery · OTP {otp}', DEL: 'Delivered · {awb}', NDR: 'Delivery failed · choose a new slot' },
}
const NTMAP = { RTD: 'Shipment created', OFD: 'Out for delivery', DEL: 'Delivered', NDR: 'Delivery attempted' }
export function setTpl(ch, k, v) {
  TPL[ch][k] = v
  bump()
}
export const fill = (t, o, e) => t.replace(/\{(\w+)\}/g, (_, k) => ({ order: o.id, awb: o.awb || o.id, otp: e.s === 'OFD' ? '••••' : '', rider: o.rider || 'your rider', receiver: o.pod?.rcv ?? o.cust, name: o.cust.split(' ')[0], reason: o.ndr ? o.ndr.r.toLowerCase() : '' })[k] ?? '')
// Message log: one message per milestone event, if that event is switched on for the channel.
export function messages(orders, ch) {
  const L = []
  const label = CHANNELS[ch][1]
  orders.forEach((o) => o.ev.forEach((e) => {
    if (!CMEV.some((c) => c[0] === e.s) || !ntOn(NTMAP[e.s], label)) return
    const h = h01(o.id + e.s + ch)
    L.push({ o, e, st: h < 0.04 ? 'Failed' : ch === 'wa' && h < 0.7 ? 'Read' : h < 0.97 ? 'Delivered' : 'Sent' })
  }))
  return L.sort((a, b) => b.e.t - a.e.t)
}

/* ---------- claim evidence ---------- */
export const CEV = {}
export function cevRequest(id) {
  ;(CEV[id] ??= []).push('ph')
  bump()
  return 'Customer uploaded 3 photos and a video'
}

/* ---------- unified tracking ---------- */
export function trackAny(q) {
  const s = q.trim().toUpperCase()
  if (!s) return null
  const o = fo(s)
  if (o) return { k: 'order', o }
  const j = SJ.find((x) => x.id === s || x.awb === s)
  if (j) return { k: 'job', j, step: j.st === 'Done' ? 'All done' : svSteps(j.svc)[j.step]?.[0], svc: SVX[j.svc].n }
  const p = PICKUPS.find((x) => x.id === s)
  if (p) return { k: 'pickup', p }
  const r = NETWORK.returns.find((x) => x.id === s || x.rawb === s)
  if (r) return { k: 'return', r }
  const t = NETWORK.transfers.find((x) => x.id === s)
  if (t) return { k: 'sto', t }
  return { k: 'none' }
}
export const tryIds = () => [NETWORK.orders.find((o) => o.st === 'OFD')?.awb, SJ[0]?.id, PICKUPS[0]?.id, NETWORK.returns[0]?.id, NETWORK.transfers[0]?.id].filter(Boolean)
