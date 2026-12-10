// Seeded sample network for the frontend-only phase: orders, trips, run sheets, returns, transfers.
// Same seed every load, so numbers stay stable between refreshes. Replace with API data later.
import { CITIES, FULFILMENT_CENTRES as FCS, STATIONS as STNS } from '@/config/scope.js'

let seed = 20261206
const R = () => {
  seed |= 0
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const pick = (a) => a[Math.floor(R() * a.length)]
const ri = (a, b) => a + Math.floor(R() * (b - a + 1))

export const NOW = Date.now()
export const HOUR = 3600e3
const MIN = 60e3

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
const DRIVERS = ['Baldev Singh', 'Murugan S', 'Rajesh Yadav', 'Sukhwinder Gill', 'Anil Pawar', 'Venkatesh R', 'Shaikh Javed', 'Ramesh Bhat']
const NAMES = ['Aarav Mehta', 'Diya Iyer', 'Kabir Shah', 'Ananya Rao', 'Vihaan Gupta', 'Ishita Nair', 'Rohan Kulkarni', 'Meera Pillai', 'Arjun Reddy', 'Sara Khan', 'Nikhil Joshi', 'Priya Menon', 'Zoya Ahmed', 'Kunal Bose', 'Tanvi Desai', 'Rahul Verma', 'Neha Agarwal', 'Siddharth Das']
const B2B_CUSTOMERS = ['Kaveri Retail · Store 214', 'Nilgiri Electronics', 'Sahyadri Pharma DC', 'Trailhead Sports', 'Lumen Optics Hub', 'Banyan Home Store', 'Indus Wholesale Mart']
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
  { sku: 'EL-LP-14', n: 'Laptop 14-inch', p: 54990, w: 1.9, sr: 1 },
]
const STREETS = ['80 Feet Road', '5th Cross', 'Main Road', 'Link Road', 'Station Road', 'Lake View Layout', 'Ring Road', 'Park Avenue', 'Temple Street']
export const SLOTS = ['10:00–13:00', '13:00–16:00', '16:00–19:00', '19:00–21:00']
export const NDR_REASONS = ['Customer not available', 'Customer asked to reschedule', 'Address incomplete or not found', 'Customer refused', 'COD amount not ready', 'Premises closed', 'Phone unreachable']

export const SLA_H = { 'Same day': 10, Express: 24, Standard: 72, 'Scheduled slot': 48, 'Pickup point': 72, 'Open box': 72, Appointment: 48, 'Dock delivery': 48 }
export const CHANNELS = ['E-commerce', 'D2C', 'B2B']
export const CH_TO_BIZ = { B2B: 'biz', 'E-commerce': 'exp', D2C: 'one' }

// Shipment statuses: code → [shown as, tone, status name]. "Shown as" follows the product reference
// (Shipment status and the stage that sets it); the status name is kept for tooltips and exports.
export const ST = {
  NEW: ['Awaiting fulfilment', 'n', 'Received'], RTD: ['Ready for pickup', 'y', 'AWB ready'], MAN: ['Manifested', 'y', 'Manifested'],
  LH: ['In transit', 'b', 'In line-haul'], INB: ['Hub received', 'b', 'At hub, inbound due'], DS: ['Sorting', 'b', 'At station'],
  OFD: ['Out for delivery', 'y', 'Out for delivery'], HOLD: ['Exception', 'b', 'Held for pickup'], NDR: ['Delivery failed', 'r', 'Undelivered'],
  DEL: ['Delivered', 'g', 'Delivered'], RTO: ['Returned', 'r', 'Return to origin'],
  CXL: ['Cancelled', 'n', 'Cancelled'], CON: ['Consolidated', 'n', 'Consolidated'], SPL: ['Split', 'n', 'Split'],
}
export const PIPELINE = ['NEW', 'RTD', 'MAN', 'LH', 'INB', 'DS', 'HOLD', 'OFD', 'NDR', 'DEL', 'RTO']

