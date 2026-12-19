// Specialised services: 14 configurable workflows (cold chain, pharma, white glove, secure, …) with
// capability gates (checks, fields, scans, photos, seal match, dual verification, temperature sensor,
// flights, connections, escalation, downtime), the service console, cold-chain monitoring and workflow config.
// Mirrors the Delivez DMS artifact (svNew, svGate, capPanel, svJob, svView, sv-con, sv-ccm, sv-cfg and their actions).
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { CFG as ADM } from '@/data/admin.js'
import { NOW } from '@/data/network.js'
import { UI_STATE, bump } from '@/data/store.js'
import { fT, plural } from '@/utils/format.js'
import SEED from './svSeed.json'

export const now = () => Date.now()
const H = 36e5
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
// The artifact's seeded random generator (mulberry32), continued from its state right after a fresh load:
// new jobs, flights, photos and acknowledgements pick the same stations, FCs and labels as the artifact does.
let seedA = -1497673537
const R = () => {
  seedA |= 0
  seedA = (seedA + 0x6d2b79f5) | 0
  let t = Math.imul(seedA ^ (seedA >>> 15), 1 | seedA)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const pick = (a) => a[Math.floor(R() * a.length)]
const pk2 = (a, s) => a[Math.floor(h01(s) * a.length)]
export const hm = (t) => fT(t).split(', ')[1]
const awbNo = () => {
  const n = ++UI_STATE.seq.awb
  return `${ADM.awb || 'DZ'}${n}${n % 7}`
}

/* ---------- service definitions ---------- */
export const SVX = {
  cold: { n: 'Cold Chain', d: 'Vaccines, insulin, biologics and fresh food at 2–8 °C', sla: 24, cust: ['Serum Distributors', 'FreshKart Dairy', 'Apollo Pharmacy DC'], caps: { pre: { t: 'check', l: 'Pre-cool checklist', items: ['Reefer pre-cooled to 4 °C', 'Data logger attached and started', 'Gel packs conditioned', 'Shipper box sealed'] }, sensor: { t: 'sensor', l: 'Temperature sensor', lo: 2, hi: 8 } }, steps: [['Book reefer and logger'], ['Pre-cool and pack', 'pre'], ['In-transit temperature monitoring', 'sensor'], ['Deliver with temperature report', 'sensor']] },
  med: { n: 'Medical & Pharmaceutical', d: 'Prescription drugs, diagnostics and devices', sla: 12, cust: ['MedPlus Hospital Pharmacy', 'Narayana Health', 'Thyrocare Lab'], caps: { batch: { t: 'scan', l: 'Batch tracking', pre: 'BT' }, proto: { t: 'check', l: 'Handling protocols', items: ['Kept upright', 'Away from direct sunlight', 'Schedule H/X register signed', 'Not co-loaded with food or chemicals'] }, auth: { t: 'fields', l: 'Authorised handover', fields: [['rcv', 'Receiver name'], ['lic', 'Drug licence or pharmacist registration no.'], ['otp', 'Handover OTP']] } }, steps: [['Batch pick verification', 'batch'], ['Apply handling protocol', 'proto'], ['In transit'], ['Authorised handover', 'auth']] },
  fragile: { n: 'Fragile & White Glove', d: 'Furniture, appliances, art and glass with installation', sla: 72, cust: ['Pepperfry customer', 'Urban Ladder customer', 'Croma installation'], caps: { photo: { t: 'photo', l: 'Condition photographs', n: 3 }, hc: { t: 'check', l: 'Handling checklist', items: ['Corner protectors fitted', 'Two-person lift', 'This-way-up followed', 'Floor protection laid at site'] }, inst: { t: 'fields', l: 'Installation confirmation', fields: [['by', 'Installed by'], ['cust', 'Customer sign-off name'], ['notes', 'Demo given / notes']] } }, steps: [['Condition photos before dispatch', 'photo'], ['Handling checklist', 'hc'], ['Deliver and unpack'], ['Installation confirmation', 'inst']] },
  hv: { n: 'High-Value Secure', d: 'Jewellery, bullion, watches and electronics', sla: 24, cust: ['Tanishq Store 41', 'Kalyan Jewellers', 'Apple Premium Reseller'], caps: { seal: { t: 'fields', l: 'Tamper-evident seal', fields: [['seal', 'Seal number applied']] }, cust: { t: 'check', l: 'Secure custody', items: ['Vault check-out logged', 'GPS-locked vehicle', 'Armed escort assigned', 'Vault check-in or delivery recorded'] }, sealv: { t: 'match', l: 'Seal verified at delivery', of: 'seal' }, dual: { t: 'verify', l: 'Dual verification' } }, steps: [['Seal in tamper-evident bag', 'seal'], ['Secure custody in transit', 'cust'], ['Seal verification at delivery', 'sealv'], ['Dual-verified handover', 'dual']] },
  ind: { n: 'Industrial Logistics', d: 'Heavy machinery, ODC cargo and project equipment', sla: 120, cust: ['L&T Heavy Engineering', 'Siemens Gamesa', 'BHEL Trichy'], caps: { spec: { t: 'fields', l: 'Equipment specifications', fields: [['eq', 'Equipment'], ['dim', 'Dimensions L×W×H (m)'], ['wt', 'Weight (t)']] }, mach: { t: 'check', l: 'Loading machinery', items: ['Crane or forklift booked at origin', 'Crane or forklift booked at destination', 'Rigging crew assigned', 'Lifting plan approved'] }, permit: { t: 'fields', l: 'Cargo permits', fields: [['pno', 'ODC / oversize permit no.'], ['pval', 'Permit valid till'], ['route', 'Approved route']] } }, steps: [['Capture specifications', 'spec'], ['Permits', 'permit'], ['Loading with machinery', 'mach'], ['Transit and unloading']] },
  event: { n: 'Event & Exhibition', d: 'Stalls, stage equipment and show material', sla: 48, cust: ['IMTEX Bengaluru', 'Auto Expo stall 7B', 'Comic Con India'], caps: { venue: { t: 'fields', l: 'Venue access', fields: [['pass', 'Venue access pass no.'], ['gate', 'Loading gate'], ['hall', 'Hall / stall']] }, win: { t: 'fields', l: 'Delivery window', fields: [['win', 'Window'], ['contact', 'Event contact']] }, sched: { t: 'check', l: 'Event schedule', items: ['Setup slot confirmed', 'Show-day embargo noted', 'Teardown pickup booked'] } }, steps: [['Venue access pass', 'venue'], ['Book delivery window', 'win'], ['Deliver to stall'], ['Schedule teardown pickup', 'sched']] },
  conf: { n: 'Confidential Documents', d: 'Legal, banking and government papers', sla: 8, cust: ['HDFC Bank legal', 'Khaitan & Co', 'Passport Seva Kendra'], caps: { acc: { t: 'check', l: 'Restricted access', items: ['Two named handlers only', 'Sealed in opaque pouch', 'No intermediate hub scans'] }, seal: { t: 'fields', l: 'Sealed custody', fields: [['seal', 'Pouch seal no.']] }, sealv: { t: 'match', l: 'Seal intact at delivery', of: 'seal' }, id: { t: 'fields', l: 'Identity verification', fields: [['nm', 'Recipient name as on ID'], ['idt', 'ID type'], ['idn', 'ID last 4 digits']] } }, steps: [['Restricted handling', 'acc'], ['Seal pouch', 'seal'], ['Verify seal at delivery', 'sealv'], ['Identity-verified handover', 'id']] },
  it: { n: 'IT Asset Delivery', d: 'Laptops and devices for employees, with old-asset return', sla: 48, cust: ['Infosys IT asset desk', 'Wipro new joiner', 'Flipkart IT'], caps: { ser: { t: 'scan', l: 'Serial numbers', pre: 'SN' }, ver: { t: 'check', l: 'Asset verification', items: ['Asset tag matches register', 'Device powers on', 'Accessories complete'] }, ret: { t: 'fields', l: 'Return acknowledgement', fields: [['old', 'Old asset serial collected'], ['ack', 'Acknowledged by (employee)']] } }, steps: [['Scan serials at dispatch', 'ser'], ['Verify with employee', 'ver'], ['Collect old asset', 'ret'], ['Return to IT store']] },
  hand: { n: 'Hand Carry', d: 'An on-board courier carries the item personally', sla: 18, cust: ['Biocon samples', 'Bosch prototype', 'Embassy pouch'], caps: { cust: { t: 'fields', l: 'Custodian tracking', fields: [['onb', 'On-board courier'], ['ph', 'Courier phone']] }, itin: { t: 'flight', l: 'Travel itinerary' }, ho: { t: 'verify', l: 'Secure handover' } }, steps: [['Assign custodian', 'cust'], ['Book itinerary', 'itin'], ['Travel'], ['Secure handover', 'ho']] },
  nfo: { n: 'Next Flight Out', d: 'Fastest commercial flight, airport to airport', sla: 10, cust: ['Medtronic spare', 'Airbus AOG part', 'Court documents'], caps: { fl: { t: 'flight', l: 'Flight scheduling', legs: 2 }, ap: { t: 'check', l: 'Airport handover', items: ['Tendered before cargo cut-off', 'Air waybill issued', 'Security screening cleared'] }, conn: { t: 'conn', l: 'Connection monitoring' } }, steps: [['Book flights', 'fl'], ['Airport handover', 'ap'], ['Monitor connection', 'conn'], ['Recover and deliver']] },
  spare: { n: 'Critical Spare Parts', d: 'Parts that stop production while missing', sla: 6, cust: ['Tata Motors Pune line 3', 'Maruti Manesar paint shop', 'Toyota Bidadi'], caps: { esc: { t: 'esc', l: 'Priority escalation' }, down: { t: 'down', l: 'Production downtime' } }, steps: [['Locate part in forward stock', 'esc'], ['Dispatch on fastest mode'], ['Deliver to line', 'down'], ['Confirm line restarted', 'down']] },
  drone: { n: 'Hybrid Drone Delivery', d: 'Drone leg plus a rider for the final metres', sla: 2, cust: ['Manipal Hospital lab', 'Practo pharmacy', 'Island resort'], caps: { auth: { t: 'fields', l: 'Flight authorisation', fields: [['perm', 'DGCA / NPNT permission no.'], ['zone', 'Airspace zone'], ['pilot', 'Remote pilot licence']] }, wx: { t: 'check', l: 'Pre-flight checks', items: ['Wind under 25 km/h', 'No rain', 'Battery above 80%', 'Landing pad clear'] }, ho: { t: 'fields', l: 'Drone-to-ground handover', fields: [['rider', 'Ground rider'], ['pad', 'Landing pad ID']] } }, steps: [['Flight authorisation', 'auth'], ['Pre-flight checks', 'wx'], ['Drone leg'], ['Handover to ground rider', 'ho']] },
  pm: { n: 'Packers & Movers', d: 'Household and office relocation', sla: 96, cust: ['Ananya Rao · 2 BHK', 'Kunal Bose · 3 BHK', 'Startup office move'], caps: { survey: { t: 'fields', l: 'Survey', fields: [['rooms', 'Rooms / BHK'], ['vol', 'Estimated volume (cu ft)'], ['date', 'Move date']] }, lab: { t: 'fields', l: 'Labour team', fields: [['team', 'Team'], ['size', 'Team size']] }, inv: { t: 'scan', l: 'Packing inventory', pre: 'BOX' }, dmg: { t: 'photo', l: 'Damage inspection', n: 2 } }, steps: [['Pre-move survey', 'survey'], ['Assign labour team', 'lab'], ['Pack and tag inventory', 'inv'], ['Unpack and damage inspection', 'dmg']] },
  lug: { n: 'Airport Luggage', d: 'Bags between airports, homes and hotels', sla: 12, cust: ['Diya Iyer · 6E 512', 'Rohan Kulkarni · AI 803', 'Hotel Taj guest'], caps: { fl: { t: 'fields', l: 'Flight reference', fields: [['pnr', 'PNR'], ['flt', 'Flight number']] }, tags: { t: 'scan', l: 'Luggage tags', pre: 'TAG' }, cv: { t: 'fields', l: 'Customer verification', fields: [['nm', 'Name as on ticket'], ['idn', 'ID last 4 digits']] } }, steps: [['Link flight reference', 'fl'], ['Tag and scan bags', 'tags'], ['Transfer'], ['Verify customer and hand over', 'cv']] },
}
export const SVK = Object.keys(SVX)
export const SLUG = { cold: 'cold-chain', med: 'medical-and-pharma', fragile: 'fragile-and-white-glove', hv: 'high-value-secure', ind: 'industrial', event: 'event-and-exhibition', conf: 'confidential-documents', it: 'it-asset-delivery', hand: 'hand-carry', nfo: 'next-flight-out', spare: 'critical-spare-parts', drone: 'hybrid-drone', pm: 'packers-and-movers', lug: 'airport-luggage' }
export const svPath = (k) => `/specialized-services/${SLUG[k]}`

// Console metadata: [icon, fields, checklist, assignment rules, documents, verification, actions]
export const SVS = {
  cold: ['❄️', ['Temperature range', 'Sensor ID', 'Packaging type', 'Excursion history'], ['Reefer pre-cooled', 'Logger started', 'Gel packs conditioned', 'Box sealed'], ['Crew certified in cold chain handling', 'Refrigerated vehicle or validated shipper'], ['Temperature report', 'Calibration certificate'], ['Temperature in range at every scan', 'Receiver accepts temperature report'], ['Monitor temperature', 'Escalate excursion', 'Quarantine']],
  med: ['💊', ['Batch and expiry', 'Schedule (H/X)', 'Storage condition', 'Prescription reference'], ['Batch scan', 'Kept upright', 'No co-loading with food or chemicals'], ['Crew trained in good distribution practice', 'Licensed receiver only'], ['Drug licence of receiver', 'Batch list', 'Delivery challan'], ['Pharmacist or licence holder signs', 'Handover OTP'], ['Verify batch', 'Hold for licence check', 'Recall shipment']],
  fragile: ['🛋️', ['Item type', 'Dimensions', 'Fragility class', 'Installation needed'], ['Corner protectors', 'Two-person lift', 'Floor protection at site'], ['White-glove trained crew of two', 'Vehicle with tie-downs'], ['Condition photographs', 'Installation report'], ['Customer inspects before signing', 'Photos at delivery'], ['Record damage', 'Schedule installation', 'Request repacking']],
  hv: ['💎', ['Declared value', 'Seal number', 'Insurance cover', 'Escort required'], ['Vault check-out', 'GPS-locked vehicle', 'Escort assigned'], ['Senior crew with background check', 'Armed escort above ₹25 lakh'], ['Insurance certificate', 'Seal log', 'Custody chain'], ['Seal verified intact', 'Two-person ID check'], ['Verify seal', 'Raise security alert', 'Return to vault']],
  ind: ['🏗️', ['Equipment', 'Dimensions and weight', 'Over-dimensional permit', 'Route restrictions'], ['Lashing and chocks', 'Escort vehicle', 'Night-only route check'], ['ODC-certified driver', 'Crane or hydraulic trailer'], ['ODC permit', 'Route survey', 'Lifting plan'], ['Site supervisor sign-off', 'Unloading witnessed'], ['Approve route', 'Book crane', 'Hold at checkpoint']],
  event: ['🎪', ['Venue and hall', 'Stall number', 'Set-up window', 'Gate pass'], ['Gate pass printed', 'Stall layout confirmed', 'Return pickup booked'], ['Crew with venue access passes', 'Delivery inside the set-up window'], ['Gate pass', 'Packing list', 'Return manifest'], ['Stall owner signs', 'Set-up photo'], ['Book return pickup', 'Change set-up slot', 'Escalate access issue']],
  conf: ['🔒', ['Document category', 'Sealed envelope ID', 'Recipient identity', 'Return of copies'], ['Sealed envelope', 'No photocopies', 'Direct route only'], ['Background-checked crew', 'No hand-offs in transit'], ['Chain-of-custody form', 'Recipient ID copy'], ['Named recipient only with ID', 'Signature on custody form'], ['Verify recipient', 'Return undelivered', 'Report breach']],
  it: ['💻', ['Asset tag and serial', 'Employee name', 'Old device collection', 'Data wipe status'], ['Serial scanned', 'Old device wiped', 'Accessories counted'], ['Crew trained in IT asset handover'], ['Asset handover form', 'Data wipe certificate'], ['Employee ID check', 'Serial matched'], ['Swap device', 'Collect old device', 'Raise asset exception']],
  hand: ['🧳', ['Item and value', 'Courier on board', 'Flight or train', 'Handover contact'], ['Item sealed', 'Travel booked', 'Contact confirmed'], ['Dedicated on-board courier'], ['Travel ticket', 'Custody log'], ['Recipient ID and signature'], ['Track courier', 'Change travel', 'Escalate delay']],
  nfo: ['✈️', ['Airline and flight', 'Airway bill', 'Cut-off time', 'Airport handling agent'], ['Docs ready', 'Security screened', 'Tendered before cut-off'], ['Airport-cleared crew'], ['Airway bill', 'Security declaration'], ['Delivered at destination airport or door'], ['Book next flight', 'Rebook on missed cut-off', 'Arrange airport pickup']],
  spare: ['⚙️', ['Machine down', 'Part number', 'Downtime cost', 'Engineer contact'], ['Part verified against PO', 'Fastest mode chosen'], ['Nearest available crew, any vehicle'], ['Purchase order', 'Part certificate'], ['Engineer signs', 'Machine back up time'], ['Escalate to air', 'Notify engineer', 'Hold at gate']],
  drone: ['🚁', ['Payload weight', 'Flight corridor', 'Landing pad', 'Pilot'], ['Airspace permission', 'Battery check', 'Weather check'], ['Licensed remote pilot', 'Payload under 5 kg'], ['Airspace permission', 'Flight log'], ['Landing pad handover OTP'], ['Launch flight', 'Abort and divert', 'Switch to road']],
  pm: ['📦', ['Rooms and inventory', 'Floors and lift', 'Packing materials', 'Destination access'], ['Survey approved', 'Inventory tagged', 'Vehicle allocated'], ['Packing team with supervisor'], ['Inventory list', 'Insurance', 'Delivery acceptance'], ['Inventory reconciled at destination', 'Customer acceptance'], ['Open move workspace', 'Raise damage claim', 'Reschedule move']],
  lug: ['🛄', ['Flight reference', 'Bag count', 'Luggage tags', 'Handover identity'], ['Tags printed', 'Bags weighed', 'ID verified at pickup'], ['Airport-cleared crew'], ['Baggage receipt', 'ID record'], ['Same ID at handover', 'Bag count matched'], ['Track bags', 'Report missing bag', 'Change delivery time']],
}
export const SAMPLE = { rcv: 'Dr. Meera Pillai', lic: 'KA/BLR/20B/4471', otp: '4826', by: 'Arjun (white-glove team)', cust: 'Customer', notes: 'Demo given, packaging removed', seal: 'TE-883104', eq: 'CNC turning centre', dim: '4.2×2.1×2.4', wt: '7.8', pno: 'ODC/KA/2026/1182', pval: '15 Dec 2026', route: 'NH 48 via Nelamangala, night only', pass: 'EXH-7B-0921', gate: 'Gate 4 (goods)', hall: 'Hall 2 · Stall 7B', win: '06:00–08:00 setup day', contact: 'Rahul Verma · +91 98450 22110', nm: 'As per ticket', idt: 'Aadhaar', idn: '4417', old: 'SN73019922', ack: 'Employee DZE48211', onb: 'Sanjay V (OBC-114)', ph: '+91 98860 11223', perm: 'NPNT/BLR/2026/0331', zone: 'Green zone', pilot: 'RPC-KA-2291', rider: 'Imran P', pad: 'LP-WFD-02', rooms: '2 BHK', vol: '620', date: '12 Dec 2026', team: 'Team Bravo', size: '4', pnr: 'X7KQ2M', flt: '6E 512' }

/* ---------- workflow configuration (artifact S.svcCfg) ---------- */
const CFG = {}
export const svCfg = (k) => (CFG[k] ??= { on: 1, sla: SVX[k].sla, opt: {}, extra: [] })
export const svSteps = (k) => SVX[k].steps.concat(svCfg(k).extra.map((x) => [x]))
export const SVADD = {} // typed new-step names per service

/* ---------- jobs ---------- */
// The two jobs per service the artifact creates at start-up (svMig) on a fresh load: same ids, AWBs, customers,
// stations, steps and evidence. Times were captured at SEED.at and move forward so the jobs are as old as there.
const SHIFT = NOW - SEED.at
const shiftT = (v) => {
  if (Array.isArray(v)) return v.map(shiftT)
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shiftT(x)]))
  return typeof v === 'number' && Math.abs(v - SEED.at) < 400 * 24 * H ? v + SHIFT : v
}
export const SJ = shiftT(SEED.sj)
export const SVSEL = {} // service → selected job id
export const UI = { svc: 'cold', ccj: '' } // console service and cold-chain monitor shipment (artifact S.ui.svc / S.ui.ccj)

