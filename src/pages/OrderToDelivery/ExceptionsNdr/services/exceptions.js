// Exceptions and NDR: exception cases with their workflow (evidence, customer contact, resolution,
// approval, investigation), failed-delivery decisions, re-attempts, customer replies and interception.
import { STATIONS } from '@/config/scope.js'
import { NETWORK } from '@/data/network.js'
import { DISC, fo, gm } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { RULE, rto, setSt, stnName } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { createOrder } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { inr } from '@/utils/format.js'

const now = () => Date.now()
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
RULE.respHrs ??= 24
export const EX_UI = { f: 'All', sim: 'Customer unavailable', icq: '' }

/* ---------- exception types ---------- */
export const EXT = {
  'Customer unavailable': { cat: 'Delivery', sev: 'Medium', code: 'ND01', sla: 24, ev: ['GPS at the doorstep', 'Call log', 'Doorstep photo'], res: ['Reattempt', 'Reschedule', 'Redirect', 'Return'], ap: { Return: 'Supervisor' }, inv: 0, dept: 'Last-mile operations', steps: ['Rider records attempt with GPS and photo', 'Customer contacted by call and WhatsApp', 'Customer picks a new slot or address', 'Reattempt, or return after the attempt limit'] },
  'Incorrect address': { cat: 'Address', sev: 'Medium', code: 'ND03', sla: 24, ev: ['GPS trail', 'Rider notes'], res: ['Redirect', 'Reschedule', 'Return'], ap: { Return: 'Supervisor' }, inv: 0, dept: 'Customer experience', steps: ['Rider flags the address', 'Address team calls the customer', 'Corrected address geocoded', 'Redirect on the next run'] },
  'Vehicle breakdown': { cat: 'Fleet', sev: 'High', code: 'FL01', sla: 4, ev: ['Breakdown location', 'Vehicle photos'], res: ['Reattempt', 'Reschedule'], ap: {}, inv: 1, dept: 'Fleet management', steps: ['Driver raises breakdown', 'Replacement vehicle or rider sent', 'Shipments transferred with scans', 'Fleet investigates root cause'] },
  'Shipment damaged': { cat: 'Damage', sev: 'High', code: 'DM01', sla: 24, ev: ['Damage photos', 'Packaging photos', 'Scan records'], res: ['Replace', 'Return'], ap: { Replace: 'Quality', Return: 'Quality' }, inv: 1, dept: 'Quality', steps: ['Damage photographed where found', 'Quality reviews evidence', 'Replacement or return approved', 'Root cause and accountability recorded'] },
  'Temperature excursion': { cat: 'Cold chain', sev: 'Critical', code: 'CC01', sla: 2, ev: ['Temperature log', 'Sensor ID'], res: ['Replace', 'Return'], ap: { Replace: 'Quality', Return: 'Quality' }, inv: 1, dept: 'Quality', steps: ['Sensor raises alert', 'Shipment quarantined', 'Quality decides disposition', 'Corrective action on packaging or vehicle'] },
  'Customer refusal': { cat: 'Refusal', sev: 'Medium', code: 'ND04', sla: 24, ev: ['Refusal reason', 'Doorstep photo'], res: ['Reattempt', 'Return'], ap: { Return: 'Supervisor' }, inv: 0, dept: 'Customer experience', steps: ['Rider records refusal reason', 'Customer called to confirm', 'Merchant informed', 'Return to origin approved'] },
  'Shipment missing': { cat: 'Loss', sev: 'Critical', code: 'LS01', sla: 48, ev: ['Last scan records', 'Manifest', 'Custody trail'], res: ['Replace', 'Return'], ap: { Replace: 'Quality' }, inv: 1, dept: 'Security and loss prevention', steps: ['Missing at scan or reconciliation', 'Custody trail traced', 'Search at last known hub', 'Replace and recover cost from the accountable party'] },
  'Payment discrepancy': { cat: 'Payment', sev: 'High', code: 'PY01', sla: 24, ev: ['COD expected vs collected', 'Payment reference'], res: ['Reattempt', 'Return'], ap: { Return: 'Supervisor' }, inv: 1, dept: 'Finance operations', steps: ['Cash hand-in short or UPI mismatch', 'Rider and customer asked for proof', 'Recollect or adjust with merchant', 'Write-off only with approval'] },
}
export const SEVH = { Critical: 'r', High: 'r', Medium: 'y', Low: 'n' }
export const ROOT = ['Packaging inadequate', 'Handling at hub', 'Rider error', 'Vehicle fault', 'Process gap', 'Customer side', 'Third party']
export const ACCT = ['Delivez operations', 'Rider', 'Hub team', 'Merchant', 'Carrier partner', 'No fault']
export const DESKS = ['Customer experience desk', 'Quality desk', 'Finance desk']