export const VCOST = { '32 ft MXL': 52, '32 ft SXL': 50, '24 ft': 40, '20 ft': 34, '17 ft': 30, 'Tata Ace': 16, 'Bolero Pickup': 18, '14 ft': 24 }
export const VCAP = { '32 ft MXL': 7000, '32 ft SXL': 9000, '24 ft': 5000, '20 ft': 4000, '17 ft': 3000, 'Tata Ace': 750, 'Bolero Pickup': 1200, '14 ft': 2000 }

export const stationCity = (stn) => STNS[stn].city
export const fcCity = (fc) => FCS[fc].city
export const hubDist = (a, b) => Math.hypot(HUBS[a].x - HUBS[b].x, HUBS[a].y - HUBS[b].y)
const vehNo = (h) => `${{ BLR: 'KA', BOM: 'MH', DEL: 'HR', HYD: 'TS', MAA: 'TN', CCU: 'WB', NAG: 'MH' }[h]} ${String(ri(1, 52)).padStart(2, '0')} ${pick(['AB', 'CD', 'GT', 'HM', 'KL'])} ${ri(1000, 9999)}`

/* ---------- orders ---------- */
const PATH = ['NEW', 'RTD', 'MAN', 'LH', 'INB', 'DS', 'OFD']
function buildEvents(o) {
  const fcName = FCS[o.fc].name
  const gw = HUBS[stationCity(o.stn)].name
  const stnName = STNS[o.stn].name
  const loc = { NEW: fcName, RTD: fcName, MAN: fcName, LH: fcName, INB: gw, DS: stnName, OFD: stnName }
  const note = {
    NEW: `Order pushed from ${o.src} (${o.ch})`,
    RTD: `AWB ${o.awb} generated · label printed`,
    MAN: `Bagged for ${gw}`,
    LH: `Departed on line-haul from ${fcName}`,
    INB: `Arrived at ${gw} · seal intact`,
    DS: 'Inbound scanned at delivery station',
    OFD: `Out for delivery with ${o.rider || 'rider'}`,
  }
  const terminal = ['DEL', 'NDR', 'RTO', 'HOLD'].includes(o.st)
  const upto = terminal ? (o.st === 'HOLD' ? 5 : 6) : PATH.indexOf(o.st)
  const end = o.pod?.t ?? Math.min(NOW - 10 * MIN, o.created + (NOW - o.created) * 0.9)
  const steps = PATH.slice(0, upto + 1)
  const ev = steps.map((s, i) => ({ s, t: o.created + ((end - o.created) * i) / Math.max(1, steps.length), loc: loc[s], note: note[s] }))
  if (o.st === 'DEL') ev.push({ s: 'DEL', t: o.pod.t, loc: stnName, note: `Delivered · received by ${o.cust} · OTP verified${o.pay === 'COD' ? ` · ₹${o.cod.toLocaleString('en-IN')} by ${o.pod.pm}` : ''}` })
  if (o.st === 'NDR' || o.st === 'RTO') ev.push({ s: 'NDR', t: o.ndr.t, loc: stnName, note: `Attempt ${o.att} failed: ${o.ndr.r}` })
  if (o.st === 'RTO') ev.push({ s: 'RTO', t: o.ndr.t + 20 * MIN, loc: stnName, note: 'Auto return-to-origin after 3 failed attempts' })
  if (o.st === 'HOLD') ev.push({ s: 'HOLD', t: end, loc: stnName, note: 'Held at counter for customer pickup (5 days)' })
  return ev
}

