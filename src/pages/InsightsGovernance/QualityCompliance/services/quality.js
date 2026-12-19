// Quality & Compliance (artifact section "quality and compliance" and section 37): QC checks for
// shipments, vehicles, hubs, crew, cold chain and documents, the SOP library, audits, nonconformance
// reports (NCR), corrective actions (CAPA), incidents, document expiry, training and quality reporting.
import { STATIONS } from '@/config/scope.js'
import { NETWORK, ST } from '@/data/network.js'
import { fo, gm, tripOrders } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { rangeOK } from '@/hooks/useNetwork.js'
import { crew, day0, licExp, ymd } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { COURSES, incidents, trOf, trPut } from '@/pages/WorkforceFleet/CrewManagement/services/crew.js'
import { allV, clsOf, daysTo, inspOf } from '@/pages/WorkforceFleet/FleetManagement/services/fleet.js'
import { SJ, excursions, temps } from '@/pages/BusinessServices/SpecializedServices/services/specialized.js'
import { EXC, EXT } from '@/pages/OrderToDelivery/ExceptionsNdr/services/exceptions.js'
import { CASES } from '@/pages/OrderToDelivery/CourierBags/services/bags.js'
import { claims, tripsIn } from '@/pages/FinanceCustomers/CodFinance/services/finance.js'
import { tickets } from '@/pages/FinanceCustomers/CustomerExperience/services/cx.js'

const now = () => Date.now()
const DAY = 864e5
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
// Artifact stnName.
export const stnLabel = (k) => (STATIONS[k] ? `${STATIONS[k].name}, ${STATIONS[k].cn}` : k)
// Artifact fScope / cScope: vehicles and crew of the stations in scope.
export const vehOfScope = (cityOK, stations) => allV().filter((f) => (STATIONS[f.base] ? stations.includes(f.base) : cityOK(f.base)))
export const crewOfScope = (stations) => crew().filter((c) => stations.includes(c.stn))

/* ---------- NCR and CAPA ---------- */
export const NCR_SRC = ['Audit', 'Inspection', 'Customer complaint', 'Hub discrepancy', 'Self-reported']
export const NCR = [
  { id: 'NCR-201', src: 'IA-31', what: 'Run sheets closed without dual cash count', sev: 'Major', area: 'Koramangala DS', t: now() - 11 * DAY, st: 'CAPA raised', capa: 'CA-71' },
  { id: 'NCR-202', src: 'Hub discrepancy', what: 'Bags staged beyond 6 hours without seal check', sev: 'Minor', area: 'Bengaluru FC · Hoskote', t: now() - 3 * DAY, st: 'Open', capa: '' },
  { id: 'NCR-203', src: 'Customer complaint', what: 'POD photo missing on high-value delivery', sev: 'Major', area: 'Whitefield DS', t: now() - DAY, st: 'Open', capa: '' },
]
export const CA_ST = ['Open', 'In progress', 'Verify effectiveness', 'Closed']
export const CAPA = [
  { id: 'CA-71', src: 'IA-31', issue: 'Two run sheets closed without cash count', why: 'Night closure done by one person', cat: 'Method', act: 'Dual count at DRS closure; maker-checker for variance', own: 'Station manager', due: day0() + 5 * DAY, st: 'In progress' },
  { id: 'CA-72', src: 'CLM802', issue: 'Short delivery from origin packing', why: 'Pack station skipped item scan on multi-item orders', cat: 'Machine', act: 'WMS blocks pack confirmation until every item is scanned', own: 'WMS product owner', due: day0() + 12 * DAY, st: 'Open' },
  { id: 'CA-73', src: 'IA-32', issue: 'E-way bill Part-B updated after departure', why: 'Updater not on night shift roster', cat: 'People', act: 'Part-B update added to handover checklist', own: 'Dock supervisor', due: day0() - 2 * DAY, st: 'Verify effectiveness' },
]
// Artifact ncrGo: the only check is that something was described.
export function ncrNew({ src, what, sev, area }) {
  const w = what.trim()
  if (!w) return { err: 'Describe the nonconformance' }
  NCR.push({ id: `NCR-${201 + NCR.length}`, src, what: w, sev, area, t: now(), st: 'Open', capa: '' })
  bump()
  return { ok: true }
}
export function ncrCapa(x) {
  const id = `CA-${71 + CAPA.length}`
  CAPA.push({ id, src: x.id, issue: x.what, why: 'To be analysed', cat: 'Method', act: 'To be defined', own: 'Quality lead', due: day0() + 14 * DAY, st: 'Open' })
  x.capa = id
  x.st = 'CAPA raised'
  bump()
  return `${id} raised`
}
// Artifact capaNew: k is "Shipment QC failure on <AWB>" or "<type> · <ref>".
export function capaNew(k) {
  CAPA.push({ id: `CA-${71 + CAPA.length}`, src: k.split(' · ').pop().replace('Shipment QC failure on ', ''), issue: k, why: '5-whys in progress', cat: 'Method', act: 'To be defined', own: 'Quality lead', due: day0() + 10 * DAY, st: 'Open' })
  bump()
  return 'Corrective action opened'
}
export function capaNext(c) {
  c.st = CA_ST[CA_ST.indexOf(c.st) + 1]
  bump()
}

