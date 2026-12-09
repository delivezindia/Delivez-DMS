// Quality & Compliance: QC checks (shipment, vehicle, hub, crew, cold chain, documents), SOPs,
// audits, nonconformance reports (NCR), corrective actions (CAPA), incidents, document expiry,
// training and quality reporting. Failed checks raise an NCR; an NCR leads to a CAPA; closing the
// CAPA closes the NCR. Renewals and training update the owning module's records.
import { STATIONS } from '@/config/scope.js'
import { NETWORK } from '@/data/network.js'
import { MFS, fo } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { SKUS } from '@/data/network.js'
import { LIC, attOf, crew, day0, licExp, ymd } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { COURSES, incidents, trOf, trSet } from '@/pages/WorkforceFleet/CrewManagement/services/crew.js'
import { allV, clsOf, daysTo, inspOf } from '@/pages/WorkforceFleet/FleetManagement/services/fleet.js'
import { SJ, ccOf, excursions } from '@/pages/BusinessServices/SpecializedServices/services/specialized.js'
import { EXC, EXT, excSync } from '@/pages/OrderToDelivery/ExceptionsNdr/services/exceptions.js'
import { CASES } from '@/pages/OrderToDelivery/CourierBags/services/bags.js'
import { claims } from '@/pages/FinanceCustomers/CodFinance/services/finance.js'
import { tickets } from '@/pages/FinanceCustomers/CustomerExperience/services/cx.js'

const now = () => Date.now()
const DAY = 864e5
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
export const stnLabel = (k) => (STATIONS[k] ? `${STATIONS[k].name}, ${STATIONS[k].city}` : k)
let seq = { ncr: 203, capa: 73, aud: 34 }

/* ---------- NCR and CAPA ---------- */
export const NCR_SRC = ['Audit', 'Inspection', 'Customer complaint', 'Hub discrepancy', 'Self-reported']
export const NCR = [
  { id: 'NCR-201', src: 'IA-31', what: 'Run sheets closed without dual cash count', sev: 'Major', area: 'Koramangala DS', t: now() - 11 * DAY, st: 'CAPA raised', capa: 'CA-71' },
  { id: 'NCR-202', src: 'Hub discrepancy', what: 'Bags staged beyond 6 hours without seal check', sev: 'Minor', area: 'Bengaluru FC · Hoskote', t: now() - 3 * DAY, st: 'Open', capa: '' },
  { id: 'NCR-203', src: 'Customer complaint', what: 'POD photo missing on high-value delivery', sev: 'Major', area: 'Whitefield DS', t: now() - DAY, st: 'Open', capa: '' },
]
export const CA_ST = ['Open', 'In progress', 'Verify effectiveness', 'Closed']
export const CA_CAT = ['Method', 'Machine', 'People', 'Material', 'Environment']
export const CAPA = [
  { id: 'CA-71', src: 'NCR-201', issue: 'Two run sheets closed without cash count', why: 'Night closure done by one person', cat: 'Method', act: 'Dual count at run-sheet closure; maker-checker for variance', own: 'Station manager · Koramangala DS', due: day0() + 5 * DAY, st: 'In progress', log: [] },
  { id: 'CA-72', src: 'CLM802', issue: 'Short delivery from origin packing', why: 'Pack station skipped item scan on multi-item orders', cat: 'Machine', act: 'WMS blocks pack confirmation until every item is scanned', own: 'WMS product owner', due: day0() + 12 * DAY, st: 'Open', log: [] },
  { id: 'CA-73', src: 'IA-32', issue: 'E-way bill Part-B updated after departure', why: 'Updater not on night shift roster', cat: 'People', act: 'Part-B update added to handover checklist', own: 'Dock supervisor', due: day0() - 2 * DAY, st: 'Verify effectiveness', log: [[now() - 3 * DAY, 'Verify effectiveness', 'Dock supervisor']] },
]
export const capaOf = (src) => CAPA.find((c) => c.src === src)
const openNcrFor = (src) => NCR.find((n) => n.src === src && n.st !== 'Closed')
export function ncrNew({ src, what, sev, area, unique }) {
  if (!what?.trim()) return { err: 'Describe the nonconformance' }
  if (unique && openNcrFor(src)) return { err: `${openNcrFor(src).id} is already open for ${src}` }
  const n = { id: `NCR-${++seq.ncr}`, src: src || 'Self-reported', what: what.trim(), sev, area, t: now(), st: 'Open', capa: '' }
  NCR.push(n)
  bump()
  return { msg: `${n.id} raised`, n }
}
export function capaNew({ src, issue, own = 'Quality lead', days = 14 }) {
  const ex = capaOf(src)
  if (ex && ex.st !== 'Closed') return { err: `${ex.id} is already open for ${src}` }
  const c = { id: `CA-${++seq.capa}`, src, issue, why: '', cat: 'Method', act: '', own, due: day0() + days * DAY, st: 'Open', log: [] }
  CAPA.push(c)
  const n = NCR.find((x) => x.id === src)
  if (n) Object.assign(n, { capa: c.id, st: 'CAPA raised' })
  bump()
  return { msg: `${c.id} opened`, c }
}
export const ncrCapa = (n) => capaNew({ src: n.id, issue: n.what })
export function capaEdit(c, k, v) {
  c[k] = v
  bump()
}
// Moving on needs a root cause and an action; closing needs someone other than the person who sent it for verification.
export function capaNext(c, by) {
  const nx = CA_ST[CA_ST.indexOf(c.st) + 1]
  if (!nx) return { err: 'Already closed' }
  if (nx !== 'In progress' && (!c.why.trim() || !c.act.trim())) return { err: 'Record the root cause and the action first' }
  if (nx === 'Closed') {
    const v = c.log.findLast((l) => l[1] === 'Verify effectiveness')
    if (v && v[2] === by) return { err: 'Someone other than the person who sent it for verification must close it' }
  }
  c.st = nx
  c.log.push([now(), nx, by])
  if (nx === 'Closed') {
    const n = NCR.find((x) => x.id === c.src || x.capa === c.id)
    if (n) n.st = 'Closed'
  }
  bump()
  return { msg: `${c.id}: ${nx}` }
}