let awbSeq = 502000100
const orders = []
// The last 18 orders are already at two delivery stations today, so planning and pooling have real loads.
for (let i = 0; i < 198; i++) {
  const forced = i >= 180 ? (i < 192 ? 'BLR-KRM' : 'BOM-ADH') : null
  const ch = pick(['E-commerce', 'E-commerce', 'E-commerce', 'D2C', 'D2C', 'B2B'])
  const stn = forced ?? pick(Object.keys(STNS))
  const city = stationCity(stn)
  const sameCityFc = Object.keys(FCS).find((k) => FCS[k].city === city)
  const fc0 = sameCityFc && R() < 0.5 ? sameCityFc : pick(Object.keys(FCS))
  const sk = pick(SKUS.filter((x) => ch === 'B2B' || x.sku !== 'EL-LP-14' || R() < 0.3))
  const qty = ch === 'B2B' ? ri(6, 30) : 1
  const val = sk.p * qty
  const pay0 = ch === 'B2B' ? 'Credit' : R() < 0.4 ? 'COD' : 'Prepaid'
  const opt0 = ch === 'B2B' ? pick(['Appointment', 'Dock delivery']) : pick(['Standard', 'Standard', 'Standard', 'Express', 'Same day', 'Scheduled slot', 'Pickup point', 'Open box'])
  // Keep the sample inside the validation rules without extra random draws: same day ships from an FC in
  // the customer's city (or is sold as Express where there is none), and COD stays within ₹50,000.
  const fc = opt0 === 'Same day' && sameCityFc ? sameCityFc : fc0
  const opt = opt0 === 'Same day' && FCS[fc].city !== city ? 'Express' : opt0
  const pay = pay0 === 'COD' && val > 50000 ? 'Prepaid' : pay0
  const created = forced ? NOW - (14 + R() * 10) * HOUR : NOW - R() ** 1.25 * 6.5 * 24 * HOUR
  const age = (NOW - created) / HOUR
  const r = R()
  const st = forced ? 'DS' :
    age > 30
      ? r < 0.7 ? 'DEL' : r < 0.8 ? 'NDR' : r < 0.86 ? 'RTO' : r < 0.93 ? 'OFD' : 'HOLD'
      : age > 12
        ? pick(['LH', 'INB', 'DS', 'OFD', 'OFD', 'DEL', 'DEL', 'NDR', 'MAN'])
        : pick(['NEW', 'NEW', 'RTD', 'RTD', 'MAN', 'LH', 'DS'])
  const area = STNS[stn].area
  const badAddr = R() < 0.12
  const src = ch === 'B2B' ? 'WMS' : R() < 0.7 ? 'OMS' : 'WMS'
  const o = {
    id: (src === 'OMS' ? 'OMS-' : 'WMS-') + (240100 + i),
    src, ref: (ch === 'B2B' ? 'PO-' : 'SO-') + ri(100000, 999999), inv: `INV/26-27/${ri(10000, 99999)}`,
    awb: st === 'NEW' ? '' : `DZ${++awbSeq}${awbSeq % 7}`,
    ch, opt, pay, val, cod: pay === 'COD' ? val : 0,
    wt: +Math.max(0.3, sk.w * qty).toFixed(1), pcs: ch === 'B2B' ? Math.max(2, Math.ceil((sk.w * qty) / 15)) : 1,
    dims: ch === 'B2B' ? '60×40×40' : pick(['25×18×10', '32×24×12', '40×30×20', '20×15×8']),
    items: [{ sku: sk.sku, n: sk.n, q: qty, p: sk.p, sr: sk.sr && ch !== 'B2B' ? `SN${ri(10000000, 99999999)}` : '' }],
    item: qty > 1 ? `${sk.n} × ${qty}` : sk.n,
    cust: ch === 'B2B' ? pick(B2B_CUSTOMERS) : pick(NAMES),
    gst: ch === 'B2B' ? `29AAB${String.fromCharCode(65 + ri(0, 25))}C${ri(1000, 9999)}F1Z${ri(1, 9)}` : '',
    phone: `+91 9${ri(100000000, 999999999)}`,
    addr: badAddr ? `${pick(STREETS)}, near bus stop` : `${ri(2, 480)}, ${pick(STREETS)}, ${area}`,
    pin: pick(STNS[stn].pins),
    slot: opt === 'Scheduled slot' ? pick(SLOTS) : opt === 'Appointment' ? pick(['10:30 dock slot', '14:00 dock slot']) : '',
    ob: opt === 'Open box' || (ch !== 'B2B' && R() < 0.1),
    qc: !!sk.sr && ch !== 'B2B',
    rdm: src === 'OMS' && ch !== 'B2B' && R() < 0.5 ? 'Merchant' : 'WMS',
    fc, stn, city, created, sla: created + SLA_H[opt] * HOUR, st,
    att: st === 'NDR' ? ri(1, 2) : st === 'RTO' ? 3 : st === 'DEL' && R() < 0.15 ? 1 : 0,
    rider: ['OFD', 'DEL', 'NDR', 'RTO'].includes(st) ? pick(RIDERS[stn]) : '',
    notes: [],
  }
  o.vld = st !== 'NEW' || (R() < 0.55 && !badAddr) // an incomplete address does not pass validation
  if (o.awb && val > 50000) o.ewb = `EWB ${180000000000 + awbSeq}` // e-way bill issued with the AWB
  o.rd = st !== 'NEW' ? 9 : o.vld ? ri(0, o.rdm === 'WMS' ? 5 : 3) : 0
  if (st === 'DEL') o.pod = { t: Math.min(NOW - 5 * MIN, created + SLA_H[opt] * HOUR * (0.35 + R() * 0.8)), pm: o.pay === 'COD' ? (R() < 0.5 ? 'Cash' : 'UPI') : o.pay }
  if (st === 'NDR' || st === 'RTO') o.ndr = { r: pick(NDR_REASONS), t: Math.min(NOW - 15 * MIN, created + (NOW - created) * 0.85) }
  o.ev = buildEvents(o)
  orders.push(o)
}
// Two orders held at readiness by WMS (no random draws): a QC failure and a stock shortage in the bin.
orders.filter((o) => o.st === 'NEW' && o.vld && o.rdm === 'WMS').slice(0, 2).forEach((o, i) => {
  o.rd = Math.max(o.rd, 3)
  o.blk = i ? 'Bin count short by 1 unit · cycle count raised' : 'QC failed: outer carton damaged · repack requested'
  o.ev.push({ s: 'NEW', t: Math.min(NOW - MIN, o.ev.at(-1).t + 20 * MIN), loc: FCS[o.fc].name, note: `Inventory block: ${o.blk}` })
})
// Two duplicates for Security › Duplicate shipments (no random draws, so the rest of the sample stays the same):
// an OMS order sent twice, and a customer who placed the same order twice under a new reference.
{
  const NEWS = orders.filter((o) => o.st === 'NEW' && o.ch !== 'B2B')
  const a = NEWS.find((o) => o.src === 'OMS')
  const b = NEWS.find((o) => o !== a)
  const copy = (o, id, ref) => {
    const c = { ...o, id, ref, items: o.items.map((i) => ({ ...i })), notes: [], created: Math.min(NOW - MIN, o.created + 6 * MIN) }
    c.sla = c.created + SLA_H[c.opt] * HOUR
    c.ev = buildEvents(c)
    return c
  }
  if (a) orders.push(copy(a, 'OMS-240298', a.ref))
  if (b) orders.push(copy(b, `${b.src}-240299`, b.ref.replace(/\d$/, (d) => (+d + 1) % 10)))
}

