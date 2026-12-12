// Seeded sample network for the frontend-only phase: orders, trips, run sheets, returns, transfers.
// Same seed every load, so numbers stay stable between refreshes. Replace with API data later.
import { CITIES, FULFILMENT_CENTRES as FCS, STATIONS as STNS } from '@/config/scope.js'
import SEED from './artifactSeed.json'

export const NOW = Date.now()
export const HOUR = 3600e3

/* ---------- master data ---------- */
export const HUBS = {
  BLR: { name: 'Bengaluru Gateway', x: 176, y: 392, state: ['KA', 'Karnataka'] },
  BOM: { name: 'Mumbai Gateway', x: 90, y: 270, state: ['MH', 'Maharashtra'] },
  DEL: { name: 'Delhi NCR Gateway', x: 186, y: 92, state: ['DL', 'Delhi NCR'] },
  HYD: { name: 'Hyderabad Gateway', x: 200, y: 318, state: ['TS', 'Telangana'] },
  MAA: { name: 'Chennai Gateway', x: 238, y: 398, state: ['TN', 'Tamil Nadu'] },
  CCU: { name: 'Kolkata Gateway', x: 332, y: 212, state: ['WB', 'West Bengal'] },
  NAG: { name: 'Nagpur Gateway', x: 204, y: 248, state: ['MH', 'Maharashtra'] },
}
export const LANES = [
  ['BLR', 'BOM'], ['BLR', 'DEL'], ['BLR', 'HYD'], ['BLR', 'MAA'], ['BOM', 'DEL'], ['DEL', 'CCU'], ['DEL', 'NAG'],
  ['NAG', 'HYD'], ['HYD', 'MAA'], ['BOM', 'NAG'], ['CCU', 'NAG'], ['BLR', 'CCU'], ['BOM', 'HYD'], ['DEL', 'HYD'],
]
const RIDER_NAMES = ['Manjunath K', 'Suresh B', 'Imran P', 'Ravi T', 'Abdul R', 'Ganesh M', 'Vinod S', 'Prakash N', 'Salim A', 'Deepak J', 'Harish V', 'Mohan L', 'Yusuf K', 'Santosh D', 'Ajay R', 'Farhan S', 'Naveen C', 'Kiran G', 'Rahul P', 'Tushar W', 'Asif M', 'Bala S', 'Dinesh K', 'Gopal R', 'Irfan H', 'Jagan P', 'Karthik V', 'Lokesh B', 'Mahesh A', 'Nitin D']
export const RIDERS = Object.fromEntries(Object.keys(STNS).map((k, i) => [k, RIDER_NAMES.slice(i * 3, i * 3 + 3)]))
export const SKUS = [
  { sku: 'EL-HP-220', n: 'Wireless headphones', p: 2499, w: 0.6, sr: 1 },
  { sku: 'AP-TS-M', n: 'Cotton T-shirt · M', p: 699, w: 0.3 },
  { sku: 'FW-RN-08', n: 'Running shoes · UK 8', p: 3299, w: 1.1 },
  { sku: 'EL-PH-128', n: 'Smartphone 128 GB', p: 18999, w: 0.5, sr: 1 },
  { sku: 'HM-MX-750', n: 'Mixer grinder 750 W', p: 3499, w: 3.2 },
  { sku: 'BT-SK-05', n: 'Skincare kit', p: 1299, w: 0.7 },
  { sku: 'HM-BS-QN', n: 'Bedsheet set · Queen', p: 1899, w: 1.4 },
  { sku: 'EL-SW-02', n: 'Smartwatch', p: 4999, w: 0.3, sr: 1 },
  { sku: 'GR-RC-05', n: 'Basmati rice 5 kg', p: 749, w: 5.1 },
  { sku: 'ST-NB-A5', n: 'Notebook pack A5 ×6', p: 399, w: 1.2 },
  { sku: 'EL-LP-14', n: 'Laptop 14-inch', p: 54990, w: 1.9, sr: 1 },
]
export const SLOTS = ['10:00–13:00', '13:00–16:00', '16:00–19:00', '19:00–21:00']
export const NDR_REASONS = ['Customer not available', 'Customer asked to reschedule', 'Address incomplete or not found', 'Customer refused', 'COD amount not ready', 'Premises closed', 'Entry restricted at gate', 'Phone unreachable']

export const SLA_H = { 'Same day': 10, Express: 24, Standard: 72, 'Scheduled slot': 48, 'Pickup point': 72, 'Open box': 72, Appointment: 48, 'Dock delivery': 48 }
export const CHANNELS = ['E-commerce', 'D2C', 'B2B']
export const CH_TO_BIZ = { B2B: 'biz', 'E-commerce': 'exp', D2C: 'one' }