/* ---------- shipment QC ---------- */
export function qShip(o) {
  const h = h01(`${o.id}qs`)
  return { seal: h > 0.03, box: h > 0.06, label: h > 0.02, wt: Math.abs(1 - o.wt / Math.max(0.3, o.items.reduce((a, i) => a + i.q * i.w, 0))) < 0.1 }
}
export const QKEYS = ['seal', 'box', 'label', 'wt']
export const qBad = (q) => QKEYS.some((k) => !q[k])

/* ---------- hub and crew checklists ---------- */
export const QHUB = ['Fire extinguishers checked', 'CCTV recording and covering docks', 'Emergency exits clear', 'First-aid kit stocked', '5S on sorting floor', 'Signage and floor marking', 'Pest control up to date', 'Weighing scale calibrated']
export const QCREW = ['Uniform clean and complete', 'Helmet worn', 'Company ID visible', 'Device charged above 50%', 'Delivery bag in good condition', 'Greets customer and confirms name', 'Asks for OTP, never skips it']
const QH = {}
export function qScore(k, L) {
  if (QH[k]) return QH[k]
  return { t: day0() - Math.round(h01(`${k}qd`) * 40) * DAY, ok: L.map((_, i) => h01(`${k + i}q`) > 0.12) }
}
export const pctOk = (q, n) => Math.round((q.ok.filter(Boolean).length / n) * 100)
// Artifact qhGo / crQc: the inspection result comes from the phone check (simulated).
export function hubInspect(k) {
  QH[k] = { t: now(), ok: QHUB.map(() => Math.random() > 0.08) }
  bump()
  return 'Inspection recorded'
}
export function crewCheck(c) {
  QH[`${c.id}cr`] = { t: now(), ok: QCREW.map(() => Math.random() > 0.1) }
  bump()
}

/* ---------- vehicles ---------- */
export const preTrip = (f) => inspOf(f, 'pre')
export const safetyAudit = (f) => Math.round(78 + h01(`${f.id}sa`) * 22)

/* ---------- cold chain ---------- */
export const coldJobs = () => SJ.filter((j) => j.svc === 'cold').map((j) => {
  const X = excursions(j)
  return { j, n: temps(j).length, X, a: X.filter((x) => j.d.ack[x.i]).length }
})
export function coldAssets() {
  const R = allV().filter((f) => clsOf(f) === 'REEF').map((f) => [f.id, '2–8 °C', day0() + Math.round(-200 + h01(`${f.id}cal`) * 300) * DAY, day0() - Math.round(30 + h01(f.id) * 200) * DAY])
  return [...R, ['Cold room · Bengaluru FC', '2–8 °C', day0() + 40 * DAY, day0() - 90 * DAY], ['Cold room · Hyderabad FC', '15–25 °C', day0() - 6 * DAY, day0() - 140 * DAY]].map(([a, sp, cal, map]) => ({ a, sp, cal, map, late: cal < day0() }))
}

