// Exceptions and NDR: exception cases with their workflow (evidence, customer contact, resolution,
// approval, investigation), failed-delivery decisions, re-attempts, customer replies and interception.
import { STATIONS } from '@/config/scope.js'
import { NETWORK, ST } from '@/data/network.js'
import { DISC, DISC_SEED, fo, gm } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { audit } from '@/data/security.js'
import { RULE, rto, setSt, stnName } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { createOrder } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { OUTBOX } from '@/pages/FinanceCustomers/CustomerExperience/services/cx.js'
import { fT, inr } from '@/utils/format.js'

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

// Quality approval is for city operations or the network admin (artifact exAp: admin / city); any role that
// can act on the screen may give a supervisor approval.
const QUAL_ROLES = ['super_admin', 'national_ops_head', 'city_ops_manager']

/* ---------- cases ---------- */
export const EXC = []
const exL = (c, a, by) => c.log.push([now(), a, by])
function excNew(o, type, extra, by) {
  const e = EXT[type]
  const id = `EXC-${50001 + EXC.length}`
  EXC.push({ id, o: o.id, type, t: now(), own: '', st: 'Open', att: [], resp: '', instr: '', res: '', ap: null, inv: null, ev: { ph: e.ev.length > 2 ? 2 : 1, notes: '' }, log: [[now(), 'Case opened', by]], ...extra })
  return id
}
const reasonType = (r) => (/refus/i.test(r) ? 'Customer refusal' : /address/i.test(r) ? 'Incorrect address' : /COD/i.test(r) ? 'Payment discrepancy' : 'Customer unavailable')
let seeded = false
// Open a case for every NDR and every open damaged or missing hub discrepancy, plus a small demo seed (artifact
// excSync). Seeded discrepancies count only once Hub dashboard or Hub discrepancies has been opened (DISC_SEED).
export function excSync(by = 'System') {
  const has = new Set(EXC.map((c) => `${c.o}|${c.type}`))
  NETWORK.orders.filter((o) => o.st === 'NDR' && o.ndr).forEach((o) => {
    const ty = reasonType(o.ndr.r)
    if (has.has(`${o.id}|${ty}`)) return
    excNew(o, ty, { t: o.ndr.t, att: [[o.ndr.t, 'Call', h01(o.id + 'c') < 0.5 ? 'No answer' : 'Asked to come tomorrow']] }, by)
    has.add(`${o.id}|${ty}`)
  })
  DISC.filter((d, i) => (DISC_SEED.on || i >= DISC_SEED.n) && ['Damaged', 'Missing'].includes(d.ty) && d.st === 'Open').forEach((d) => {
    const o = fo(d.o)
    const ty = d.ty === 'Damaged' ? 'Shipment damaged' : 'Shipment missing'
    if (!o || has.has(`${o.id}|${ty}`)) return
    excNew(o, ty, { t: d.t, src: d.id }, by)
    has.add(`${o.id}|${ty}`)
  })
  if (!seeded) {
    seeded = true
    NETWORK.orders.filter((o) => o.st === 'DEL' && o.pay === 'COD').slice(-2).forEach((o) => {
      if (!has.has(`${o.id}|Payment discrepancy`)) excNew(o, 'Payment discrepancy', { t: (o.pod?.t ?? now()) + 36e5, note: `Collected ${inr(o.cod - 200)} against ${inr(o.cod)}` }, by)
    })
    NETWORK.orders.filter((o) => o.st === 'OFD').slice(-1).forEach((o) => excNew(o, 'Vehicle breakdown', { t: now() - 40 * 6e4 }, by))
  }
}
export const excDue = (c) => c.t + EXT[c.type].sla * 36e5
export const isOver = (c) => c.st !== 'Closed' && now() > excDue(c)
// The case asked for, else the first open case, else the first case (artifact ex-case).
export const getCase = (id) => EXC.find((c) => c.id === id) || EXC.find((c) => c.st !== 'Closed') || EXC[0]