// Who may give each kind of approval.
const SUP_ROLES = ['super_admin', 'national_ops_head', 'city_ops_manager', 'hub_manager', 'crew_supervisor']
const QUAL_ROLES = ['super_admin', 'national_ops_head', 'city_ops_manager']
export const canApprove = (need, role) => (need === 'Quality' ? QUAL_ROLES : SUP_ROLES).includes(role)

/* ---------- cases ---------- */
export const EXC = []
const exL = (c, a, by) => c.log.push([now(), a, by])
function excNew(o, type, extra = {}, by = 'System') {
  const e = EXT[type]
  const id = `EXC-${50001 + EXC.length}`
  EXC.push({ id, o: o.id, type, t: now(), own: '', st: 'Open', att: [], resp: '', instr: '', res: '', ap: null, inv: null, ev: { ph: e.ev.length > 2 ? 2 : 1, notes: '' }, log: [[now(), 'Case opened', by]], ...extra })
  return id
}
const reasonType = (r) => (/refus/i.test(r) ? 'Customer refusal' : /address/i.test(r) ? 'Incorrect address' : /COD/i.test(r) ? 'Payment discrepancy' : 'Customer unavailable')
let seeded = false
// Open a case for every NDR, every damaged or missing hub discrepancy, plus a small demo seed.
export function excSync() {
  const has = new Set(EXC.map((c) => `${c.o}|${c.type}`))
  NETWORK.orders.filter((o) => o.st === 'NDR' && o.ndr).forEach((o) => {
    const ty = reasonType(o.ndr.r)
    if (has.has(`${o.id}|${ty}`)) return
    excNew(o, ty, { t: o.ndr.t, att: [[o.ndr.t, 'Call', h01(o.id + 'c') < 0.5 ? 'No answer' : 'Asked to come tomorrow']] })
    has.add(`${o.id}|${ty}`)
  })
  DISC.filter((d) => ['Damaged', 'Missing'].includes(d.ty) && d.st === 'Open').forEach((d) => {
    const o = fo(d.o)
    const ty = d.ty === 'Damaged' ? 'Shipment damaged' : 'Shipment missing'
    if (!o || has.has(`${o.id}|${ty}`)) return
    excNew(o, ty, { t: d.t, src: d.id })
    has.add(`${o.id}|${ty}`)
  })
  if (!seeded) {
    seeded = true
    NETWORK.orders.filter((o) => o.st === 'DEL' && o.pay === 'COD' && o.pod).slice(-2).forEach((o) => {
      if (!has.has(`${o.id}|Payment discrepancy`)) excNew(o, 'Payment discrepancy', { t: o.pod.t + 36e5, note: `Collected ${inr(o.cod - 200)} against ${inr(o.cod)}` })
    })
    NETWORK.orders.filter((o) => o.st === 'OFD').slice(-1).forEach((o) => excNew(o, 'Vehicle breakdown', { t: now() - 40 * 6e4 }))
  }
}
export const excDue = (c) => c.t + EXT[c.type].sla * 36e5
export const isOver = (c) => c.st !== 'Closed' && now() > excDue(c)
export const getCase = (id) => EXC.find((c) => c.id === id)

// Take a shipment off its run sheet when it goes back to the station.
function detachRun(o) {
  const d = NETWORK.drs.find((x) => x.id === o.drs)
  if (d && d.st === 'Open') d.ids = d.ids.filter((i) => i !== o.id)
  delete o.drs
  o.rider = ''
}

function exApply(c, by) {
  const o = fo(c.o)
  const r = c.res
  if (!o) return
  if (['Reattempt', 'Reschedule', 'Redirect'].includes(r) && ['NDR', 'OFD'].includes(o.st)) {
    if (o.st === 'OFD') detachRun(o)
    else delete o.drs
    setSt(o, 'DS', stnName(o.stn), `${r} from case ${c.id}${c.instr ? `: ${c.instr}` : ''}`)
  } else if (r === 'Return' && !['RTO', 'DEL'].includes(o.st)) rto(o, `Return to origin from case ${c.id}`)
  else if (r === 'Replace') {
    const n = createOrder({ ch: o.ch, src: 'OMS', fc: o.fc, stn: o.stn, pin: o.pin, addr: o.addr, name: o.cust, phone: o.phone, items: o.items.map((i) => ({ ...i })), item: o.item, val: o.val, wt: o.wt, pay: 'Prepaid', opt: o.opt, via: `replacement for ${o.id}` })
    n.link = o.id
    exL(c, `Replacement order ${n.id} created, linked to ${o.id}`, by)
    if (['Temperature excursion', 'Shipment damaged'].includes(c.type)) o.hold = 1
  }
  exL(c, `Resolution applied: ${r}`, by)
}

