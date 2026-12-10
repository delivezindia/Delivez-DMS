// Delivery lifecycle rules and actions (dummy, in-memory). Every action mutates the sample
// network, writes a tracking event and calls bump() so the screens refresh.
import { CITIES, FULFILMENT_CENTRES as FCS, STATIONS, stationOfPin } from '@/config/scope.js'
import { HOUR, HUBS, NETWORK, RIDERS, SKUS, SLA_H, VCAP, fcCity, hubDist } from '@/data/network.js'
import { HOOKS, UI_STATE, bump } from '@/data/store.js'
import { CFG } from '@/data/admin.js'
import { DISC, MFS, createManifests } from '@/data/hub.js'
import { promise, slotCap, slotClosed, slotUsed, slotsOf, svc } from '@/pages/OrderToDelivery/NetworkPlanning/services/networkPlan.js'
import { inr, plural } from '@/utils/format.js'
import { ADDR_MIN, addrIQ, localityOf, norm } from './address.js'

export const LC = [
  ['Order received', 'Validate order, service type, customer, payment and SLA'],
  ['Fulfilment readiness', 'WMS pick, pack and staging, or merchant pickup readiness'],
  ['Delivery creation', 'Shipment ID, AWB, labels and delivery tasks'],
  ['Hub & route allocation', 'Origin hub, destination hub and movement legs'],
  ['Crew & vehicle assignment', 'Capacity, skills, location, availability and SLA'],
  ['Pickup & dispatch', 'Scan packages, validate handover, start trip'],
  ['In-transit monitoring', 'GPS, ETA, route deviation, scans and exceptions'],
  ['Final delivery', 'OTP, signature, photo or service-specific POD'],
  ['Reconciliation & closure', 'OMS, WMS, billing, COD and records'],
]
export const COD_MAX = 50000
export const RDS = {
  WMS: ['Picking initiated', 'Picking completed', 'Packing completed', 'Quality check passed', 'Shipment staged'],
  Merchant: ['Merchant marked ready to ship', 'Pickup rider assigned', 'Collected and received at FC'],
}
export const TERMINAL = ['DEL', 'RTO', 'CXL', 'CON', 'SPL']
export const isTerminal = (o) => TERMINAL.includes(o.st)