/* ---------- documentation ---------- */
export function docGaps(orders) {
  return orders.filter((o) => !['NEW', 'CXL', 'SPL', 'CON'].includes(o.st)).map((o) => [o, [!o.awb && 'AWB', !o.inv && 'Invoice', o.val > 50000 && !o.ewb && 'E-way bill', o.st === 'DEL' && !o.pod && 'POD', o.mf && !gm(o.mf) && 'Manifest'].filter(Boolean)])
}
export function tripGaps(orders) {
  return tripsIn(orders).filter((t) => t.st !== 'Planned').map((t) => [t, [!t.lr && 'Lorry receipt', tripOrders(t).some((o) => o.ewb) && !t.ewbB && 'E-way bill Part-B'].filter(Boolean)]).filter((x) => x[1].length)
}

/* ---------- pre-dispatch checklist ---------- */
// Ticks are kept per check id, so removing a check does not move ticks onto another item.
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
export const pendingChecks = (o) => QCHK.filter((c) => !ticks(o).has(c.id)).length
export function qcAdd(n) {
  const v = n.trim()
  if (!v) return false
  QCHK.push({ id: ++qcSeq, n: v })
  bump()
  return true
}
export function qcDel(id) {
  QCHK.splice(QCHK.findIndex((c) => c.id === id), 1)
  bump()
}

/* ---------- SOPs ---------- */
export const SOPS = [['SOP-LM-01', 'Last-mile delivery and OTP', 'All businesses', '3.2'], ['SOP-COD-02', 'COD collection and hand-in', 'Express, One', '2.1'], ['SOP-HUB-03', 'Hub inbound, sort and bagging', 'All businesses', '4.0'], ['SOP-CC-04', 'Cold-chain handling', 'Specialised', '1.3'], ['SOP-HV-05', 'High-value secure custody', 'Biz, Specialised', '2.0'], ['SOP-B2B-06', 'B2B dock appointments and GRN', 'Biz', '1.6'], ['SOP-NOW-07', 'Hyperlocal 30-minute delivery', 'Now', '1.1'], ['SOP-RTO-08', 'Returns and RTO handling', 'All businesses', '2.4']].map(([id, n, b, v], i) => ({ id, n, b, v, own: ['Ops excellence', 'Finance controls', 'Hub ops', 'Specialised ops'][i % 4], rev: day0() + (30 + i * 25) * DAY, ack: Math.round(72 + h01(id) * 28) }))
export function sopPub(s) {
  const [a, b] = s.v.split('.')
  s.v = `${a}.${+b + 1}`
  s.ack = 0
  s.rev = day0() + 365 * DAY
  bump()
  return `${s.id} v${s.v} published · crew must re-acknowledge`
}