/* ---------- shipment QC ---------- */
const SQC = {}
const skuW = (o) => o.items.reduce((a, i) => a + i.q * (SKUS.find((k) => k.sku === i.sku)?.w ?? 0), 0)
export function qShip(o) {
  if (SQC[o.id]) return SQC[o.id]
  const h = h01(`${o.id}qs`)
  const exp = skuW(o)
  return { seal: h > 0.03, box: h > 0.06, label: h > 0.02, wt: !exp || Math.abs(1 - o.wt / Math.max(0.3, exp)) < 0.1, by: 'Inbound scan', t: o.ev.find((e) => ['INB', 'DS'].includes(e.s))?.t }
}
export const qBad = (q) => ['seal', 'box', 'label', 'wt'].some((k) => !q[k])
export const QKEYS = [['seal', 'Seal intact', 'seal broken'], ['box', 'Box undamaged', 'box damaged'], ['label', 'Label readable', 'label unreadable'], ['wt', 'Weight within ±10% of declared', 'weight differs from declared']]
export function qShipSave(o, r, by) {
  SQC[o.id] = { ...r, by, t: now() }
  const bad = QKEYS.filter(([k]) => !r[k]).map((x) => x[2])
  let msg = `${o.awb} passed QC`
  if (bad.length) {
    const x = ncrNew({ src: o.awb, what: `Shipment QC failed on ${o.awb}: ${bad.join(', ')}`, sev: !r.seal || !r.box ? 'Major' : 'Minor', area: STATIONS[o.stn].name, unique: true })
    msg = x.err ? `${o.awb} failed · ${x.err}` : `${o.awb} failed · ${x.n.id} raised`
  }
  bump()
  return bad.length ? { err: msg } : { msg }
}