// Artifact svNew: callers set the time, SLA and log for a job created now.
export function svNew(k, i) {
  const c = SVX[k]
  const h = h01(k + i + 'j')
  const stn = pick(Object.keys(STATIONS))
  const fc = pick(Object.keys(FCS))
  const n = k === 'pm' ? 24 : k === 'lug' ? 2 : k === 'it' ? 3 : k === 'med' ? 2 : 0
  const j = { id: `SJ${7000 + SJ.length}`, svc: k, awb: awbNo(), cust: c.cust[Math.floor(h * c.cust.length)], from: FCS[fc].name, to: `${STATIONS[stn].name}, ${STATIONS[stn].cn}`, t: now() - Math.round(h * 10) * H, step: 0, st: 'Active', d: { f: {}, ck: {}, sc: {}, ph: {}, ack: {}, codes: {}, v: {} }, log: [] }
  Object.entries(c.caps).forEach(([ck, cp]) => {
    if (cp.t === 'scan') j.d.codes[ck] = Array.from({ length: n || 2 }, (_, x) => `${cp.pre}-${String(10000 + Math.floor(h01(j.id + ck + x) * 89999))}`)
  })
  if (k === 'spare') j.d.down = { machine: pick(['Paint robot 4', 'Press line B', 'Engine assembly torque tool']), since: j.t - 2 * H, loss: Math.round(2 + h * 8) * 100000 }
  j.sla = j.t + svCfg(k).sla * H
  j.log.push([j.t, 'Job created'])
  SJ.push(j)
  return j
}
export const jobsOf = (k) => SJ.filter((j) => j.svc === k)
export const isLate = (j) => j.st === 'Active' && now() > j.sla

