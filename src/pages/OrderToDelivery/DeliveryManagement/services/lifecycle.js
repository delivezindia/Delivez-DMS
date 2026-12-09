// Delivery lifecycle rules and actions (dummy, in-memory). Every action mutates the sample
// network, writes a tracking event and calls bump() so the screens refresh.
import { CITIES, FULFILMENT_CENTRES as FCS, STATIONS, stationOfPin } from '@/config/scope.js'
import { HOUR, HUBS, NETWORK, RIDERS, SKUS, SLA_H, VCAP, fcCity, hubDist } from '@/data/network.js'
import { HOOKS, UI_STATE, bump } from '@/data/store.js'
import { CFG } from '@/data/admin.js'
import { MFS, createManifests } from '@/data/hub.js'
import { inr, plural } from '@/utils/format.js'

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
export const slaLeft = (o) => {
  const h = (o.sla - now()) / HOUR
  return h < 0 ? { late: true, text: `${Math.round(-h)} h late` } : { late: false, text: `${Math.round(h)} h left` }
}

export function log(o, loc, note) {
  o.ev.push({ t: now(), s: o.st, loc, note })
}

/* ---------- stage model ---------- */
export function lcStage(o) {
  if (o.st === 'NEW') return !o.vld ? 0 : (o.rd ?? 9) < RDS[o.rdm].length ? 1 : 2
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
const phoneOk = (p) => /^\d{10}$/.test(String(p).replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''))

// [label, ok, detail]
export function valChecks(o) {
  const b2b = o.ch === 'B2B'
  const B = ['Appointment', 'Dock delivery']
  const okSvc = b2b ? B.includes(o.opt) : !B.includes(o.opt)
  const same = o.opt !== 'Same day' || fcCity(o.fc) === STATIONS[o.stn].city
  const pin = STATIONS[o.stn].pins.includes(o.pin) && !UI_STATE.pinBlk[o.pin] && !UI_STATE.zoneOff[o.stn]
  const h = SLA_H[o.opt] || 72
  const mh = minH(o)
  const ph = phoneOk(o.phone)
  return [
    ['Service type', okSvc && same, !okSvc ? `${o.opt} is not offered for ${o.ch}` : !same ? `Same day needs stock in ${CITIES[STATIONS[o.stn].city]}, but it ships from ${FCS[o.fc].name}` : `${o.opt} · ${o.ch}`],
    ['Customer', !!o.cust && ph && !!o.addr, ph ? `${o.cust} · ${o.phone}` : 'Phone number is not a valid Indian number'],
    ['Address & PIN', pin, pin ? `${o.pin} served by ${STATIONS[o.stn].name}` : UI_STATE.pinBlk[o.pin] ? `${o.pin} is suspended: ${UI_STATE.pinBlk[o.pin]}` : `${o.pin} is not serviceable`],
    [
      'Payment',
      o.pay === 'COD' ? o.cod <= COD_MAX : o.pay === 'Credit' ? !!o.gst && !HOOKS.creditHold(o.cust) : true,
      o.pay === 'COD'
        ? o.cod <= COD_MAX ? `COD ${inr(o.cod)}, within the ${inr(COD_MAX)} limit` : `COD ${inr(o.cod)} is over the ${inr(COD_MAX)} limit`
        : o.pay === 'Credit' ? (HOOKS.creditHold(o.cust) ? `${o.cust} is on credit hold · release it in COD & Finance › Credit management` : `B2B credit · GSTIN ${o.gst || 'missing'}`) : 'Prepaid · payment captured in OMS',
    ],
    ['SLA', same && h >= mh, `${h} h promised · ${mh} h minimum on this lane`],
  ]
}
export const valFixes = (o) => {
  const c = valChecks(o)
  const f = []
  if (!c[0][1] && o.opt === 'Same day') f.push(['exp', 'Switch to Express'])
  if (!c[3][1] && o.pay === 'COD') f.push(['pay', 'Send payment link'])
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
export function bestRider(o) {
  return RIDERS[o.stn].map((r) => [r, riderLoad(o.stn, r)]).sort((a, b) => a[1] - b[1])[0]
}

/* ---------- actions ---------- */
const fcLoc = (o) => FCS[o.fc].name
const stnLoc = (o) => STATIONS[o.stn].name
const done = (fn) => (...a) => {
  const r = fn(...a)
  bump()
  return r
}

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
  if ((o.rd ?? 0) >= steps.length) return ''
  const note = steps[o.rd ?? 0]
  o.rd = (o.rd ?? 0) + 1
  log(o, o.rdm === 'WMS' ? fcLoc(o) : 'Merchant', note)
  return note
})