/* ---------- audits ---------- */
export const ACHK = {
  'COD and cash': ['Run sheet cash counted by two people', 'Variance approved before banking', 'Safe log signed', 'Deposit slip matches bank credit'],
  'Last-mile POD': ['OTP captured for prepaid over ₹5,000', 'Photo POD for COD', 'GPS within tolerance', 'Signature for high value'],
  'Line-haul seals': ['Trip seal recorded at dispatch', 'Seal matches at arrival', 'Exception raised for mismatch', 'Custody signed by driver'],
  'Dispatch and handover': ['Every package scanned to bag', 'Bag sealed with approved seal', 'Manifest printed', 'Driver custody accepted'],
}
export const achkOf = (a) => ACHK[a.sc] ?? ACHK['Last-mile POD']
export const AUD_SCOPES = ['COD and cash', 'Last-mile POD', 'Hub inbound and sort', 'Safety and fire', 'Cold chain', 'Documentation']
export const AUDS = [['IA-31', 'Koramangala DS', 'COD and cash', -12, 'Done', 86, 3], ['IA-32', 'Bengaluru FC · Hoskote', 'Dispatch and handover', -5, 'Done', 91, 2], ['IA-33', 'Andheri DS', 'Last-mile POD', 3, 'Planned', 0, 0], ['IA-34', 'Mumbai Gateway', 'Line-haul seals', 9, 'Planned', 0, 0]].map(([id, site, sc, d, st, score, f]) => ({ id, site, sc, d: day0() + d * DAY, st, score, f }))
const QAR = {} // audit → answers by item index
export const answers = (a) => (QAR[a.id] ??= {})
export const RESULTS = ['Compliant', 'Minor finding', 'Major finding']
export function setAnswer(a, i, v) {
  answers(a)[i] = v
  bump()
}
export function audNew(site, sc) {
  AUDS.push({ id: `IA-${31 + AUDS.length}`, site, sc, d: day0() + 14 * DAY, st: 'Planned', score: 0, f: 0 })
  bump()
  return 'Audit planned'
}
// Artifact audDo: conducting from Audit management records the visit's score and findings.
export function audDo(a) {
  Object.assign(a, { st: 'Done', score: Math.round(75 + Math.random() * 22), f: Math.round(Math.random() * 4), d: day0() })
  if (a.f) CAPA.push({ id: `CA-${71 + CAPA.length}`, src: a.id, issue: `${a.f} finding(s) in ${a.sc} audit at ${a.site}`, why: 'To be investigated', cat: 'Method', act: 'To be defined', own: 'Site manager', due: day0() + 14 * DAY, st: 'Open' })
  bump()
  return `Audit scored ${a.score}%${a.f ? ' · corrective action opened' : ''}`
}
// Artifact qaDone: score from the checklist; major findings raise one NCR.
export function audDone(a) {
  const v = Object.values(answers(a))
  const maj = v.filter((x) => x === 'Major finding').length
  const min = v.filter((x) => x === 'Minor finding').length
  Object.assign(a, { st: 'Done', score: Math.max(0, Math.round(100 - maj * 20 - min * 7)), f: maj + min })
  if (maj) NCR.push({ id: `NCR-${201 + NCR.length}`, src: a.id, what: `${maj} major finding(s) in ${a.sc} audit`, sev: 'Major', area: a.site, t: now(), st: 'Open', capa: '' })
  bump()
  return `${a.id} completed · score ${a.score}%`
}

/* ---------- incidents ---------- */
export function incidentList(orders) {
  const late = orders.filter((o) => !['DEL', 'RTO', 'CXL', 'SPL', 'CON'].includes(o.st) && now() - o.sla > 24 * 36e5)
  return [
    ...claims().map((c) => ({ id: c.id, ty: c.ty === 'Lost' ? 'Loss' : 'Damage', d: c.why, st: c.st, ref: fo(c.o)?.awb })),
    ...CASES.map((c) => ({ id: c.id, ty: 'Loss', d: c.note, st: c.st, ref: c.bag })),
    ...late.map((o) => ({ id: `DL-${o.id.slice(-4)}`, ty: 'Delay', d: `${Math.round((now() - o.sla) / 36e5)} h past promise · ${ST[o.st][0]}`, st: 'Open', ref: o.awb })),
    ...incidents().map((i) => ({ id: i.id, ty: 'Safety', d: `${i.ty} · ${i.act}`, st: i.st, ref: i.loc })),
  ]
}
// Dashboard: open safety incidents and open exception cases that need an investigation.
export const openIncidents = () => incidents().filter((i) => i.st !== 'Closed').length + EXC.filter((c) => c.st !== 'Closed' && EXT[c.type]?.inv).length

/* ---------- document expiry (artifact expDocs) ---------- */
const QREN = {} // renewal requests, keyed by document|holder
export const renReq = (x) => QREN[`${x.n}|${x.w}`]
export function renRequest(x) {
  QREN[`${x.n}|${x.w}`] = now()
  bump()
  return 'Renewal requested from the owner'
}
export function expDocs(cityOK, stations) {
  const L = []
  vehOfScope(cityOK, stations).forEach((f) => [['Insurance', f.ins], ['Fitness', f.fit]].forEach(([n, d]) => L.push({ n, w: f.id, d, k: 'Vehicle' })))
  crewOfScope(stations).forEach((c) => {
    if (c.r === 'Rider') L.push({ n: 'Driving licence', w: c.n, d: ymd(licExp(c.n)), k: 'Crew' })
    COURSES.forEach(([k, n]) => { const t = trOf(c, k); if (t.exp) L.push({ n: `${n} certificate`, w: c.n, d: ymd(t.exp), k: 'Training' }) })
  })
  stations.forEach((k) => [['Trade licence', 200], ['Fire NOC', 120]].forEach(([n, x]) => L.push({ n, w: STATIONS[k].name, d: ymd(day0() + Math.round(-10 + h01(k + n) * x) * DAY), k: 'Facility' })))
  return L.map((x) => ({ ...x, dd: daysTo(x.d) })).sort((a, b) => a.dd - b.dd)
}