// Shipment statuses: code → [shown as, tone, status name]. "Shown as" follows the product reference
// (Shipment status and the stage that sets it); the status name is kept for tooltips and exports.
export const ST = {
  NEW: ['Received', 'n'], RTD: ['AWB ready', 'y'], MAN: ['Manifested', 'y'], LH: ['In line-haul', 'b'],
  INB: ['At hub · inbound due', 'b'], DS: ['At station', 'b'], OFD: ['Out for delivery', 'y'], HOLD: ['Held for pickup', 'b'],
  NDR: ['Undelivered', 'r'], DEL: ['Delivered', 'g'], RTO: ['Return to origin', 'r'], CXL: ['Cancelled', 'n'], CON: ['Consolidated', 'n'], SPL: ['Split', 'n'],
}
export const PIPELINE = ['NEW', 'RTD', 'MAN', 'LH', 'INB', 'DS', 'HOLD', 'OFD', 'NDR', 'DEL', 'RTO']

export const VCOST = { '32 ft MXL': 52, '32 ft SXL': 50, '24 ft': 40, '20 ft': 34, '17 ft': 30, 'Tata Ace': 16, 'Bolero Pickup': 18, '14 ft': 24 }
export const VCAP = { '32 ft MXL': 7000, '32 ft SXL': 9000, '24 ft': 5000, '20 ft': 4000, '17 ft': 3000, 'Tata Ace': 750, 'Bolero Pickup': 1200, '14 ft': 2000 }
// The artifact extends both tables at boot (Object.assign(VCAP/VCOST, ...)) with the station and specialised
// vehicles, so a trip matched to a reefer or secure van is checked against that vehicle's real capacity.
Object.assign(VCAP, { 'EV cargo loader': 500, 'Cargo 3W': 600, 'Reefer 14 ft': 2500, 'Medical van': 800, 'Secure van': 1000, 'Fragile-cargo van': 1200 })
Object.assign(VCOST, { 'EV cargo loader': 4, 'Cargo 3W': 7, 'Reefer 14 ft': 38, 'Medical van': 26, 'Secure van': 30, 'Fragile-cargo van': 24 })

export const stationCity = (stn) => STNS[stn].city
export const fcCity = (fc) => FCS[fc].city
export const hubDist = (a, b) => Math.hypot(HUBS[a].x - HUBS[b].x, HUBS[a].y - HUBS[b].y)
/* ---------- sample data: the artifact's own seed ---------- */
// artifactSeed.json is the state the Delivez DMS artifact builds on a fresh load ("Reset sample data"):
// its seed() run with the same random seed (74 orders through AWB → manifest → trip → station → run sheet →
// POD / NDR, returns and stock transfers), then its start-up migrations (readiness, integration, planning,
// debagging, duplicate OMS message, station stock). Same ids, AWBs, bags, trips, riders and run sheets as the
// artifact. Times were captured at SEED.at and are moved forward so the sample is as old as on a fresh load.
const SHIFT = NOW - SEED.at
const shiftT = (v) => {
  if (Array.isArray(v)) return v.map(shiftT)
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shiftT(x)]))
  return typeof v === 'number' && Math.abs(v - SEED.at) < 400 * 24 * HOUR ? v + SHIFT : v
}
const S = shiftT(SEED)
const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
// Artifact rdmOf: who confirms readiness, WMS or the merchant.
const rdmOf = (o) => (o.src === 'OMS' && o.ch !== 'B2B' && h01(`${o.id}mp`) < 0.5 ? 'Merchant' : 'WMS')

// Orders keep the artifact fields; customer name, phone and GSTIN are flattened the way the screens read them.
const orders = S.orders.map((a) => {
  const { cust, ...o } = a
  return {
    ...o, awb: o.awb || '', cust: cust.n, phone: cust.ph, gst: cust.gst || '', attn: cust.c || '',
    item: o.items.map((i) => (i.q > 1 ? `${i.n} × ${i.q}` : i.n)).join(', '), city: stationCity(o.stn), rdm: rdmOf(o), rider: o.rider || '', notes: [],
  }
})
const byId = Object.fromEntries(orders.map((o) => [o.id, o]))
// Bags (manifests) are owned by data/hub.js; trips carry their bag ids, shipment count and load.
export const SEED_MFS = S.mfs
export const SEED_SEQ = S.seq
const mfById = Object.fromEntries(S.mfs.map((m) => [m.id, m]))
const trips = S.trips.map((t) => {
  const os = (t.mfs || []).flatMap((id) => mfById[id]?.ids ?? []).map((id) => byId[id]).filter(Boolean)
  os.forEach((o) => (o.trip = t.id))
  return { ...t, shp: os.length, bags: (t.mfs || []).length, wt: Math.round(os.reduce((x, o) => x + o.wt, 0)) }
})
const drs = S.drs.map((d) => ({ ...d }))
const returns = S.rev.map((r) => ({ ...r, ch: byId[r.ord]?.ch ?? '' }))
const transfers = S.sto.map((s) => ({
  ...s, units: s.lines.reduce((x, l) => x + l.q, 0),
  ...(s.lines.some((l) => l.rq != null) ? { short: s.lines.reduce((x, l) => x + (l.q - (l.rq ?? l.q)) + (l.dmg || 0), 0) } : {}),
}))