/* ---------- hub and crew checklists ---------- */
export const QHUB = ['Fire extinguishers checked', 'CCTV recording and covering docks', 'Emergency exits clear', 'First-aid kit stocked', '5S on sorting floor', 'Signage and floor marking', 'Pest control up to date', 'Weighing scale calibrated']
export const QCREW = [['Uniform', 'Uniform clean and complete'], ['Helmet', 'Helmet worn'], ['ID card', 'Company ID visible'], ['Device', 'Device charged above 50%'], ['Bag', 'Delivery bag in good condition'], ['Greeting', 'Greets customer and confirms name'], ['OTP', 'Asks for OTP, never skips it']]
const QH = {}
export function qScore(k, n) {
  if (QH[k]) return QH[k]
  return { t: day0() - Math.round(h01(`${k}qd`) * 40) * DAY, ok: Array.from({ length: n }, (_, i) => h01(`${k + i}q`) > 0.12), by: 'Quality team' }
}
export const pctOk = (q) => Math.round((q.ok.filter(Boolean).length / q.ok.length) * 100)
export function hubInspect(k, ok, by) {
  QH[k] = { t: now(), ok, by }
  const bad = QHUB.filter((_, i) => !ok[i])
  let msg = `Inspection recorded · ${pctOk(QH[k])}%`
  if (bad.length) {
    const x = ncrNew({ src: 'Inspection', what: `Hub inspection: ${bad.join(', ').toLowerCase()}`, sev: bad.length > 2 || bad.some((b) => /Fire|Emergency/.test(b)) ? 'Major' : 'Minor', area: STATIONS[k].name })
    msg += ` · ${x.n.id} raised`
  }
  bump()
  return msg
}
export function crewCheck(c, ok, by) {
  QH[`${c.id}cr`] = { t: now(), ok, by }
  const bad = QCREW.filter((_, i) => !ok[i])
  let msg = `${c.n}: ${pctOk(QH[`${c.id}cr`])}%`
  if (bad.length >= 2 || !ok[6]) {
    const x = ncrNew({ src: 'Inspection', what: `Crew spot check on ${c.n}: ${bad.map((b) => b[1].toLowerCase()).join(', ')}`, sev: !ok[6] || !ok[1] ? 'Major' : 'Minor', area: STATIONS[c.stn].name })
    msg += ` · coaching needed, ${x.n.id} raised`
  }
  bump()
  return msg
}

/* ---------- vehicles ---------- */
export const vehOfScope = (cityOK) => allV().filter((f) => cityOK(STATIONS[f.base]?.city ?? f.base))
export const preTrip = (f) => inspOf(f, 'pre')

/* ---------- cold chain ---------- */
export const coldJobs = () => SJ.filter((j) => j.svc === 'cold')
export function coldRow(j) {
  const X = excursions(j)
  const c = ccOf(j)
  return { X, disp: c.disp, open: X.length > 0 && !c.disp }
}
export function coldAssets(cityOK) {
  const R = allV().filter((f) => clsOf(f) === 'REEF' && cityOK(STATIONS[f.base]?.city ?? f.base)).map((f) => ({ a: f.id, sp: '2–8 °C', cal: day0() + Math.round(-200 + h01(`${f.id}cal`) * 300) * DAY, map: day0() - Math.round(30 + h01(f.id) * 200) * DAY }))
  return [...R, { a: 'Cold room · Bengaluru FC', sp: '2–8 °C', cal: day0() + 40 * DAY, map: day0() - 90 * DAY }, { a: 'Cold room · Hyderabad FC', sp: '2–8 °C', cal: day0() - 6 * DAY, map: day0() - 140 * DAY }].map((x) => ({ ...x, late: x.cal < day0() }))
}
const CAL = {}
export function recalibrate(a) {
  CAL[a] = day0() + 180 * DAY
  bump()
  return `${a} recalibrated · next due in 6 months`
}
export const calOf = (x) => (CAL[x.a] ? { ...x, cal: CAL[x.a], late: false } : x)

/* ---------- documentation ---------- */
export function docGaps(orders) {
  return orders.filter((o) => !['NEW', 'RTD', 'CXL'].includes(o.st)).map((o) => [o, [!o.awb && 'AWB', !o.inv && 'Invoice', o.val > 50000 && !o.ewb && 'E-way bill', o.st === 'DEL' && !o.pod && 'POD', o.mf && !MFS.some((m) => m.id === o.mf) && 'Manifest'].filter(Boolean)])
}
export function tripGaps(trips) {
  return trips.filter((t) => t.st !== 'Planned').map((t) => {
    const os = NETWORK.orders.filter((o) => o.trip === t.id)
    return [t, [!t.lr && 'Lorry receipt', os.some((o) => o.ewb) && !t.ewbB && 'E-way bill Part-B'].filter(Boolean)]
  }).filter((x) => x[1].length)
}