export const createAwb = done((o) => {
  if (o.st !== 'NEW' || lcStage(o) !== 2) return false
  const n = ++UI_STATE.seq.awb
  o.awb = `${CFG.awb}${n}${n % 7}` // prefix from Administration › Configurations
  if (o.val > 50000) o.ewb = `EWB ${181200450 + n}`
  o.st = 'RTD'
  log(o, fcLoc(o), `AWB ${o.awb} generated · ${plural(o.pcs, 'label')} printed${o.ewb ? ` · e-way bill ${o.ewb}` : ''}`)
  return true
})

export const manifest = done((o) => {
  if (o.st !== 'RTD') return ''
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

export const assignVehicle = done((orders) => {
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
    drv: ['Baldev Singh', 'Murugan S', 'Rajesh Yadav', 'Anil Pawar'][UI_STATE.seq.trip % 4], hrs, st: 'Planned', etd: now() + 40 * 60e3,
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
  const was = o.rider
  o.rider = rider
  if (['DS', 'NDR'].includes(o.st)) o.st = 'OFD'
  log(o, stnLoc(o), was && was !== rider ? `Reassigned from ${was} to ${rider}` : `Out for delivery with ${rider}`)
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
export const arriveTrip = done((t) => {
  t.st = 'Arrived'
  t.arr = now()
  t.sealOk = true
  setBags(t, 'Received')
  NETWORK.orders.filter((o) => o.trip === t.id && o.st === 'LH').forEach((o) => {
    o.st = 'INB'
    log(o, t.kind === 'Feeder' ? stnLoc(o) : HUBS[t.to]?.name ?? stnLoc(o), `Arrived on ${t.id} · seal intact`)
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
export const reschedule = done((o, dayOffset, slot) => {
  const d0 = new Date()
  d0.setHours(0, 0, 0, 0)
  o.slot = slot
  o.sla = d0.getTime() + dayOffset * 24 * HOUR + (parseInt(slot, 10) + 3) * HOUR
  if (o.st === 'NDR') o.st = 'DS'
  log(o, 'Delivez DMS', `Rescheduled to ${['today', 'tomorrow', 'day after'][dayOffset] ?? `+${dayOffset} days`} ${slot}`)
})
export const raiseException = done((o, reason) => {
  if (['OFD', 'DS'].includes(o.st)) {
    o.att++
    o.ndr = { r: reason, t: now() }
    o.st = 'NDR'
    log(o, stnLoc(o), `Attempt ${o.att} failed: ${reason}`)
  } else {
    o.hold = reason
    log(o, 'Delivez DMS', `Put on hold · ticket opened: ${reason}`)
  }
})
export const cancelDelivery = done((o) => {
  if (['NEW', 'RTD'].includes(o.st)) {
    const awb = o.awb
    o.st = 'CXL'
    o.awb = ''
    log(o, 'Delivez OMS', `Cancelled before pickup${awb ? ` · AWB ${awb} voided` : ''}`)
    return 'Cancelled and AWB voided'
  }
  o.icp = true
  o.st = 'RTO'
  log(o, 'Delivez DMS', 'Cancelled after pickup · intercept raised, returning to origin')
  return 'Intercept raised · return to origin started'
})
export const editFields = done((o, patch, who) => {
  const changes = Object.entries(patch).filter(([k, v]) => String(o[k] ?? '') !== String(v))
  changes.forEach(([k, v]) => (o[k] = k === 'wt' || k === 'pcs' ? +v : k === 'ob' ? v === 'Yes' : v))
  if (changes.length) log(o, 'Delivez DMS', `Edited by ${who}: ${changes.map(([k]) => k).join(', ')}`)
  return changes.length
})

/* ---------- create ---------- */
export const createOrder = done((f) => {
  const stn = f.stn ?? stationOfPin(f.pin)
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
    cust: f.name, phone: f.phone, addr: f.addr, pin: f.pin, slot: f.slot ?? '', ob: !!f.ob, qc: false, gst: f.gst ?? '',
    rdm: 'WMS', fc, stn, city, created, sla: created + (SLA_H[f.opt] ?? 72) * HOUR, st: 'NEW', att: 0, rider: '', notes: [],
    vld: true, rd: RDS.WMS.length, via: f.via,
  }
  o.ev = [{ s: 'NEW', t: created, loc: FCS[fc].name, note: `Order created manually (${f.via})` }]
  NETWORK.orders.push(o)
  return o
})