/* ---------- temperature ---------- */
// Logger readings every 15 minutes since the job started; about half the jobs get one short excursion.
export function temps(j) {
  const n = Math.max(8, Math.min(96, Math.floor((now() - j.t) / 9e5)))
  const ex = h01(j.id + 'ex') < 0.55
  const at0 = 12 + Math.floor(h01(j.id + 'ea') * 20)
  return Array.from({ length: n }, (_, i) => [j.t + i * 9e5, +(ex && i >= at0 && i < at0 + 4 ? 8.6 + h01(j.id + i) * 1.8 : 4.4 + Math.sin(i / 6) * 1.2 + (h01(j.id + 'n' + i) - 0.5) * 0.8).toFixed(1)])
}
// Workflow excursions (artifact excursions): logger readings against the service's 2–8 °C range; `i` keys acknowledgements.
export function excursions(j) {
  const c = SVX[j.svc].caps.sensor
  const X = []
  let cur = null
  temps(j).forEach(([t, v], i) => {
    const out = v < c.lo || v > c.hi
    if (out && !cur) {
      cur = { i, t, mx: v, n: 1 }
      X.push(cur)
    } else if (out) {
      cur.n++
      cur.mx = Math.max(cur.mx, v)
    } else cur = null
  })
  return X
}

/* ---------- cold chain monitor (artifact ccOf / ccRead / ccExc) ---------- */
export const ccOf = (j) =>
  (j.cc ??= {
    lo: 2, hi: 8, prod: pk2(['Vaccines', 'Insulin pens', 'Biologics', 'Fresh dairy'], j.id), pack: pk2(['Insulated box', 'Reefer container', 'Phase-change shipper'], j.id + 'p'),
    sensor: `SNS-${10000 + Math.floor(h01(j.id + 's') * 89999)}`, hum: h01(j.id + 'h') < 0.6, bat: Math.round(55 + h01(j.id + 'b') * 44), sim: [], disp: '',
  })