const CALL_OUT = ['No answer', 'Asked to deliver tomorrow', 'Will share correct address', 'Confirmed refusal']
export const caseActions = {
  photo(c, by) {
    c.ev.ph++
    exL(c, 'Photo added', by)
    bump()
  },
  call(c, ch, by) {
    const r = CALL_OUT[Math.floor(h01(c.id + c.att.length) * CALL_OUT.length)]
    c.att.push([now(), ch, r])
    exL(c, `${ch} to customer: ${r}`, by)
    bump()
    return `${ch}: ${r}`
  },
  resolve(c, k, by) {
    const need = EXT[c.type].ap[k]
    c.res = k
    c.resT = now()
    if (need) {
      c.st = 'Awaiting approval'
      exL(c, `${k} proposed, waiting for ${need.toLowerCase()} approval`, by)
    } else {
      c.st = 'Resolved'
      exApply(c, by)
    }
    bump()
    return need ? `${k} sent for ${need.toLowerCase()} approval` : `${k} applied`
  },
  approve(c, user) {
    const need = EXT[c.type].ap[c.res]
    if (!canApprove(need, user.role)) return { err: need === 'Quality' ? 'Quality approval needs city operations or the network admin' : 'Supervisor approval needs a station supervisor or city operations' }
    c.ap = { k: need, by: user.name, t: now() }
    c.st = 'Resolved'
    exL(c, `${need} approval given`, user.name)
    exApply(c, user.name)
    bump()
    return { msg: 'Approved and applied' }
  },
  reject(c, by) {
    exL(c, `${c.res} rejected`, by)
    Object.assign(c, { res: '', st: 'Open', ap: null })
    bump()
  },
  close(c, by) {
    c.st = 'Closed'
    c.ct = now()
    exL(c, 'Case closed', by)
    const d = c.src && DISC.find((x) => x.id === c.src)
    if (d) Object.assign(d, { st: 'Found and reconciled', note: `Closed via ${c.id}` })
    bump()
  },
  field(c, kind, k, v, by) {
    if (kind === 'note') {
      c.ev.notes = v
      exL(c, 'Notes updated', by)
    } else if (kind === 'resp') {
      c[k] = v
      exL(c, k === 'resp' ? 'Customer response recorded' : 'Revised instructions recorded', by)
    } else if (kind === 'own') {
      c.own = v
      exL(c, `Assigned to ${v || 'nobody'}`, by)
    } else {
      c.inv = { ...c.inv, [k]: v }
    }
    bump()
  },
}
export const canClose = (c) => !!c.res && (!EXT[c.type].ap[c.res] || !!c.ap) && (!EXT[c.type].inv || !!(c.inv?.rc && c.inv?.ca && c.inv?.acc))

/* ---------- failed deliveries (NDR decisions) ---------- */
export const SLOTS_RE = ['10:00–13:00', '13:00–16:00', '16:00–19:00', '19:00–21:00']
export function ndrReattempt(o, day, slot) {
  o.slot = slot
  delete o.drs
  setSt(o, 'DS', stnName(o.stn), `Re-attempt booked for ${day.toLowerCase()} ${slot}`)
  bump()
}
export function ndrPickup(o) {
  setSt(o, 'HOLD', stnName(o.stn), 'Customer chose station pickup · held at counter for 5 days')
  bump()
}
export function ndrAddress(o, addr, landmark) {
  if (!addr.trim()) return { err: 'Enter the new address' }
  o.addr = addr.trim() + (landmark.trim() ? `, near ${landmark.trim()}` : '')
  delete o.drs
  setSt(o, 'DS', stnName(o.stn), 'Address updated by customer · queued for re-attempt')
  bump()
  return {}
}
export function ndrRto(o) {
  rto(o, 'RTO raised on customer / seller instruction')
}