/* ---------- trips ---------- */
const trips = []
let tripSeq = 880
for (let i = 0; i < 14; i++) {
  const [a, b] = pick(LANES)
  const [from, to] = R() < 0.5 ? [a, b] : [b, a]
  const st = i < 2 ? 'Planned' : i < 7 ? 'Departed' : 'Arrived'
  const hrs = +(2 + hubDist(from, to) * 0.045).toFixed(1)
  const vt = pick(['32 ft MXL', '32 ft SXL', '24 ft', '20 ft', '17 ft'])
  const dep = st === 'Planned' ? 0 : NOW - (st === 'Arrived' ? hrs + ri(2, 30) : hrs * (0.2 + R() * 0.7)) * HOUR
  const t = {
    id: `LH${++tripSeq}`, kind: 'Line-haul', from, to, vt, veh: vehNo(from), drv: pick(DRIVERS), hrs,
    st, dep, etd: st === 'Planned' ? NOW + ri(30, 240) * MIN : dep, eta: st === 'Planned' ? 0 : dep + hrs * HOUR,
    shp: ri(8, 34), bags: ri(2, 7), seal: `TS${ri(1000000, 9999999)}`, sealOk: st === 'Arrived' ? true : null,
  }
  if (st === 'Planned') t.eta = t.etd + hrs * HOUR
  if (st === 'Arrived') t.arr = dep + hrs * HOUR
  t.wt = Math.round(VCAP[vt] * (0.25 + R() * 0.65))
  trips.push(t)
}
trips[8].sealOk = false // one seal exception on arrival
trips[3].eta = NOW - 50 * MIN // one trip running late
for (const k of Object.keys(STNS)) {
  const h = stationCity(k)
  const fc = Object.keys(FCS).find((f) => FCS[f].city === h)
  if (!fc) continue
  const dep = NOW - ri(1, 10) * HOUR
  trips.push({ id: `FD${++tripSeq}`, kind: 'Feeder', from: h, to: k, fc, vt: pick(['Tata Ace', 'Bolero Pickup', '14 ft']), veh: vehNo(h), drv: pick(DRIVERS), hrs: 1.5, st: 'Arrived', dep, etd: dep, eta: dep + 1.5 * HOUR, arr: dep + 1.5 * HOUR, shp: ri(6, 20), bags: ri(1, 3), sealOk: true, wt: ri(200, 900) })
}