export const ccRead = (j) => [...temps(j), ...ccOf(j).sim].sort((a, b) => a[0] - b[0])
// Runs of out-of-range readings (logger and simulated) against this shipment's own range; `s` is the start time.
export function ccExc(j) {
  const c = ccOf(j)
  const X = []
  let cur = null
  ccRead(j).forEach(([t, v]) => {
    const out = v < c.lo || v > c.hi
    if (out && !cur) {
      cur = { s: t, e: t, mx: v, n: 1 }
      X.push(cur)
    } else if (out) {
      cur.e = t
      cur.n++
      cur.mx = v > c.hi ? Math.max(cur.mx, v) : Math.min(cur.mx, v)
    } else cur = null
  })
  return X
}
export const DISP = ['Accept', 'Accept with deviation', 'Quarantine', 'Reject']
export function ccSet(j, k, v) {
  const c = ccOf(j)
  c[k] = k === 'prod' ? v : +v
  let err = ''
  if (c.lo >= c.hi) {
    err = 'Lowest must be below highest'
    c[k] = k === 'lo' ? c.hi - 1 : c.lo + 1
  }
  bump()
  return { err }
}
export function ccDisp(j, v, by) {
  Object.assign(ccOf(j), { disp: v, dby: by, dt: now() })
  j.log.push([now(), `Quality disposition: ${v || 'cleared'}`])
  bump()
}
// Returns true when the simulated reading is outside the shipment's range.
export function ccSim(j, v) {
  const c = ccOf(j)
  c.sim.push([now(), +v])
  bump()
  return +v < c.lo || +v > c.hi
}
export function ccEsc(j, s) {
  ;(j.esc ??= []).push(+s)
  j.log.push([now(), 'Excursion escalated to quality team'])
  bump()
}
const csvRows = (rows) => rows.map((r) => r.map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
export const ccCsv = (j) => {
  const c = ccOf(j)
  return csvRows([['Time', 'Temperature C', 'In range'], ...ccRead(j).map(([t, v]) => [fT(t), v, v >= c.lo && v <= c.hi ? 'Yes' : 'No'])])
}

/* ---------- flights ---------- */
export const flightTxt = (j) => (j.d.fl || []).map((f) => `${f.no} ${f.a}→${f.b} ${hm(f.dep)}–${hm(f.arr)}`).join(' · ')
export const flSt = (f) => (now() < f.dep ? 'Scheduled' : now() < f.arr ? 'In the air' : 'Landed')
export function bookFl(j) {
  const legs = SVX[j.svc].caps.fl?.legs || 1
  const t0 = Math.max(now(), j.t) + 2 * H
  const ap = ['BLR', 'BOM', 'DEL', 'HYD', 'MAA', 'CCU']
  const a = pick(ap)
  const b = pick(ap.filter((x) => x !== a))
  const v = pick(ap.filter((x) => x !== a && x !== b))
  const L = legs === 2 ? [[a, v], [v, b]] : [[a, b]]
  let t = t0
  j.d.fl = L.map(([x, y], i) => {
    const f = { no: `${pick(['6E', 'AI', 'QP', 'SG'])} ${100 + Math.floor(Math.random() * 899)}`, a: x, b: y, dep: t, arr: t + 2 * H, delay: i === 0 && h01(j.id + 'dl') < 0.4 ? Math.round(30 + h01(j.id) * 60) : 0 }
    t = f.arr + 75 * 6e4
    return f
  })
}
export const connMin = (j) => {
  const F = j.d.fl || []
  return F.length < 2 ? null : Math.round((F[1].dep - (F[0].arr + F[0].delay * 6e4)) / 6e4)
}

/* ---------- gates ---------- */
export function svGate(j, ci) {
  const cp = SVX[j.svc].caps[ci]
  if (!cp) return [1, '']
  const d = j.d
  if (cp.t === 'check') {
    const n = (d.ck[ci] || []).length
    return [n === cp.items.length, `${n} of ${cp.items.length} checks done`]
  }
  if (cp.t === 'fields') {
    const f = d.f[ci] || {}
    const m = cp.fields.filter(([k]) => !String(f[k] || '').trim())
    return [!m.length, m.length ? `Fill: ${m.map((x) => x[1]).join(', ')}` : 'Complete']
  }
  if (cp.t === 'scan') {
    const L = d.codes[ci] || []
    const s = d.sc[ci] || []
    return [L.every((x) => s.includes(x)), `${L.filter((x) => s.includes(x)).length} of ${L.length} scanned`]
  }
  if (cp.t === 'photo') {
    const n = (d.ph[ci] || []).length
    return [n >= cp.n, `${n} of ${cp.n} photos`]
  }
  if (cp.t === 'match') {
    const want = (d.f[cp.of]?.seal || '').trim()
    const got = (d.f[ci]?.v || '').trim()
    return [!!want && want === got, !got ? 'Re-enter the seal number read at delivery' : want === got ? 'Seal intact' : 'Seal mismatch · tamper alert']
  }
  if (cp.t === 'verify') {
    const a = (d.v[ci]?.a || '').trim()
    const b = (d.v[ci]?.b || '').trim()
    return [!!a && !!b && a !== b, !a || !b ? 'Two staff IDs needed' : a === b ? 'IDs must be different people' : 'Verified by two people']
  }
  if (cp.t === 'sensor') {
    const X = excursions(j).filter((x) => !d.ack[x.i])
    return [!X.length, X.length ? `${plural(X.length, 'excursion')} not acknowledged` : 'Within range or acknowledged']
  }
  if (cp.t === 'flight') return [!!d.fl?.length, d.fl ? flightTxt(j) : 'No flight booked']
  return [1, '']
}
// Escalation level shown and raised by the priority-escalation panel: at least what the SLA used calls for.
export const escLevel = (j) => {
  const el = (now() - j.t) / (j.sla - j.t)
  return [Math.max(j.d.esc || 0, el < 0.5 ? 1 : el < 0.8 ? 2 : 3), el]
}
export const ESC_WHO = ['', 'Operations desk', 'City head · Ravi K', 'National control tower']

/* ---------- job actions (artifact svNew, svStep, svFill, … handlers) ---------- */
const log = (j, a) => j.log.push([now(), a])
export const act = {
  create(k) {
    const j = svNew(k, SJ.length + Math.random())
    j.t = now()
    j.sla = now() + svCfg(k).sla * H
    j.log = [[now(), 'Job created']]
    if (j.d.down) j.d.down.since = now() - 30 * 6e4
    SVSEL[k] = j.id
    bump()
    return j
  },
  step(j) {
    const St = svSteps(j.svc)
    const [l, ci] = St[j.step]
    if (ci && !svCfg(j.svc).opt[j.step] && !svGate(j, ci)[0]) return { err: 'Complete the checks for this step first' }
    log(j, `Completed: ${l}`)
    if (j.svc === 'spare' && j.step === St.length - 1 && j.d.down) j.d.down.end = now()
    j.step++
    if (j.step >= St.length) {
      j.st = 'Done'
      j.step = St.length - 1
      log(j, 'Job closed')
    }
    bump()
    return {}
  },
  check(j, ci, i, on) {
    const L = (j.d.ck[ci] ??= [])
    if (on && !L.includes(i)) L.push(i)
    if (!on) L.splice(L.indexOf(i), 1)
    bump()
  },
  field(j, ci, k, v) {
    ;(j.d.f[ci] ??= {})[k] = v
    bump()
  },
  verify(j, ci, k, v) {
    ;(j.d.v[ci] ??= {})[k] = v
    bump()
  },
  fill(j, ci) {
    const f = (j.d.f[ci] ??= {})
    SVX[j.svc].caps[ci].fields.forEach(([k]) => {
      if (!f[k]) f[k] = k === 'seal' ? `TE-${100000 + Math.floor(h01(j.id) * 899999)}` : k === 'cust' && j.svc === 'fragile' ? j.cust : SAMPLE[k] || 'Sample'
    })
    bump()
  },
  scan(j, ci, v) {
    v = v.trim().toUpperCase()
    if (!(j.d.codes[ci] || []).includes(v)) return { err: `${v}: not expected on this job` }
    const L = (j.d.sc[ci] ??= [])
    if (!L.includes(v)) L.push(v)
    bump()
    return {}
  },
  scanAll(j, ci) {
    j.d.sc[ci] = (j.d.codes[ci] || []).slice()
    bump()
  },
  photo(j, ci, name) {
    ;(j.d.ph[ci] ??= []).push(name ?? `${pick(['Front', 'Left side', 'Right side', 'Top', 'Packaging', 'Serial plate'])} · ${hm(now())}`)
    bump()
  },
  ack(j, i) {
    j.d.ack[i] = pick(['Product within stability data · released', 'Gel packs replaced at hub', 'QA approved after review'])
    log(j, 'Temperature excursion acknowledged')
    bump()
  },
  book(j) {
    bookFl(j)
    log(j, `Flights booked: ${flightTxt(j)}`)
    bump()
  },
  rebook(j) {
    const F = j.d.fl
    F[1].dep = F[0].arr + F[0].delay * 6e4 + 110 * 6e4
    F[1].arr = F[1].dep + 2 * H
    F[1].no = `${pick(['6E', 'AI', 'QP'])} ${100 + Math.floor(Math.random() * 899)}`
    log(j, `Second leg rebooked on ${F[1].no}`)
    bump()
  },
  escalate(j) {
    j.d.esc = Math.min(3, escLevel(j)[0] + 1)
    log(j, `Escalated to level ${j.d.esc}`)
    bump()
  },
}

// Console actions (artifact svAct): logged on the latest active job of the service.
export function svAct(k, a, by) {
  const j = SJ.filter((x) => x.svc === k && x.st === 'Active').at(-1)
  if (!j) return { err: `No active ${SVX[k].n} job; create one first` }
  log(j, `${a} · ${by}`)
  if (/Quarantine/.test(a)) Object.assign(ccOf(j), { disp: 'Quarantine', dby: by, dt: now() })
  bump()
  return { msg: `${a} recorded on ${j.id}` }
}