/* ---------- delivery options offered at checkout and on the NDR link ---------- */
export const CHN = ['D2C', 'E-commerce', 'B2B']
export const OPTS = [
  { k: 'Standard', d: 'Network delivery, D+2 to D+4', fee: 0, c: [1, 1, 0] }, { k: 'Express', d: 'Priority line-haul, next day', fee: 49, c: [1, 1, 0] },
  { k: 'Same day', d: 'Intra-city from local FC, order by 12:00', fee: 99, c: [1, 1, 0] }, { k: 'Scheduled slot', d: 'Customer picks a 3-hour window', fee: 29, c: [1, 1, 0] },
  { k: 'Pickup point', d: 'Held at station counter for 5 days', fee: 0, c: [1, 1, 0] }, { k: 'Open box', d: 'Rider opens and customer verifies before accepting', fee: 0, c: [1, 1, 0] },
  { k: 'Doorstep QC', d: 'Serial / IMEI and condition check at handover', fee: 0, c: [1, 1, 1] }, { k: 'Appointment', d: 'Booked receiving slot at store or DC', fee: 0, c: [0, 0, 1] },
  { k: 'Dock delivery', d: 'Palletised delivery to dock with GRN sign-off', fee: 0, c: [0, 0, 1] },
]

/* ---------- customer replies ---------- */
export const REPLIES = ['Re-attempt tomorrow 10:00–13:00', 'Re-attempt tomorrow 16:00–19:00', 'Collect from station', 'Updated address', 'Cancel order']
export const waRead = (o) => (h01(o.id + 'wa') < 0.6 ? 'read' : 'delivered')

/* ---------- interception ---------- */
export const ICL = []
export const ICP_OK = ['LH', 'INB', 'DS', 'OFD', 'HOLD', 'NDR', 'MAN']
export const ICP_ACT = { stop: 'Stop', counter: 'Redirect to counter', addr: 'Redirect to new address', rto: 'Return to origin' }
const lcLog = (o, loc, note) => o.ev.push({ t: now(), s: o.st, loc, note })
export function intercept(o, act, newAddr = '') {
  if (!ICP_OK.includes(o.st)) return [`Not possible · shipment is ${o.st}`, 0]
  let r
  if (act === 'stop') {
    o.hold = now()
    if (o.st === 'OFD') {
      const rider = o.rider
      detachRun(o)
      setSt(o, 'DS', stnName(o.stn), `Intercept: stopped on run · ${rider} bringing it back to the station`)
      r = 'Stopped · rider returning it to the station'
    } else {
      lcLog(o, o.st === 'LH' ? 'In transit' : stnName(o.stn), `Intercept: stop · hold at ${['LH', 'MAN'].includes(o.st) ? 'next facility' : 'station'} until released`)
      r = 'On hold at the next facility'
    }
  } else if (act === 'counter') {
    if (['DS', 'OFD', 'NDR'].includes(o.st)) {
      if (o.st === 'OFD') detachRun(o)
      setSt(o, 'HOLD', stnName(o.stn), 'Intercept: redirected to station counter pickup')
      r = 'Redirected to counter pickup'
    } else {
      o.opt = 'Pickup point'
      lcLog(o, 'Delivez DMS', 'Intercept: will be held at the counter on arrival')
      r = 'Will be held at counter on arrival'
    }
  } else if (act === 'addr') {
    if (!newAddr.trim()) return ['Enter the new address', 0]
    const old = o.addr
    o.addr = newAddr.trim()
    lcLog(o, 'Delivez OMS', `Address updated from OMS: ${old} → ${o.addr}${o.st === 'OFD' ? ' · rider notified' : ''}`)
    r = `Address updated${o.st === 'OFD' ? ' · rider notified' : ''} · same PIN ${o.pin}, station unchanged`
  } else {
    o.icp = now()
    if (o.mf && o.st === 'MAN') {
      const m = gm(o.mf)
      if (m) m.ids = m.ids.filter((i) => i !== o.id)
    }
    if (o.st === 'OFD') detachRun(o)
    setSt(o, 'RTO', o.st === 'LH' ? 'In transit' : stnName(o.stn), 'Intercept: return to origin requested')
    r = 'Returning to origin'
  }
  ICL.push({ t: now(), id: o.id, act, r, st: o.st })
  bump()
  return [r, 1]
}
export function release(o) {
  delete o.hold
  lcLog(o, 'Delivez DMS', 'Hold released · back in normal flow')
  bump()
}
export const stnNm = (k) => STATIONS[k]?.name ?? k