/* ---------- pre-dispatch checklist ---------- */
let qcSeq = 6
export const QCHK = ['Package count verified', 'Packaging condition acceptable', 'Barcode readable', 'Handling instructions attached', 'Required documents verified', 'Cargo compatibility confirmed'].map((n, i) => ({ id: i + 1, n }))
const QAC = {} // shipment → Set of checklist item ids
export const QA_UI = { o: '', docF: '30', aud: '' }
export const ticks = (o) => (QAC[o.id] ??= new Set())
export function tick(o, id, on) {
  if (on) ticks(o).add(id)
  else ticks(o).delete(id)
  bump()
}
export const qcDone = (o) => QCHK.every((c) => ticks(o).has(c.id))
export function qcAdd(n) {
  const v = n.trim()
  if (!v) return { err: 'Type the check' }
  if (QCHK.some((c) => c.n.toLowerCase() === v.toLowerCase())) return { err: 'That check is already on the list' }
  QCHK.push({ id: ++qcSeq, n: v })
  bump()
  return { msg: 'Check added' }
}
export function qcDel(id) {
  QCHK.splice(QCHK.findIndex((c) => c.id === id), 1)
  bump()
}

/* ---------- SOPs ---------- */
export const SOPS = [['SOP-LM-01', 'Last-mile delivery and OTP', 'All businesses', '3.2'], ['SOP-COD-02', 'COD collection and hand-in', 'Express, One', '2.1'], ['SOP-HUB-03', 'Hub inbound, sort and bagging', 'All businesses', '4.0'], ['SOP-CC-04', 'Cold-chain handling', 'Specialised', '1.3'], ['SOP-HV-05', 'High-value secure custody', 'Biz, Specialised', '2.0'], ['SOP-B2B-06', 'B2B dock appointments and GRN', 'Biz', '1.6'], ['SOP-NOW-07', 'Hyperlocal 30-minute delivery', 'Now', '1.1'], ['SOP-RTO-08', 'Returns and RTO handling', 'All businesses', '2.4']].map(([id, n, b, v], i) => ({ id, n, b, v, own: ['Ops excellence', 'Finance controls', 'Hub ops', 'Specialised ops'][i % 4], rev: day0() + (-10 + i * 25) * DAY, ack: new Set(crew().filter((c) => h01(id + c.id) < 0.72 + h01(id) * 0.26).map((c) => c.id)) }))
export const ackPct = (s) => Math.round((s.ack.size / crew().length) * 100)
export function sopPub(s) {
  const [a, b] = s.v.split('.')
  s.v = `${a}.${+b + 1}`
  s.ack = new Set()
  s.rev = day0() + 365 * DAY
  bump()
  return `${s.id} v${s.v} published · crew must re-acknowledge`
}
// Crew on duty today accept the current version in the app at shift start.
export function sopCollect(s) {
  const before = s.ack.size
  crew().filter((c) => ['Present', 'Late'].includes(attOf(c))).forEach((c) => s.ack.add(c.id))
  bump()
  return `${s.ack.size - before} crew on duty today acknowledged v${s.v}`
}