export const NETWORK = { orders, trips, drs, returns, transfers }

/* ---------- derived helpers ---------- */
export const tripKm = (t) => (t.kind === 'Feeder' ? 35 : Math.round(hubDist(t.from, t.to) * 7))
export const tripCost = (t) => tripKm(t) * (VCOST[t.vt] || 40)
export const tripAlloc = (t) => tripCost(t) * Math.min(1, t.wt / (VCAP[t.vt] || 5000))
export const rate = (o) =>
  o.ch === 'B2B'
    ? Math.max(400, o.wt * 14)
    : ({ Standard: 45, Express: 85, 'Same day': 120, 'Scheduled slot': 65, 'Pickup point': 40, 'Open box': 60 }[o.opt] || 50) + o.wt * 15 + (o.pay === 'COD' ? Math.max(30, o.cod * 0.015) : 0)

// Statuses that end a shipment's SLA clock. Cancelled, consolidated and split parents are not shipments any more.
export const CLOSED = ['DEL', 'RTO', 'CXL', 'CON', 'SPL']
export const DEAD = ['CXL', 'CON', 'SPL']

// Delivery metrics for a list of orders. Cancelled, consolidated and split parents are left out.
export function metrics(all) {
  const now = Date.now()
  const L = all.filter((o) => !DEAD.includes(o.st))
  const done = (o) => CLOSED.includes(o.st)
  const del = L.filter((o) => o.st === 'DEL' && o.pod)
  const ontime = del.filter((o) => o.pod.t <= o.sla)
  const firstAttempt = del.filter((o) => !o.att)
  const late = L.filter((o) => !done(o) && o.sla < now)
  const risk = L.filter((o) => !done(o) && o.sla >= now && o.sla < now + 6 * HOUR)
  const tat = del.map((o) => (o.pod.t - o.created) / HOUR)
  return {
    n: L.length,
    del: del.length,
    rto: L.filter((o) => o.st === 'RTO').length,
    ndr: L.filter((o) => o.st === 'NDR').length,
    ofd: L.filter((o) => o.st === 'OFD').length,
    lh: L.filter((o) => o.st === 'LH').length,
    transit: L.filter((o) => ['MAN', 'LH', 'INB'].includes(o.st)).length,
    sla: del.length ? Math.round((ontime.length / del.length) * 100) : null,
    fad: del.length ? Math.round((firstAttempt.length / del.length) * 100) : null,
    ndrRate: L.length ? Math.round((L.filter((o) => o.att > 0 || o.st === 'NDR').length / L.length) * 100) : 0,
    late: late.length,
    risk: risk.length,
    cod: del.filter((o) => o.pay === 'COD').reduce((a, o) => a + o.cod, 0),
    revenue: L.reduce((a, o) => a + rate(o), 0),
    tat: tat.length ? tat.reduce((a, b) => a + b, 0) / tat.length : null,
    lateList: late,
    riskList: risk,
  }
}

// Estimated operating cost for a set of shipments and the trips that carry them (one formula for every dashboard).
// Line-haul allocated by share of vehicle capacity; last mile ₹38 per attempt; first mile ₹22; ₹9 per hub touch (3 touches).
export function opsCost(all, T) {
  const L = all.filter((o) => !DEAD.includes(o.st))
  const lh = T.reduce((a, t) => a + tripAlloc(t), 0)
  const lm = L.filter((o) => o.st === 'DEL').length * 38 + L.reduce((a, o) => a + (o.att || 0) * 38, 0)
  const fm = L.length * 22
  const hd = L.length * 9 * 3
  const total = lh + lm + fm + hd
  return { lh, lm, fm, hd, total, perShipment: L.length ? total / L.length : 0 }
}

export const cityName = (h) => CITIES[h]