function exApply(c, by) {
  const o = fo(c.o)
  const r = c.res
  if (!o) return
  if (['Reattempt', 'Reschedule', 'Redirect'].includes(r) && ['NDR', 'OFD'].includes(o.st)) {
    setSt(o, 'DS', stnName(o.stn), `${r} from case ${c.id}${c.instr ? `: ${c.instr}` : ''}`)
    delete o.drs
    o.rider = ''
  } else if (r === 'Return' && !['RTO', 'DEL'].includes(o.st)) rto(o, `Return to origin from case ${c.id}`)
  else if (r === 'Replace') {
    const n = newOrderLike(o)
    n.link = o.id
    exL(c, `Replacement order ${n.id} created, linked to ${o.id}`, by)
    if (['Temperature excursion', 'Shipment damaged'].includes(c.type)) o.hold = 1
  }
  exL(c, `Resolution applied: ${r}`, by)
}
// Replacement order as the artifact's newOrder builds it from the original: same channel, FC, station, PIN,
// address, customer and items, prepaid, same delivery option; pushed from OMS and not yet validated.
const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1))
const rpick = (a) => a[Math.floor(Math.random() * a.length)]
function newOrderLike(o) {
  const items = o.items.map((i) => ({ ...i }))
  const n = createOrder({ ch: o.ch, src: 'OMS', fc: o.fc, stn: o.stn, pin: o.pin, addr: o.addr, name: o.cust, items, pay: 'Prepaid', opt: o.opt, validate: false })
  const b2b = o.ch === 'B2B'
  n.val = items.reduce((a, i) => a + i.q * i.p, 0)
  n.wt = Math.max(0.3, +items.reduce((a, i) => a + i.q * (i.w ?? 0), 0).toFixed(1))
  n.item = items.map((i) => (i.q > 1 ? `${i.n} × ${i.q}` : i.n)).join(', ') || n.item
  n.ref = `${b2b ? 'PO-' : 'SO-'}${ri(100000, 999999)}`
  n.phone = `+91 9${ri(100000000, 999999999)}`
  n.pcs = b2b ? Math.min(40, Math.max(2, Math.ceil(n.wt / 15))) : 1
  n.dims = b2b ? '60×40×40' : rpick(['25×18×10', '32×24×12', '40×30×20', '20×15×8'])
  n.ob = n.opt === 'Open box' || (!b2b && Math.random() < 0.12)
  n.slot = n.opt === 'Scheduled slot' ? rpick(SLOTS_RE) : n.opt === 'Appointment' ? rpick(['10:30 dock slot', '14:00 dock slot']) : ''
  n.ev[0].note = `Order pushed from OMS (${o.ch})`
  return n
}