/* ---------- audits ---------- */
export const ACHK = {
  'COD and cash': ['Run sheet cash counted by two people', 'Variance approved before banking', 'Safe log signed', 'Deposit slip matches bank credit'],
  'Last-mile POD': ['OTP captured for prepaid over ₹5,000', 'Photo POD for COD', 'GPS within tolerance', 'Signature for high value'],
  'Line-haul seals': ['Trip seal recorded at dispatch', 'Seal matches at arrival', 'Exception raised for mismatch', 'Custody signed by driver'],
  'Dispatch and handover': ['Every package scanned to bag', 'Bag sealed with approved seal', 'Manifest printed', 'Driver custody accepted'],
  'Hub inbound and sort': ['Inbound scanned against manifest', 'Discrepancies raised within 1 hour', 'Sort bays labelled', 'No shipments on the floor unscanned'],
  'Safety and fire': ['Extinguishers inspected this month', 'Fire drill in the last 6 months', 'Exits and aisles clear', 'First-aid kit and trained first-aider on shift'],
  'Cold chain': ['Reefer pre-cooled before loading', 'Logger attached and started', 'Excursions dispositioned', 'Cold room temperature log complete'],
  Documentation: ['E-way bills for shipments over ₹50,000', 'Lorry receipt for every departed trip', 'POD for every delivery', 'Invoices attached to B2B shipments'],
}
export const AUDS = [['IA-31', 'Koramangala DS', 'COD and cash', -12, 'Done', 86, 3, 'Meera (QA)'], ['IA-32', 'Bengaluru FC · Hoskote', 'Dispatch and handover', -5, 'Done', 91, 2, 'Meera (QA)'], ['IA-33', 'Powai DS', 'Last-mile POD', 3, 'Planned', 0, 0, 'Ravi (QA)'], ['IA-34', 'Mumbai Gateway', 'Line-haul seals', 9, 'Planned', 0, 0, 'Ravi (QA)']].map(([id, site, sc, d, st, score, f, who]) => ({ id, site, sc, d: day0() + d * DAY, st, score, f, who }))
const QAR = {} // audit → answers
export const answers = (a) => (QAR[a.id] ??= [])
export const RESULTS = ['Compliant', 'Minor finding', 'Major finding']
export function setAnswer(a, i, v) {
  answers(a)[i] = v
  bump()
}
export function audNew({ site, sc, d, who }) {
  if (!site) return { err: 'Choose the site' }
  if (!d || new Date(`${d}T00:00:00`).getTime() < day0()) return { err: 'Pick a date from today onwards' }
  if (!who.trim()) return { err: 'Name the auditor' }
  const a = { id: `IA-${++seq.aud}`, site, sc, d: new Date(`${d}T00:00:00`).getTime(), st: 'Planned', score: 0, f: 0, who: who.trim() }
  AUDS.push(a)
  bump()
  return { msg: `${a.id} planned for ${new Date(a.d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` }
}
// Score from the checklist; every finding becomes an NCR with the matching severity.
export function audDone(a) {
  const L = ACHK[a.sc]
  const r = answers(a)
  if (!L.every((_, i) => r[i])) return { err: 'Answer every check first' }
  const maj = L.filter((_, i) => r[i] === 'Major finding')
  const min = L.filter((_, i) => r[i] === 'Minor finding')
  Object.assign(a, { st: 'Done', score: Math.max(0, Math.round(100 - maj.length * 20 - min.length * 7)), f: maj.length + min.length, done: now() })
  const ids = []
  ;[['Major', maj], ['Minor', min]].forEach(([sev, L2]) => L2.forEach((x) => ids.push(ncrNew({ src: a.id, what: `${a.sc} audit: ${x.toLowerCase()} not met`, sev, area: a.site }).n?.id)))
  bump()
  return { msg: `${a.id} completed · score ${a.score}%${ids.length ? ` · ${ids.filter(Boolean).join(', ')} raised` : ''}` }
}

/* ---------- incidents ---------- */
export function incidentList(orders) {
  excSync()
  const late = orders.filter((o) => !['DEL', 'RTO', 'CXL'].includes(o.st) && now() - o.sla > 24 * 36e5)
  return [
    ...claims().map((c) => ({ id: c.id, ty: c.ty === 'Lost' ? 'Loss' : c.ty === 'Short delivery' ? 'Short delivery' : 'Damage', d: c.why, st: c.st, ref: fo(c.o)?.awb ?? c.o, done: ['Paid', 'Rejected'].includes(c.st) })),
    ...CASES.map((c) => ({ id: c.id, ty: /lost|missing/i.test(c.type) ? 'Loss' : /tamper|seal/i.test(c.type) ? 'Tamper' : 'Bag discrepancy', d: c.note, st: c.st, ref: c.bag, done: c.st === 'Closed' })),
    ...EXC.filter((c) => EXT[c.type]?.inv).map((c) => ({ id: c.id, ty: c.type === 'Shipment damaged' ? 'Damage' : c.type === 'Shipment missing' ? 'Loss' : c.type, d: c.note || EXT[c.type].dept, st: c.st, ref: fo(c.o)?.awb ?? c.o, done: c.st === 'Closed' })),
    ...late.map((o) => ({ id: `DL-${o.id}`, ty: 'Delay', d: `${Math.round((now() - o.sla) / 36e5)} h past promise`, st: 'Open', ref: o.awb || o.id, done: false })),
    ...incidents().map((i) => ({ id: i.id, ty: 'Safety', d: `${i.ty} · ${i.act}`, st: i.st, ref: i.loc, done: i.st === 'Closed' })),
  ]
}