/* ---------- compliance calendar (artifact calItems) ---------- */
export function calItems(cityOK, stations) {
  const L = []
  vehOfScope(cityOK, stations).forEach((f) => { L.push([f.ins, 'Vehicle insurance', f.id]); L.push([f.fit, 'Fitness certificate', f.id]) })
  const C = crewOfScope(stations)
  C.filter((c) => c.r === 'Rider').forEach((c) => L.push([ymd(licExp(c.n)), 'Driving licence', c.n]))
  C.forEach((c) => COURSES.forEach(([k, n]) => { const t = trOf(c, k); if (t.exp) L.push([ymd(t.exp), `${n} certificate`, c.n]) }))
  stations.forEach((k) => [['Trade licence', 200], ['Fire NOC', 120], ['Shops and establishments registration', 300]].forEach(([n, d]) => L.push([ymd(day0() + Math.round(-10 + h01(k + n) * d) * DAY), n, STATIONS[k].name])))
  return L.map(([d, t, w]) => ({ d: new Date(`${d}T00:00:00`).getTime(), t, w })).filter((x) => x.d < day0() + 90 * DAY).sort((a, b) => a.d - b.d)
}

/* ---------- training ---------- */
export const TRREQ = { Rider: ['ride', 'aid', 'cod'], Sorter: ['aid'], Supervisor: ['aid', 'cod'] }
export const courseName = (k) => COURSES.find((c) => c[0] === k)?.[1] ?? k
export const trainingRows = (stations) => crewOfScope(stations).flatMap((c) => (TRREQ[c.r] ?? []).map((k) => ({ c, k, n: courseName(k), t: trOf(c, k) })))
export function trSchedule(c, k) {
  trPut(c, k, { st: 'Scheduled', d: day0() + 7 * DAY })
  return day0() + 7 * DAY
}

/* ---------- quality reporting ---------- */
// Artifact qPass: every delivery whose POD falls in the date range, network-wide.
const delIn = (rng) => NETWORK.orders.filter((o) => o.st === 'DEL' && rangeOK(rng, o.pod?.t))
const damaged = (o) => EXC.some((c) => c.o === o.id && /damaged|missing/i.test(c.type))
export function qPass(rng) {
  const D = delIn(rng)
  const bad = D.filter((o) => damaged(o) || tickets().some((x) => x.o === o.id && /Damaged|not received/i.test(x.cat))).length
  return D.length ? (((D.length - bad) / D.length) * 100).toFixed(1) : '100.0'
}
export function qReport(rng, stations) {
  const D0 = delIn(rng)
  return stations.map((k) => {
    const D = D0.filter((o) => o.stn === k)
    const cp = tickets().filter((x) => D.some((o) => o.id === x.o)).length
    const au = AUDS.filter((a) => a.site.startsWith(STATIONS[k].name) && a.st === 'Done').slice(-1)[0]
    return {
      k, n: D.length,
      dm: D.length ? ((D.filter(damaged).length / D.length) * 1000).toFixed(1) : '—',
      pod: D.length ? `${Math.round(96 + h01(`${k}pc`) * 4)}%` : '—',
      cp: D.length ? ((cp / D.length) * 1000).toFixed(1) : '—',
      au: au ? `${au.score}%` : '—',
      capa: CAPA.filter((c) => c.st !== 'Closed' && (c.own || '').includes('Station')).length,
    }
  })
}