const CALL_OUT = ['No answer', 'Asked to deliver tomorrow', 'Will share correct address', 'Confirmed refusal']
// Case actions; each one is also written to the audit log with the button pressed (artifact pgWrap).
const aud = (by, btn, c) => audit(by, btn, c.id, 'Exception cases')
export const caseActions = {
  photo(c, by) {
    c.ev.ph++
    exL(c, 'Photo added', by)
    aud(by, 'Add photo', c)
    bump()
  },
  // ch: 'Call' (the Call (masked) button) or 'WhatsApp'
  call(c, ch, by) {
    const r = CALL_OUT[Math.floor(h01(c.id + c.att.length) * CALL_OUT.length)]
    c.att.push([now(), ch, r])
    exL(c, `${ch} to customer: ${r}`, by)
    aud(by, ch === 'Call' ? 'Call (masked)' : ch, c)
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
    aud(by, need ? `${k} (needs ${need.toLowerCase()} approval)` : k, c)
    bump()
    return need ? `${k} sent for ${need.toLowerCase()} approval` : `${k} applied`
  },
  approve(c, user) {
    const need = EXT[c.type].ap[c.res]
    const by = user?.name ?? 'Unknown'
    aud(by, 'Approve', c)
    if (need === 'Quality' && !QUAL_ROLES.includes(user?.role)) return { err: 'Quality approval needs city operations or the network admin' }
    c.ap = { k: need, by, t: now() }
    c.st = 'Resolved'
    exL(c, `${need} approval given`, by)
    exApply(c, by)
    bump()
    return { msg: 'Approved and applied' }
  },
  reject(c, by) {
    exL(c, `${c.res} rejected`, by)
    Object.assign(c, { res: '', st: 'Open', ap: null })
    aud(by, 'Reject', c)
    bump()
  },
  close(c, by) {
    c.st = 'Closed'
    c.ct = now()
    exL(c, 'Case closed', by)
    const d = c.src && DISC.find((x) => x.id === c.src)
    if (d) Object.assign(d, { st: 'Found and reconciled', note: `Closed via ${c.id}` })
    aud(by, 'Close case', c)
    bump()
  },
  // Notes, customer response / revised instructions, owner and investigation fields (artifact change handler).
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
export const RE_DAYS = ['Tomorrow', 'Day after']
export function ndrReattempt(o, day, slot) {
  o.slot = slot
  setSt(o, 'DS', stnName(o.stn), `Re-attempt booked for ${day.toLowerCase()} ${o.slot}`)
  bump()
}
export function ndrPickup(o) {
  setSt(o, 'HOLD', stnName(o.stn), 'Customer chose station pickup · held at counter for 5 days')
  bump()
}
export function ndrAddress(o, addr, landmark) {
  o.addr = addr.trim() + (landmark.trim() ? `, near ${landmark.trim()}` : '')
  setSt(o, 'DS', stnName(o.stn), 'Address updated by customer · queued for re-attempt')
  bump()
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
export function setOpt(i, j, on) {
  OPTS[i].c[j] = on ? 1 : 0
  bump()
}

/* ---------- customer replies ---------- */
export const REPLIES = ['Re-attempt tomorrow 10:00–13:00', 'Re-attempt tomorrow 16:00–19:00', 'Collect from station', 'Updated address', 'Cancel order']
export const waRead = (o) => (h01(o.id + 'w') < 0.6 ? 'read' : 'delivered')
export function remind(o) {
  o.remind = fT(now())
  bump()
}
export function recordReply(o, r) {
  o.cpref = r
  bump()
}

/* ---------- interception ---------- */
export const ICL = []
export const ICP_OK = ['LH', 'INB', 'DS', 'OFD', 'HOLD', 'NDR', 'MAN']
export const ICP_ACT = { stop: 'Stop', counter: 'Redirect to counter', addr: 'Redirect to new address', rto: 'Return to origin' }
const lcLog = (o, loc, note) => o.ev.push({ t: now(), s: o.st, loc, note })
const STREETS = ['80 Feet Road', '5th Cross', 'Main Road', 'Link Road', 'Station Road', 'Lake View Layout', 'Ring Road', 'Park Avenue', 'Temple Street']
// New address from OMS (artifact omsAddr): same station area and PIN; a rider on the run is notified.
function omsAddr(o) {
  if (['DEL', 'RTO', 'CXL'].includes(o.st)) return `Rejected · shipment is ${ST[o.st][0].toLowerCase()}`
  const a = `${2 + Math.floor(Math.random() * 470)}, ${rpick(STREETS)}, ${STATIONS[o.stn].area}`
  const old = o.addr
  o.addr = a
  lcLog(o, 'Delivez OMS', `Address updated from OMS: ${old} → ${a}${o.st === 'OFD' ? ' · rider notified' : ''}`)
  if (o.st === 'OFD') OUTBOX.push({ t: now(), msg: 'Updated ETA', ref: o.id, d: 'Re-sequenced on run' })
  return `Address updated${o.st === 'OFD' ? ' · rider notified' : ''} · same PIN ${o.pin}, station unchanged`
}
export function intercept(o, act) {
  if (!ICP_OK.includes(o.st)) return [`Not possible · shipment is ${ST[o.st][0].toLowerCase()}`, 0]
  let r
  if (act === 'stop') {
    o.hold = now()
    if (o.st === 'OFD') {
      setSt(o, 'DS', stnName(o.stn), `Intercept: stopped on run · ${o.rider} bringing it back to the station`)
      r = 'Stopped · rider returning it to the station'
    } else {
      lcLog(o, o.st === 'LH' ? 'In transit' : stnName(o.stn), `Intercept: stop · hold at ${['LH', 'MAN'].includes(o.st) ? 'next facility' : 'station'} until released`)
      r = 'On hold at the next facility'
    }
  } else if (act === 'counter') {
    if (['DS', 'OFD', 'NDR'].includes(o.st)) {
      setSt(o, 'HOLD', stnName(o.stn), 'Intercept: redirected to station counter pickup')
      r = 'Redirected to counter pickup'
    } else {
      o.opt = 'Pickup point'
      lcLog(o, 'Delivez DMS', 'Intercept: will be held at the counter on arrival')
      r = 'Will be held at counter on arrival'
    }
  } else if (act === 'addr') {
    r = omsAddr(o)
  } else {
    o.icp = now()
    if (o.mf && o.st === 'MAN') {
      const m = gm(o.mf)
      if (m) m.ids = m.ids.filter((i) => i !== o.id)
    }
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