/* ---------- document expiry (one list for tracking and the calendar) ---------- */
const REN = {} // renewals recorded here, keyed by document|holder
const FAC = [['Trade licence', 200], ['Fire NOC', 120], ['Shops and establishments registration', 300]]
export function expList(cityOK, stations) {
  const L = []
  vehOfScope(cityOK).filter((f) => f.ins).forEach((f) => {
    L.push({ n: 'Vehicle insurance', w: f.id, d: f.ins, k: 'Vehicle', ref: { f, fld: 'ins' } })
    L.push({ n: 'Fitness certificate', w: f.id, d: f.fit, k: 'Vehicle', ref: { f, fld: 'fit' } })
  })
  const C = crew().filter((c) => stations.includes(c.stn))
  C.filter((c) => c.r === 'Rider').forEach((c) => L.push({ n: 'Driving licence', w: c.n, d: ymd(licExp(c.n)), k: 'Crew', ref: { c } }))
  C.forEach((c) => COURSES.forEach(([k, n]) => { const t = trOf(c, k); if (t.exp) L.push({ n: `${n} certificate`, w: c.n, d: ymd(t.exp), k: 'Training', ref: { c, course: k } }) }))
  stations.forEach((k) => FAC.forEach(([n, x]) => L.push({ n, w: STATIONS[k].name, d: REN[`${n}|${k}`] ?? ymd(day0() + Math.round(-10 + h01(k + n) * x) * DAY), k: 'Facility', ref: { stn: k } })))
  return L.map((x) => ({ ...x, dd: daysTo(x.d) })).sort((a, b) => a.dd - b.dd)
}
// Recording a renewal updates the record in the module that owns it.
export function renew(x) {
  const y = ymd(day0() + 365 * DAY)
  if (x.ref.f) x.ref.f[x.ref.fld] = y
  else if (x.ref.course) trSet(x.ref.c, x.ref.course, true)
  else if (x.ref.c) LIC[x.ref.c.n] = ymd(day0() + 5 * 365 * DAY)
  else REN[`${x.n}|${x.ref.stn}`] = y
  bump()
  return `${x.n} for ${x.w} renewed`
}

/* ---------- training ---------- */
export const TRREQ = { Rider: ['ride', 'aid', 'cod'], Sorter: ['aid'], Supervisor: ['aid', 'cod'] }
export const courseName = (k) => COURSES.find((c) => c[0] === k)?.[1] ?? k
export function trainingRows(stations) {
  return crew().filter((c) => stations.includes(c.stn)).flatMap((c) => (TRREQ[c.r] ?? []).map((k) => {
    const t = trOf(c, k)
    const st = t.st === 'Certified' && t.exp - now() < 30 * DAY ? 'Expiring' : t.st
    return { c, k, n: courseName(k), t, st }
  }))
}

/* ---------- quality reporting ---------- */
export function qPass(orders) {
  const D = orders.filter((o) => o.st === 'DEL')
  const bad = D.filter((o) => EXC.some((c) => c.o === o.id && /damaged|missing/i.test(c.type)) || tickets().some((x) => x.o === o.id && /Damaged|not received/i.test(x.cat))).length
  return D.length ? (((D.length - bad) / D.length) * 100).toFixed(1) : '100.0'
}
// Complete: time recorded, payment mode for COD, and a named receiver for shipments of ₹10,000 or more.
const podOk = (o) => o.pod?.t && (o.pay !== 'COD' || o.pod.pm) && (o.val < 10000 || o.pod.rcv || o.pod.rel)
export function qReport(orders, stations) {
  return stations.map((k) => {
    const D = orders.filter((o) => o.stn === k && o.st === 'DEL')
    const dm = D.filter((o) => EXC.some((c) => c.o === o.id && /damaged|missing/i.test(c.type))).length
    const cp = tickets().filter((x) => D.some((o) => o.id === x.o)).length
    const au = AUDS.filter((a) => a.site === STATIONS[k].name && a.st === 'Done').sort((a, b) => b.d - a.d)[0]
    const nc = NCR.filter((n) => n.area === STATIONS[k].name && n.st !== 'Closed').length
    return { k, n: D.length, dm: D.length ? +((dm / D.length) * 1000).toFixed(1) : null, pod: D.length ? Math.round((D.filter(podOk).length / D.length) * 100) : null, cp: D.length ? +((cp / D.length) * 1000).toFixed(1) : null, au, nc }
  })
}