const now = () => Date.now()
export const lastEventAt = (o) => o.ev[o.ev.length - 1].t
export const ago = (t) => {
  const h = (now() - t) / HOUR
  return h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} d`
}
const dur = (h) => (h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : `${Math.round(h)} h`)
export const slaLeft = (o) => {
  const h = (o.sla - now()) / HOUR
  return h < 0 ? { late: true, text: `${dur(-h)} late` } : { late: false, text: `${dur(h)} left` }
}
// Masked phone for screens and documents: +91 98••••••12
export const maskPh = (p) => {
  const s = String(p ?? '')
  const d = s.replace(/\D/g, '')
  return d.length < 6 ? s || '—' : `${s.startsWith('+91') ? '+91 ' : ''}${d.slice(-10, -8)}••••••${d.slice(-2)}`
}
// Generic hold (exception ticket) or an inventory block from WMS / open hub discrepancy.
export const openDisc = (o) => DISC.find((d) => d.o === o.id && d.st === 'Open' && ['Missing', 'Damaged'].includes(d.ty))
export const blockOf = (o) => (o.blk ? `Inventory block: ${o.blk}` : o.hold ? `On hold: ${o.hold}` : openDisc(o) ? `Hub discrepancy ${openDisc(o).id} (${openDisc(o).ty.toLowerCase()})` : '')

export function log(o, loc, note) {
  o.ev.push({ t: now(), s: o.st, loc, note })
}

/* ---------- stage model ---------- */
export function lcStage(o) {
  // An inventory block keeps a ready order at readiness until WMS clears it.
  if (o.st === 'NEW') return !o.vld ? 0 : (o.rd ?? 9) < RDS[o.rdm].length || o.blk ? 1 : 2
  if (o.st === 'RTD') return 3
  if (o.st === 'MAN') {
    const t = o.trip && NETWORK.trips.find((x) => x.id === o.trip)
    return t && t.st === 'Planned' ? 5 : 4
  }
  if (o.st === 'DS') return 4
  if (['LH', 'INB'].includes(o.st)) return 6
  if (['OFD', 'HOLD', 'NDR'].includes(o.st)) return 7
  if (['CXL', 'CON', 'SPL'].includes(o.st)) return 9
  return o.cls ? 9 : 8
}

const minH = (o) => {
  const a = fcCity(o.fc)
  const b = STATIONS[o.stn].city
  return a === b ? 6 : Math.round(2 + hubDist(a, b) * 0.045 + 6)
}
export const phoneOk = (p) => /^\d{10}$/.test(String(p ?? '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''))
export const B2B_SVCS = ['Appointment', 'Dock delivery']
const SVC_KEY = { Appointment: 'Appointment (B2B)', 'Dock delivery': 'Dock delivery (B2B)' }

// Service against Network planning serviceability (radius, restrictions) and the delivery promise (cut-off).
function svcIssue(o) {
  const S = svc(o.pin)
  if (!S.L) return ''
  const row = (k) => S.L.find((x) => x[0] === k)
  const bad = [row(SVC_KEY[o.opt] ?? o.opt), o.ob && o.opt !== 'Open box' && row('Open box'), o.qc && row('Doorstep QC')].filter(Boolean).find((x) => !x[1])
  if (bad) return `${bad[0]} not available at ${o.pin}${bad[2] ? `: ${bad[2]}` : ''}`
  if (!SLA_H[o.opt] || !FCS[o.fc]) return ''
  const p = promise(o.fc, o.stn, o.opt, o.created)
  return p.no ?? ''
}

// [label, ok, detail]
export function valChecks(o) {
  const b2b = o.ch === 'B2B'
  const okSvc = b2b ? B2B_SVCS.includes(o.opt) : !B2B_SVCS.includes(o.opt)
  const same = o.opt !== 'Same day' || fcCity(o.fc) === STATIONS[o.stn].city
  const pin = STATIONS[o.stn].pins.includes(o.pin) && !UI_STATE.pinBlk[o.pin] && !UI_STATE.zoneOff[o.stn]
  const issue = okSvc && same && pin ? svcIssue(o) : ''
  const h = SLA_H[o.opt] || 72
  const mh = minH(o)
  const ph = phoneOk(o.phone)
  const aq = addrIQ(`${o.addr} ${o.pin}`, o.pin)
  const aOk = !!o.aconf || aq.sc >= ADDR_MIN
  return [
    ['Service type', okSvc && same && !issue, !okSvc ? `${o.opt} is not offered for ${o.ch}` : !same ? `Same day needs stock in ${CITIES[STATIONS[o.stn].city]}, but it ships from ${FCS[o.fc].name}` : issue || `${o.opt} · ${o.ch}`],
    ['Customer', !!o.cust && ph && !!o.addr, !o.cust ? 'Recipient name missing' : ph ? `${o.cust} · ${maskPh(o.phone)}` : 'Phone number is not a valid Indian number'],
    ['Address & PIN', pin, pin ? `${o.pin} served by ${STATIONS[o.stn].name}` : UI_STATE.pinBlk[o.pin] ? `${o.pin} is suspended: ${UI_STATE.pinBlk[o.pin]}` : `${o.pin} is not serviceable`],
    [
      'Payment',
      o.pay === 'COD' ? o.cod <= COD_MAX : o.pay === 'Credit' ? !!o.gst && !HOOKS.creditHold(o.cust) : true,
      o.pay === 'COD'
        ? o.cod <= COD_MAX ? `COD ${inr(o.cod)}, within the ${inr(COD_MAX)} limit` : `COD ${inr(o.cod)} is over the ${inr(COD_MAX)} limit`
        : o.pay === 'Credit' ? (HOOKS.creditHold(o.cust) ? `${o.cust} is on credit hold · release it in COD & Finance › Credit management` : `B2B credit · GSTIN ${o.gst || 'missing'}`) : 'Prepaid · payment captured in OMS',
    ],
    ['SLA', same && h >= mh, `${h} h promised · ${mh} h minimum on this lane`],
    [
      'Address quality',
      aOk,
      o.aconf ? 'Confirmed by the customer' : `Score ${aq.sc}/100${aq.sc < 100 ? ` · missing ${aq.c.filter((x) => !x[1]).map((x) => x[0].toLowerCase()).join(', ')}` : ''}${aOk ? '' : ` · needs ${ADDR_MIN}, confirm in Address intelligence`}`,
    ],
  ]
}
export const valFixes = (o) => {
  const c = valChecks(o)
  const f = []
  if (!c[0][1] && o.opt === 'Same day') f.push(['exp', 'Switch to Express'])
  if (!c[3][1] && o.pay === 'COD') f.push(['pay', 'Send payment link'])
  if (!c[5][1]) f.push(['addr', 'Confirm address with customer'])
  return f
}

export const lcTasks = (o) =>
  [`AWB + ${plural(o.pcs, 'label')}`, o.val > 50000 ? 'E-way bill' : '', o.pay === 'COD' ? `Collect ${inr(o.cod)}` : '', o.ob ? 'Open-box check' : '', o.qc ? 'Serial / IMEI check' : '', o.slot ? `Slot ${o.slot}` : '', 'OTP handover'].filter(Boolean)

export function legs(o) {
  const a = fcCity(o.fc)
  const b = STATIONS[o.stn].city
  const L = a === b ? [[FCS[o.fc].name, STATIONS[o.stn].name, 'Feeder']] : [[FCS[o.fc].name, HUBS[a].name, 'First mile'], [HUBS[a].name, HUBS[b].name, 'Line-haul'], [HUBS[b].name, STATIONS[o.stn].name, 'Shuttle']]
  return [...L, [STATIONS[o.stn].name, 'Customer', 'Last mile']]
}

export const podReq = (o) =>
  [['OTP', o.pay !== 'Prepaid' || o.val >= 5000], ['Signature', o.ch === 'B2B' || o.val >= 20000], ['Photo', (o.pay === 'COD' && o.cod >= 2000) || o.ob], ['Serial check', o.qc], ['GRN sign-off', o.opt === 'Dock delivery'], ['ID check at counter', o.st === 'HOLD']]
    .filter((x) => x[1])
    .map((x) => x[0])

// Closure checks: [label, ok (true | false | null = not applicable), note]
export function clChecks(o) {
  const run = NETWORK.drs.find((d) => d.ids.includes(o.id))
  if (o.st === 'RTO')
    return [
      ['Returned to warehouse', !!o.rtoRecv, o.rtoRecv ? 'Goods receipt posted in WMS' : 'Waiting for WMS handover'],
      ['OMS updated', true, 'Return status sent to OMS'],
      ['WMS updated', o.rtoRecv ? true : false, o.rtoRecv ? 'Restocked' : 'Not yet received'],
      ['COD reconciled', null, 'Nothing collected'],
      ['Billing', true, 'RTO charge raised'],
    ]
  const cash = o.pay === 'COD' && o.pod?.pm === 'Cash'
  return [
    ['Proof of delivery', !!o.pod, o.pod ? `${o.pod.pm === 'Cash' || o.pod.pm === 'UPI' ? 'OTP + payment' : 'OTP'} captured` : 'Missing'],
    ['OMS updated', true, 'Delivery completed event sent'],
    ['WMS updated', o.src === 'WMS' ? true : null, o.src === 'WMS' ? 'Dispatch confirmed' : 'Not a WMS order'],
    ['COD reconciled', o.pay !== 'COD' ? null : cash ? run?.st === 'Closed' : true, o.pay !== 'COD' ? 'Prepaid' : cash ? (run?.st === 'Closed' ? 'Cash handed in at station' : 'Run sheet still open') : 'UPI settled'],
    ['Billing', true, 'Freight billing event created'],
  ]
}
export const clOk = (o) => !clChecks(o).some((c) => c[1] === false)

/* ---------- riders ---------- */
export function riderLoad(stn, r) {
  return NETWORK.orders.filter((o) => o.stn === stn && o.rider === r && o.st === 'OFD').length
}
// The third rider at each station has no open-box / doorstep-QC certification (sample data).
export const riderSkillGap = (o, i) => (i === 2 && (o.ob || o.qc) ? `Missing ${o.ob ? 'Open box' : 'Doorstep QC'}` : '')
// Least-loaded rider who has the skills the shipment needs; falls back to anyone when nobody qualifies.
export function bestRider(o) {
  const all = RIDERS[o.stn].map((r, i) => [r, riderLoad(o.stn, r), riderSkillGap(o, i)])
  const ok = all.filter((x) => !x[2])
  return (ok.length ? ok : all).sort((a, b) => a[1] - b[1])[0]
}

/* ---------- actions ---------- */
const fcLoc = (o) => FCS[o.fc].name
const stnLoc = (o) => STATIONS[o.stn].name
const done = (fn) => (...a) => {
  const r = fn(...a)
  bump()
  return r
}

// Customer confirms the address on WhatsApp: the locality is added if missing and the location pinned.
// A missing house number is never invented; the confirmation itself is what lets validation pass.
export const confirmAddress = done((o) => {
  if (o.stn && STATIONS[o.stn] && !norm(o.addr).includes(localityOf(o.stn))) o.addr = `${o.addr}, ${STATIONS[o.stn].area}`
  o.aconf = true
  log(o, 'Delivez DMS', 'Address confirmed by customer on WhatsApp · location pin received')
})

// WMS reports a QC failure or stock discrepancy: the order stays at readiness until released.
export const reportBlock = done((o, reason) => {
  o.blk = reason
  log(o, fcLoc(o), `Inventory block: ${reason} · shipment held at readiness`)
})
export const releaseHold = done((o, who = 'Ops user') => {
  const what = [o.blk && `inventory block (${o.blk})`, o.hold && `hold (${o.hold})`].filter(Boolean).join(' and ')
  if (!what) return false
  delete o.blk
  delete o.hold
  log(o, 'Delivez DMS', `Released ${what} by ${who}`)
  return true
})

export const validate = done((o) => {
  if (o.st !== 'NEW' || o.vld) return true
  const bad = valChecks(o).filter((c) => !c[1])
  if (!bad.length) {
    o.vld = true
    delete o.vErr
    log(o, 'Delivez OMS', 'Order validated: service type, customer, address, payment and SLA')
    return true
  }
  o.vErr = bad.map((c) => c[0])
  log(o, 'Delivez OMS', `Validation failed: ${bad.map((c) => c[2]).join('; ')}`)
  return false
})

export const applyFix = done((o, k) => {
  if (k === 'exp') {
    o.opt = 'Express'
    o.sla = o.created + SLA_H.Express * HOUR
    log(o, 'Delivez OMS', 'Service changed from Same day to Express · customer notified')
  } else if (k === 'addr') {
    confirmAddress(o)
  } else {
    o.pay = 'Prepaid'
    o.cod = 0
    log(o, 'Delivez OMS', 'Payment link paid by customer · converted to prepaid')
  }
  delete o.vErr
  return validate(o)
})

export const readyStep = done((o) => {
  const steps = RDS[o.rdm]
  if ((o.rd ?? 0) >= steps.length || o.blk) return ''
  const note = steps[o.rd ?? 0]
  o.rd = (o.rd ?? 0) + 1
  log(o, o.rdm === 'WMS' ? fcLoc(o) : 'Merchant', note)
  return note
})

export const createAwb = done((o) => {
  if (o.st !== 'NEW' || lcStage(o) !== 2 || blockOf(o)) return false
  const n = ++UI_STATE.seq.awb
  o.awb = `${CFG.awb}${n}${n % 7}` // prefix from Administration › Configurations
  // E-way bill for any consignment over ₹50,000 (12 digits); keep one already entered at creation.
  if (o.val > 50000 && !o.ewb) o.ewb = `EWB ${180000000000 + n}`
  o.st = 'RTD'
  log(o, fcLoc(o), `AWB ${o.awb} generated · ${plural(o.pcs, 'label')} printed${o.ewb ? ` · e-way bill ${o.ewb}` : ''}`)
  return true
})

export const manifest = done((o) => {
  if (o.st !== 'RTD' || blockOf(o)) return ''
  return createManifests([o])[0]?.id ?? ''
})
const setBags = (t, st) => (t.mfs || []).forEach((id) => {
  const m = MFS.find((x) => x.id === id)
  if (m) m.st = st
})

export const laneOf = (o) => {
  const a = fcCity(o.fc)
  const b = STATIONS[o.stn].city
  return a === b ? `F|${o.fc}|${o.stn}` : `L|${a}|${b}`
}
export const suggestVehicle = (wt, feeder) => (feeder ? ['Tata Ace', 'Bolero Pickup', '14 ft'] : ['17 ft', '20 ft', '24 ft', '32 ft MXL']).find((v) => VCAP[v] >= wt) ?? '32 ft SXL'

const TRIP_DRIVERS = ['Baldev Singh', 'Murugan S', 'Rajesh Yadav', 'Anil Pawar']
// Driver the next trip would get (offset = how many trips are created before it in the same action).
export const nextDriver = (offset = 0) => TRIP_DRIVERS[(UI_STATE.seq.trip + 1 + offset) % TRIP_DRIVERS.length]
export const assignVehicle = done((orders, driver) => {
  const o0 = orders[0]
  const [kind, a, b] = laneOf(o0).split('|')
  const feeder = kind === 'F'
  const wt = orders.reduce((s, o) => s + o.wt, 0)
  const from = feeder ? fcCity(a) : a
  const vt = suggestVehicle(wt, feeder)
  const hrs = feeder ? 1.5 : +(2 + hubDist(a, b) * 0.045).toFixed(1)
  const t = {
    id: `${feeder ? 'FD' : 'LH'}${++UI_STATE.seq.trip}`, kind: feeder ? 'Feeder' : 'Line-haul', from, to: feeder ? b : b, fc: o0.fc, vt,
    veh: `${{ BLR: 'KA', BOM: 'MH', DEL: 'HR', HYD: 'TS', MAA: 'TN', CCU: 'WB', NAG: 'MH' }[from]} 0${(UI_STATE.seq.trip % 9) + 1} AB ${4000 + UI_STATE.seq.trip}`,
    drv: driver ?? TRIP_DRIVERS[UI_STATE.seq.trip % TRIP_DRIVERS.length], hrs, st: 'Planned', etd: now() + 40 * 60e3,
    eta: now() + 40 * 60e3 + hrs * HOUR, shp: orders.length, bags: new Set(orders.map((o) => o.mf)).size, wt: Math.round(wt), seal: `TS${5000000 + UI_STATE.seq.trip}`, handover: false, sealOk: null,
  }
  t.mfs = [...new Set(orders.map((o) => o.mf).filter(Boolean))]
  t.mfs.forEach((id) => {
    const m = MFS.find((x) => x.id === id)
    if (m) m.trip = t.id
  })
  NETWORK.trips.push(t)
  orders.forEach((o) => {
    o.trip = t.id
    log(o, fcLoc(o), `Loaded on ${t.id} · ${t.vt} ${t.veh} · driver ${t.drv}`)
  })
  return t
})

export const assignRider = done((o, rider) => {
  if (blockOf(o)) return false
  const was = o.rider
  o.rider = rider
  if (['DS', 'NDR'].includes(o.st)) o.st = 'OFD'
  log(o, stnLoc(o), was && was !== rider ? `Reassigned from ${was} to ${rider}` : `Out for delivery with ${rider}`)
  return true
})

export const confirmHandover = done((t) => {
  t.handover = now()
})
export const startTrip = done((t) => {
  if (!t.handover) return false
  t.st = 'Departed'
  t.dep = now()
  t.eta = now() + t.hrs * HOUR
  setBags(t, 'In transit')
  NETWORK.orders.filter((o) => o.trip === t.id && o.st === 'MAN').forEach((o) => {
    o.st = 'LH'
    log(o, fcLoc(o), `Departed on ${t.id} · ${t.veh} (${t.vt}) · seal ${t.seal}`)
  })
  return true
})
// sealRead: the trip seal read at the gate. Omitted → seal assumed intact (older callers).
export const arriveTrip = done((t, sealRead) => {
  t.st = 'Arrived'
  t.arr = now()
  if (sealRead === undefined) t.sealOk = true
  else {
    t.sealRead = String(sealRead).trim().toUpperCase()
    t.sealOk = t.sealRead === String(t.seal ?? '').trim().toUpperCase()
  }
  setBags(t, 'Received')
  NETWORK.orders.filter((o) => o.trip === t.id && o.st === 'LH').forEach((o) => {
    o.st = 'INB'
    log(o, t.kind === 'Feeder' ? stnLoc(o) : HUBS[t.to]?.name ?? stnLoc(o), `Arrived on ${t.id} · ${t.sealOk ? 'seal intact' : `seal mismatch (read ${t.sealRead}, expected ${t.seal})`}`)
  })
})
export const arriveOrder = done((o) => {
  o.st = 'INB'
  log(o, HUBS[STATIONS[o.stn].city].name, 'Arrived at destination gateway · seal intact')
})
export const inboundScan = done((o) => {
  if (o.st !== 'INB') return false
  o.st = 'DS'
  log(o, stnLoc(o), 'Inbound scanned at delivery station')
  return true
})
export const recordPod = done((o) => {
  o.pod = { t: now(), pm: o.pay === 'COD' ? 'UPI' : o.pay }
  o.st = 'DEL'
  log(o, stnLoc(o), `Delivered · received by ${o.cust} · OTP verified${o.pay === 'COD' ? ` · ${inr(o.cod)} by UPI` : ''}`)
})
export const closeOrder = done((o) => {
  if (lcStage(o) !== 8 || !clOk(o)) return ''
  o.bill = `FRT/26-27/${++UI_STATE.seq.bill}`
  o.cls = now()
  log(o, 'Delivez Vault', `Closed · OMS${o.src === 'WMS' ? ' and WMS' : ''} updated · freight invoice ${o.bill}${o.pay === 'COD' ? ' · COD reconciled' : ''}`)
  return o.bill
})

/* ---------- record changes (All deliveries) ---------- */
export const addNote = done((o, text, who) => {
  o.notes.push({ t: now(), who, text })
  log(o, 'Delivez DMS', `Note: ${text}`)
})
// Slot hours: '16:00–19:00' → [16, 19]; '10:30 dock slot' → [10.5, 11.5].
export const slotHours = (s) => {
  const [a, b] = String(s).split('–').map((x) => {
    const m = String(x).match(/(\d{1,2}):(\d{2})/)
    return m ? +m[1] + +m[2] / 60 : NaN
  })
  return [a, Number.isNaN(b) ? a + 1 : b]
}
export const DAY_NAMES = ['today', 'tomorrow', 'day after']
// Why a slot cannot be booked for this shipment ('' = it can).
export function slotIssue(o, dayOffset, slot) {
  const [, end] = slotHours(slot)
  if (Number.isNaN(end)) return 'Choose a valid slot'
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  const day = d.getTime() + dayOffset * 24 * HOUR
  if (dayOffset === 0 && new Date().getHours() + new Date().getMinutes() / 60 >= end - 0.5) return `${slot} today has already ended or is about to`
  if (dayOffset === 0 && !['INB', 'DS', 'OFD', 'NDR', 'HOLD'].includes(o.st)) return 'Not at the destination city yet: the earliest day is tomorrow'
  if (o.stn && slotsOf(o.stn).includes(slot)) {
    if (slotClosed(o.stn, slot, day)) return `${slot} is closed at ${STATIONS[o.stn].name} on that day (closed slot or blackout)`
    if (o.slot !== slot && slotUsed(o.stn, slot, day) >= slotCap(o.stn, slot)) return `${slot} is full at ${STATIONS[o.stn].name}`
  }
  return ''
}
// Returns '' when rescheduled, otherwise the reason it was refused.
export const reschedule = done((o, dayOffset, slot) => {
  if (isTerminal(o)) return 'This shipment is already closed'
  const bad = slotIssue(o, dayOffset, slot)
  if (bad) return bad
  const d0 = new Date()
  d0.setHours(0, 0, 0, 0)
  o.slot = slot
  o.sla = d0.getTime() + dayOffset * 24 * HOUR + slotHours(slot)[1] * HOUR
  if (o.st === 'NDR') o.st = 'DS'
  log(o, 'Delivez DMS', `Rescheduled to ${DAY_NAMES[dayOffset] ?? `+${dayOffset} days`} ${slot}`)
  return ''
})
export const MAX_ATT = 3
// Only a shipment out for delivery can fail an attempt; anywhere else the exception is a hold with a ticket.
// Returns a short description of what happened.
export const raiseException = done((o, reason) => {
  if (o.st === 'OFD') {
    o.att++
    o.ndr = { r: reason, t: now() }
    o.st = 'NDR'
    log(o, stnLoc(o), `Attempt ${o.att} of ${MAX_ATT} failed: ${reason}`)
    if (o.att >= MAX_ATT) {
      o.st = 'RTO'
      log(o, stnLoc(o), `Auto return-to-origin after ${MAX_ATT} failed attempts`)
      return `Attempt ${o.att} failed · returning to origin`
    }
    return `Attempt ${o.att} of ${MAX_ATT} failed`
  }
  o.hold = reason
  log(o, 'Delivez DMS', `Put on hold · ticket opened: ${reason}`)
  return 'Shipment put on hold · ticket opened'
})
// Still at the origin FC: nothing has left the building, so the shipment is cancelled, not returned.
export const atOrigin = (o) => ['NEW', 'RTD'].includes(o.st) || (o.st === 'MAN' && (!o.trip || NETWORK.trips.find((t) => t.id === o.trip)?.st === 'Planned'))
export const cancelDelivery = done((o) => {
  if (atOrigin(o)) {
    const awb = o.awb
    if (o.mf) {
      const m = MFS.find((x) => x.id === o.mf)
      if (m) m.ids = m.ids.filter((id) => id !== o.id)
      delete o.mf
    }
    delete o.trip
    o.st = 'CXL'
    o.awb = ''
    log(o, 'Delivez OMS', `Cancelled before dispatch${awb ? ` · AWB ${awb} voided` : ''}`)
    return awb ? 'Cancelled and AWB voided' : 'Cancelled'
  }
  o.icp = true
  o.st = 'RTO'
  log(o, 'Delivez DMS', 'Cancelled after pickup · intercept raised, returning to origin')
  return 'Intercept raised · return to origin started'
})
const NUMK = ['wt', 'pcs', 'val']
const fieldOk = (k, v) => (k === 'wt' || k === 'val' ? Number.isFinite(+v) && +v > 0 : k === 'pcs' ? Number.isInteger(+v) && +v >= 1 : true)
export const editFields = done((o, patch, who) => {
  const cur = (k) => (k === 'ob' ? (o.ob ? 'Yes' : 'No') : NUMK.includes(k) ? String(+(o[k] ?? 0)) : String(o[k] ?? ''))
  const nxt = (k, v) => (k === 'ob' ? (v === true || v === 'Yes' ? 'Yes' : 'No') : NUMK.includes(k) ? String(+v) : String(v ?? ''))
  const changes = Object.entries(patch).filter(([k, v]) => fieldOk(k, v) && cur(k) !== nxt(k, v))
  changes.forEach(([k, v]) => (o[k] = NUMK.includes(k) ? +v : k === 'ob' ? nxt(k, v) === 'Yes' : v))
  if (changes.length) log(o, 'Delivez DMS', `Edited by ${who}: ${changes.map(([k]) => k).join(', ')}`)
  return changes.length
})

/* ---------- create ---------- */
// New orders start at "Order received": not validated, readiness not started (WMS still has to pick and
// pack). Options: validate (default true) runs the validation checks straight away and records any
// failures on the order; ready: true marks WMS readiness complete (goods already packed and staged);
// rdm: 'Merchant' for goods collected from a merchant. Returns the order.
export const createOrder = done((f) => {
  const stn = f.stn ?? stationOfPin(f.pin)
  if (!STATIONS[stn]) throw new Error(`PIN ${f.pin} is not served by any Delivez station`)
  const city = STATIONS[stn].city
  const fc = f.fc ?? Object.keys(FCS).find((k) => FCS[k].city === city) ?? 'BLR-FC1'
  const sku = SKUS.find((s) => s.sku === f.sku)
  const qty = +f.qty || 1
  const val = f.val ?? (sku ? sku.p * qty : 0)
  const created = now()
  const o = {
    id: `OMS-${++UI_STATE.seq.ord}`, src: f.src ?? 'OMS', ref: `SO-${100000 + UI_STATE.seq.ord}`, inv: f.inv || `INV/26-27/${UI_STATE.seq.ord}`,
    awb: '', ch: f.ch ?? 'E-commerce', opt: f.opt ?? 'Standard', pay: f.pay ?? 'Prepaid', val, cod: f.pay === 'COD' ? +f.cod || val : 0,
    wt: +(f.wt ?? (sku ? sku.w * qty : 1)).toFixed(1), pcs: f.pcs ?? 1, dims: f.dims ?? '30×20×15',
    items: f.items ?? (sku ? [{ sku: sku.sku, n: sku.n, q: qty, p: sku.p, sr: '' }] : []),
    item: f.item ?? (sku ? (qty > 1 ? `${sku.n} × ${qty}` : sku.n) : 'Parcel'),
    cust: f.name, phone: f.phone ?? '', addr: f.addr ?? '', pin: f.pin, slot: f.slot ?? '', ob: !!f.ob, qc: !!f.qc, gst: f.gst ?? '',
    rdm: f.rdm === 'Merchant' ? 'Merchant' : 'WMS', fc, stn, city, created, sla: f.sla ?? created + (SLA_H[f.opt] ?? 72) * HOUR, st: 'NEW', att: 0, rider: '', notes: [],
    vld: false, rd: 0, via: f.via,
  }
  if (f.ewb) o.ewb = f.ewb
  if (f.lr) o.lr = f.lr
  if (f.extra) Object.assign(o, f.extra)
  if (f.ready) o.rd = RDS[o.rdm].length
  o.ev = [{ s: 'NEW', t: created, loc: FCS[fc].name, note: `Order created manually (${f.via})` }]
  NETWORK.orders.push(o)
  if (f.validate !== false) validate(o)
  return o
})