/* ---------- run sheets ---------- */
const drs = []
let drsSeq = 410
for (const k of Object.keys(STNS)) {
  for (const rider of RIDERS[k]) {
    const mine = orders.filter((o) => o.stn === k && o.rider === rider)
    if (!mine.length) continue
    const open = mine.some((o) => o.st === 'OFD')
    const cashExp = mine.filter((o) => o.pod?.pm === 'Cash').reduce((a, o) => a + o.cod, 0)
    drs.push({ id: `DRS${++drsSeq}`, stn: k, rider, ids: mine.map((o) => o.id), st: open ? 'Open' : 'Closed', t: NOW - ri(2, 9) * HOUR, ct: open ? 0 : NOW - ri(10, 120) * MIN, cashExp, cash: cashExp })
  }
}
const shortRun = drs.find((d) => d.st === 'Closed' && d.cashExp > 0)
if (shortRun) shortRun.cash = shortRun.cashExp - 500

/* ---------- returns & transfers ---------- */
const RET_STATES = ['Pickup scheduled', 'Out for pickup', 'Picked up', 'In transit to FC', 'Received at FC', 'QC failed', 'Awaiting forward leg']
const returns = orders
  .filter((o) => o.st === 'DEL' && o.ch !== 'B2B')
  .slice(0, 8)
  .map((o, i) => ({ id: `RV${121 + i}`, type: pick(['Return', 'Return', 'Exchange', 'Replacement']), ord: o.id, awb: o.awb, stn: o.stn, fc: o.fc, ch: o.ch, cust: o.cust, st: RET_STATES[i % RET_STATES.length], t: NOW - ri(2, 40) * HOUR }))

const transfers = [
  { id: 'STO56', from: 'BLR-FC1', to: 'HYD-FC1', st: 'In transit', units: 320, val: 4797700, t: NOW - 20 * HOUR, eta: NOW + 4 * HOUR },
  { id: 'STO57', from: 'BOM-FC1', to: 'DEL-FC1', st: 'Received with variance', units: 530, short: 5, val: 1074700, t: NOW - 40 * HOUR, arr: NOW - 18 * HOUR },
  { id: 'STO58', from: 'DEL-FC1', to: 'BLR-FC1', st: 'Draft', units: 400, val: 299600, t: NOW - 3 * HOUR },
]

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
