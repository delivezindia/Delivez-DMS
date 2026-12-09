// AI & Automation: rule-based engines that recommend actions from live DMS data, an approval
// queue for high-risk actions, Delivez Intelligence, SLA risk prediction and a workflow builder.
// Every action is carried out through the owning module's own functions, and is re-checked
// against the record's current state before it runs.
import { STATIONS, stationOfPin } from '@/config/scope.js'
import { NETWORK, RIDERS, ST, VCAP } from '@/data/network.js'
import { fo, gt, tripWt } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { offLock } from '@/data/security.js'
import { inr } from '@/utils/format.js'
import { CODHOLD, RULE, allocate1, cands, day0, hubLoad, profFor, rto, setSt, stnName, weights, ymd } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { nnSeq, oxy, routeKm } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { addrIQ } from '@/pages/OrderToDelivery/DeliveryManagement/AddressIntelligence.jsx'
import { createOrder } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { adRequests, etaOf as cxEta, tkNew } from '@/pages/FinanceCustomers/CustomerExperience/services/cx.js'
import { addReliever, rosGap } from '@/pages/WorkforceFleet/CrewManagement/services/crew.js'
import { BD, JOBS, allV, jobNew, spec, tyres } from '@/pages/WorkforceFleet/FleetManagement/services/fleet.js'

const now = () => Date.now()
const DAY = 864e5
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
const fDay = (d) => new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
const hm = (t) => new Date(t).toTimeString().slice(0, 5)
const lcLog = (o, loc, note) => o.ev.push({ t: now(), s: o.st, loc, note })
const open = (o) => !['DEL', 'RTO', 'CXL'].includes(o.st)

/* ---------- engines and settings ---------- */
export const AIE = [
  ['dispatch', 'AI Dispatch', 'Recommend suitable crew and vehicles', 'Assignments accepted by supervisors: 91%'],
  ['route', 'AI Route Planning', 'Optimise stops and delivery sequences', 'Average km saved per run: 11%'],
  ['eta', 'AI ETA', 'Predict realistic arrival times', 'Arrivals within ±30 min of prediction: 87%'],
  ['demand', 'AI Demand Forecasting', 'Estimate upcoming order volume', '7-day forecast error (MAPE): 9.8%'],
  ['hub', 'AI Hub Capacity', 'Predict congestion and overflow', 'Congestion alerts confirmed: 82%'],
  ['rto', 'AI RTO Prediction', 'Identify shipments at risk of return', 'High-risk shipments that did return: 64%'],
  ['ndr', 'AI NDR Resolution', 'Recommend exception recovery actions', 'Recovered after recommended action: 71%'],
  ['addr', 'AI Address Correction', 'Identify likely address errors', 'Corrections confirmed by customers: 88%'],
  ['fraud', 'AI Fraud Detection', 'Flag suspicious delivery and payment events', 'Flags confirmed on review: 58%'],
  ['pod', 'AI POD Verification', 'Detect invalid delivery evidence', 'Invalid POD caught before billing: 93%'],
  ['fleet', 'AI Fleet Maintenance', 'Predict maintenance requirements', 'Breakdowns predicted 30 days ahead: 76%'],
  ['work', 'AI Workforce Planning', 'Estimate shift and staffing requirements', 'Staffing gaps flagged a week ahead: 84%'],
  ['cost', 'AI Cost Optimisation', 'Identify expensive routes and deliveries', 'Savings realised vs. identified: 62%'],
  ['support', 'AI Customer Support', 'Shipment status and exception assistance', 'Queries resolved without an agent: 74%'],
  ['net', 'AI Network Planning', 'Identify potential new hub requirements', 'Recommendations reviewed by planning'],
  ['doc', 'AI Document Processing', 'Extract shipment and transport document details', 'Fields extracted correctly: 95%'],
]
export const AIN = Object.fromEntries(AIE.map((e) => [e[0], e[1]]))
export const MODES = [['off', 'Off'], ['rec', 'Recommend only'], ['auto', 'Auto-apply low risk']]
const CFG = {}
export const modeOf = (k) => CFG[k] ?? 'rec'
export function setMode(k, m) {
  CFG[k] = m
  bump()
}
export const AID = {} // recommendation id → applied | queued | dismissed | rejected
export const AIQ = [] // approval queue
export const AILOG = [] // applied actions
export const aiLog = (eng, txt, by) => {
  AILOG.push({ t: now(), eng, txt, by })
  if (AILOG.length > 500) AILOG.shift()
}

/* ---------- forecast (same model as Planning › Demand forecasting) ---------- */
const WF = [1, 0.96, 0.97, 1.02, 1.12, 1.22, 0.78]
export function forecast(k) {
  const L = NETWORK.orders.filter((o) => o.stn === k && now() - o.created < 7 * DAY)
  const base = 18 + h01(`${k}dm`) * 34 + (L.length / 7) * 6
  return Array.from({ length: 7 }, (_, i) => {
    const d = day0() + (i + 1) * DAY
    const f = Math.round(base * WF[(new Date(d).getDay() + 6) % 7] * (1 + i * 0.01) * (0.95 + h01(k + i) * 0.1))
    return { d, f, lo: Math.round(f * 0.88), hi: Math.round(f * 1.12) }
  })
}
export const ridCap = (k) => RIDERS[k].length * RULE.maxDrops

/* ---------- risk scores ---------- */
export function rtoRisk(o) {
  const q = addrIQ(o.addr, o.pin)
  let s = 6
  const f = []
  if (o.pay === 'COD') { s += 18; f.push('Cash on delivery') }
  if (o.pay === 'COD' && o.cod > 5000) { s += 10; f.push(`High COD ${inr(o.cod)}`) }
  if (o.att) { s += o.att * 16; f.push(`${o.att} failed attempt${o.att > 1 ? 's' : ''}`) }
  if (q.sc < 100) { s += (100 - q.sc) / 2.5; f.push(`Address score ${q.sc}`) }
  const prev = NETWORK.orders.filter((x) => x.phone === o.phone && x.id !== o.id && x.st === 'RTO').length
  if (prev) { s += 18 * Math.min(2, prev); f.push(`Customer has ${prev} earlier return${prev > 1 ? 's' : ''}`) }
  if (o.ch === 'B2B') s -= 10
  return { s: Math.max(2, Math.min(95, Math.round(s))), f }
}
export function fleetRisk(f) {
  let s = 5
  const w = []
  if (f.next - f.odo < 0) { s += 35; w.push('Service overdue') } else if (f.next - f.odo < 500) { s += 15; w.push('Service due within 500 km') }
  const ty = tyres(f).filter((t) => t.due).length
  if (ty) { s += 15; w.push(`${ty} tyre${ty > 1 ? 's' : ''} worn out`) }
  const age = new Date().getFullYear() - spec(f).yr
  if (age > 4) { s += age * 3; w.push(`${age} years old`) }
  if (BD().some((b) => b.veh === f.id)) { s += 15; w.push('Broke down recently') }
  return { s: Math.min(90, s), w }
}
export const tripLoad = (t) => Math.max(t.wt || 0, tripWt(t))
const LH_VT = ['14 ft', '17 ft', '20 ft', '24 ft', '32 ft MXL', '32 ft SXL']
const NDRMAP = {
  'Customer not available': ['resch', 'Reschedule to the evening slot', 0.82],
  'Customer asked to reschedule': ['resch', 'Reschedule to the asked date', 0.9],
  'Address incomplete or not found': ['counter', 'Call customer, hold at counter meanwhile', 0.7],
  'Customer refused': ['rto', 'Return to origin', 0.86],
  'COD amount not ready': ['prepay', 'Send prepaid link, reattempt tomorrow', 0.75],
  'Premises closed': ['resch', 'Reattempt in the evening window', 0.8],
  'Entry restricted at gate': ['counter', 'Offer counter pickup', 0.72],
  'Phone unreachable': ['resch', 'Try alternate number, reattempt tomorrow', 0.6],
}
const kmFromStation = (o) => Math.hypot(...oxy(o)) * 1.3

/* ---------- engines ---------- */
// Each returns { id, title, why[], conf 0..1, risk Low|Medium|High, act, lab? }.
const ENG = {
  dispatch(x) {
    const extra = {}
    return x.orders.filter((o) => o.st === 'DS').slice(0, 60).map((o) => {
      const c = cands([o], o.stn, weights(profFor([o]))).find((r) => !r.hard.length && (extra[r.r] || 0) + r.n < RULE.maxDrops)
      const h = (o.sla - now()) / 36e5
      if (!c) return { id: `dispatch:${o.id}`, title: `${o.awb}: no qualified rider free`, why: ['Every rider is blocked: drop or COD cap, skill, licence, attendance or vehicle'], conf: 0.9, risk: 'Medium', act: { t: 'rel', k: o.stn, d: day0() }, lab: 'Add a reliever' }
      extra[c.r] = (extra[c.r] || 0) + 1
      return {
        id: `dispatch:${o.id}`, title: `${o.awb} → ${c.r}`, conf: Math.min(0.97, 0.6 + c.score / 250),
        why: [`${c.n} drops on run (cap ${RULE.maxDrops})`, `+${c.km.toFixed(1)} km · ${c.fv ? c.fv.t : 'two-wheeler'}`, o.cod ? `COD ${inr(o.cod)} keeps rider under ${inr(RULE.codCap)}` : 'Prepaid', `${h < 0 ? 'Past promised time' : `${Math.round(h)} h to promise`} · PIN ${o.pin}`, ...c.soft],
        risk: c.soft.length ? 'Medium' : 'Low', act: { t: 'assign', o: o.id, r: c.r }, lab: 'Assign',
      }
    })
  },
  route(x) {
    return x.drs.filter((d) => d.st === 'Open').map((d) => {
      const os = d.ids.map(fo).filter((o) => o && o.st === 'OFD')
      if (os.length < 3) return null
      const cur = routeKm(os.map(oxy))
      const nn = nnSeq(os)
      const opt = routeKm(nn.map(oxy))
      if (cur - opt < 0.4) return null
      return { id: `route:${d.id}:${os.map((o) => o.id).join('')}`, title: `${d.id} · ${d.rider}: resequence ${os.length} stops`, why: [`Current order ${cur.toFixed(1)} km → ${opt.toFixed(1)} km`, `Saves about ${Math.round(((cur - opt) / 18) * 60)} min at 18 km/h`], conf: 0.8, risk: 'Low', act: { t: 'seq', d: d.id, ids: nn.map((o) => o.id) }, lab: 'Resequence' }
    }).filter(Boolean)
  },
  eta(x) {
    return x.orders.filter((o) => ['OFD', 'LH'].includes(o.st)).map((o) => {
      const e = etaOf(o)
      if (!e || e.p <= o.sla || o.etaSent > now() - 36e5) return null
      return { id: `eta:${o.id}:${Math.floor(e.p / 36e5)}`, title: `${o.awb}: likely ${Math.round((e.p - o.sla) / 6e4)} min after the promise`, why: [...e.why, `Predicted ${hm(e.lo)}–${hm(e.hi)}`], conf: 0.78, risk: 'Low', act: { t: 'msg', o: o.id, txt: `Proactive update sent: new ETA ${hm(e.p)}` }, lab: 'Tell the customer' }
    }).filter(Boolean)
  },
  demand(x) {
    return x.stations.flatMap((k) => forecast(k).filter((d) => d.f > ridCap(k) * 0.9).slice(0, 2).map((d) => ({ id: `demand:${k}:${ymd(d.d)}`, title: `${STATIONS[k].name}: ${d.f} deliveries forecast on ${fDay(d.d)}`, why: [`Range ${d.lo}–${d.hi}`, `Riders on roster deliver about ${ridCap(k)}`, 'Weekday pattern and last-7-day trend'], conf: 0.8, risk: 'Low', act: { t: 'rel', k, d: d.d }, lab: 'Add a reliever' })))
  },
  hub(x) {
    return x.stations.map((k) => {
      const h = hubLoad(k)
      if (h.u < 70) return null
      return { id: `hub:${k}:${ymd(now())}`, title: `${STATIONS[k].name}: ${h.u}% load in the next 12 h`, why: [`${h.floor} on the floor + ${h.inc} arriving`, `Outbound capacity about ${h.cap} before the evening wave`], conf: 0.75, risk: 'Medium', act: { t: 'rel', k, d: day0() }, lab: 'Add a reliever' }
    }).filter(Boolean)
  },
  rto(x) {
    return x.orders.filter((o) => ['RTD', 'MAN', 'LH', 'INB', 'DS', 'OFD', 'NDR'].includes(o.st) && !o.aiConf).map((o) => [o, rtoRisk(o)]).filter(([, r]) => r.s >= 35).sort((a, b) => b[1].s - a[1].s).map(([o, r]) => {
      const pp = o.pay === 'COD' && r.s > 65
      return { id: `rto:${o.id}`, title: `${o.awb}: ${r.s}% return risk`, why: r.f, conf: 0.55 + r.s / 300, risk: pp ? 'Medium' : 'Low', act: { t: pp ? 'prepay' : 'confirm', o: o.id }, lab: pp ? 'Offer a prepaid link' : 'Confirm by WhatsApp and IVR' }
    })
  },
  ndr(x) {
    return x.orders.filter((o) => o.st === 'NDR').map((o) => {
      const m = NDRMAP[o.ndr?.r] ?? ['resch', 'Reattempt tomorrow', 0.6]
      return { id: `ndr:${o.id}:${o.att}`, title: `${o.awb}: ${m[1]}`, why: [`Reason: ${o.ndr?.r ?? '—'}`, `Attempt ${o.att} of ${RULE.maxAtt}`, `Similar cases recovered: ${Math.round(m[2] * 100)}%`], conf: m[2], risk: m[0] === 'rto' ? 'High' : 'Low', act: { t: 'ndr', o: o.id, how: m[0] }, lab: m[0] === 'rto' ? 'Return to origin' : m[0] === 'counter' ? 'Hold at counter' : 'Book reattempt' }
    })
  },
  addr(x) {
    const asked = new Set(adRequests().filter((q) => q.st === 'Pending').map((q) => q.o))
    return x.orders.filter((o) => ['NEW', 'RTD', 'MAN', 'LH', 'INB', 'DS', 'NDR'].includes(o.st) && !o.aconf && !asked.has(o.id)).map((o) => {
      const k = stationOfPin(o.pin)
      const q = addrIQ(o.addr, o.pin)
      if (q.sc >= 100) return null
      const add = !q.c[2][1] && k ? `, ${STATIONS[k].area}` : ''
      const miss = q.c.filter((c) => !c[1]).map((c) => `Missing: ${c[0].toLowerCase()}`)
      return { id: `addr:${o.id}`, title: `${o.awb || o.id}: ${o.addr}${add ? ` → add “${STATIONS[k].area}”` : ' → ask the customer for the house number'}`, why: [...miss, `Geocode ${q.conf.toLowerCase()}`], conf: 0.7 + q.sc / 400, risk: 'Low', act: { t: 'addr', o: o.id, a: `${o.addr}${add}` }, lab: 'Send to customer to confirm' }
    }).filter(Boolean)
  },
  fraud(x) {
    const R = []
    x.drs.filter((d) => d.st === 'Closed' && d.cash < d.cashExp && !CODHOLD[d.rider]).forEach((d) => {
      const n = NETWORK.drs.filter((y) => y.rider === d.rider && y.st === 'Closed' && y.cash < y.cashExp).length
      R.push({ id: `fraud:cash:${d.id}`, title: `${d.rider}: cash short ${inr(d.cashExp - d.cash)} on ${d.id}`, why: [`${n} short run${n > 1 ? 's' : ''} on record`, 'Collected cash below the delivered COD total'], conf: Math.min(0.9, 0.5 + n * 0.12), risk: 'High', act: { t: 'flagR', r: d.rider }, lab: 'Hold rider COD collection' })
    })
    x.orders.filter((o) => o.st === 'DEL' && o.pod && !o.review).forEach((o) => {
      const d = NETWORK.drs.find((y) => y.id === o.pod.drs)
      const m = d ? (o.pod.t - d.t) / 6e4 : 99
      if (m < 12) R.push({ id: `fraud:fast:${o.id}`, title: `${o.awb}: delivered ${Math.round(m)} min after the run started`, why: ['Faster than travel time to the address allows'], conf: 0.55, risk: 'Medium', act: { t: 'review', o: o.id }, lab: 'Mark for review' })
    })
    const byPh = {}
    x.orders.filter((o) => o.st === 'RTO' && o.pay === 'COD').forEach((o) => (byPh[o.phone] ??= []).push(o))
    Object.values(byPh).filter((L) => L.length >= 2 && !COD_BLOCK[L[0].phone]).forEach((L) => R.push({ id: `fraud:ret:${L[0].phone}`, title: `${L[0].cust}: ${L.length} COD returns on one phone`, why: L.map((o) => `${o.awb} returned`), conf: 0.7, risk: 'High', act: { t: 'codblock', ph: L[0].phone, n: L[0].cust }, lab: 'Disable COD for this customer' }))
    return R
  },
  pod(x) {
    return x.orders.filter((o) => o.st === 'DEL' && o.pod && !o.podOk).map((o) => {
      const f = []
      if (o.val >= 10000 && /security/i.test(o.pod.rel || '')) f.push(`High value ${inr(o.val)} handed to security`)
      if (o.ch === 'B2B' && !/self|stores|manager/i.test(o.pod.rel || '')) f.push(`B2B delivery received by ${o.pod.rel || 'unknown'}, no authorised signatory`)
      if (o.pay === 'COD' && o.pod.amt != null && o.pod.amt < o.cod) f.push(`COD collected ${inr(o.pod.amt)} against ${inr(o.cod)}`)
      if (o.pod.rcv && o.pod.rcv !== o.cust && !o.pod.rel) f.push(`Received by ${o.pod.rcv}, relation not recorded`)
      if (!f.length) return null
      return { id: `pod:${o.id}`, title: `${o.awb}: proof of delivery needs checking`, why: f, conf: Math.min(0.95, 0.6 + f.length * 0.12), risk: f.length > 1 ? 'High' : 'Medium', act: f.length > 1 ? { t: 'reopen', o: o.id } : { t: 'podok', o: o.id }, lab: f.length > 1 ? 'Reopen delivery' : 'Mark verified after call' }
    }).filter(Boolean)
  },
  fleet(x) {
    return allV().filter((f) => x.cityOK(STATIONS[f.base]?.city ?? f.base) && f.st === 'Active' && !JOBS.some((j) => j.v === f.id && j.st !== 'Closed')).map((f) => {
      const r = fleetRisk(f)
      if (r.s < 45) return null
      return { id: `fleet:${f.id}`, title: `${f.id}: ${r.s}% breakdown risk score for the next 30 days`, why: r.w, conf: 0.7, risk: 'Medium', act: { t: 'svc', v: f.id, w: r.w.join(', ') }, lab: 'Open a workshop job' }
    }).filter(Boolean)
  },
  work(x) {
    return x.stations.flatMap((k) => forecast(k).slice(0, 3).map((d) => {
      const need = Math.ceil(d.f / RULE.maxDrops)
      const have = rosGap(k, d.d).rid
      return need > have ? { id: `work:${k}:${ymd(d.d)}:${have}`, title: `${STATIONS[k].name} ${fDay(d.d)}: ${need} riders needed, ${have} rostered`, why: [`Forecast ${d.f} deliveries`, `${RULE.maxDrops} drops per rider per day`], conf: 0.8, risk: 'Low', act: { t: 'rel', k, d: d.d, n: need - have }, lab: `Add ${need - have} reliever${need - have > 1 ? 's' : ''}` } : null
    }).filter(Boolean))
  },
  cost(x) {
    const R = []
    x.trips.filter((t) => t.kind === 'Line-haul' && ['Planned', 'Loading'].includes(t.st)).forEach((t) => {
      const fill = tripLoad(t) / (VCAP[t.vt] || 5000)
      const fit = LH_VT.slice().sort((a, b) => VCAP[a] - VCAP[b]).find((v) => VCAP[v] >= tripLoad(t) * 1.2)
      if (fill < 0.35 && fit && VCAP[fit] < VCAP[t.vt]) R.push({ id: `cost:lh:${t.id}`, title: `${t.id}: ${Math.round(fill * 100)}% full on a ${t.vt}`, why: [`${Math.round(tripLoad(t))} kg on ${VCAP[t.vt]} kg capacity`, `A ${fit} (${VCAP[fit]} kg) carries it with 20% headroom`], conf: 0.8, risk: 'Medium', act: { t: 'downsize', tr: t.id, vt: fit }, lab: `Switch to ${fit}` })
    })
    x.orders.filter((o) => o.att >= 2 && ['NDR', 'DS'].includes(o.st)).forEach((o) => R.push({ id: `cost:att:${o.id}:${o.att}`, title: `${o.awb}: ${o.att} attempts cost about ${inr(o.att * 28)}`, why: ['Each extra attempt costs a rider stop', 'Counter pickup avoids another attempt'], conf: 0.7, risk: 'Low', act: { t: 'ndr', o: o.id, how: 'counter' }, lab: 'Offer counter pickup' }))
    return R
  },
  net(x) {
    return x.stations.map((k) => {
      const L = NETWORK.orders.filter((o) => o.stn === k)
      const far = L.filter((o) => kmFromStation(o) > 7.5)
      if (far.length < 4 || far.length < L.length * 0.4 || NETP.some((p) => p.k === k)) return null
      const pin = far[0].pin
      return { id: `net:${k}`, title: `New satellite station near PIN ${pin} (${STATIONS[k].city})`, why: [`${Math.round((far.length / L.length) * 100)}% of ${STATIONS[k].name} deliveries are over 7.5 km away`, `About ${Math.round((far.length / 7) * 30)} deliveries a month in the cluster`, 'Would cut drive time per drop and free a rider'], conf: 0.65, risk: 'High', act: { t: 'hub', k, pin }, lab: 'Send to network planning' }
    }).filter(Boolean)
  },
}
export const ENGINES = Object.keys(ENG)
export const allRecs = (k, x) => (modeOf(k) === 'off' || !ENG[k] ? [] : ENG[k](x))
export const recs = (k, x) => allRecs(k, x).filter((r) => !AID[r.id])

/* ---------- AI ETA ---------- */
export function etaOf(o) {
  if (o.st === 'OFD') {
    const e = cxEta(o)
    return e && { p: (e.lo + e.hi) / 2, lo: e.lo, hi: e.hi, why: e.why }
  }
  const t = o.trip && gt(o.trip)
  if (o.st === 'LH' && t?.eta) {
    const late = t.eta < now()
    const p = Math.max(now(), t.eta) + (late ? 1.5 : 0) * 36e5 + 8 * 36e5
    return { p, lo: p - 2 * 36e5, hi: p + 3 * 36e5, why: [`Truck ETA ${hm(t.eta)}`, late ? 'Truck past its ETA: adds about 1.5 h' : 'On planned time', 'Sort and last mile about 8 h'] }
  }
  return null
}

/* ---------- carrying out an action ---------- */
export const COD_BLOCK = {} // phone → time COD was disabled
export const NETP = [] // sites sent to network planning
// Returns null if done, or why it could not be done now.
function aiDo(a, by) {
  const o = a.o && fo(a.o)
  if (a.o && !o) return 'Shipment not found'
  switch (a.t) {
    case 'assign':
      if (o.st !== 'DS') return `${o.awb} is no longer waiting at the station`
      allocate1(o, a.r)
      return null
    case 'seq': {
      const d = NETWORK.drs.find((y) => y.id === a.d)
      if (!d || d.st !== 'Open') return 'Run sheet is closed'
      d.ids = [...d.ids.filter((i) => !a.ids.includes(i)), ...a.ids.filter((i) => d.ids.includes(i))]
      return null
    }
    case 'msg':
      lcLog(o, 'Customer comms', a.txt)
      o.etaSent = now()
      return null
    case 'rel':
      for (let i = 0; i < (a.n || 1); i++) addReliever(a.k, a.d)
      return null
    case 'confirm':
    case 'prepay':
      if (!open(o)) return `${o.awb} is already closed`
      o.aiConf = now()
      lcLog(o, 'Customer comms', a.t === 'prepay' ? `Prepaid payment link sent for ${inr(o.cod)}` : 'Delivery confirmation sent by WhatsApp and IVR')
      return null
    case 'ndr':
      if (!['NDR', 'DS', 'OFD'].includes(o.st)) return `${o.awb} is now ${ST[o.st]?.[0].toLowerCase()}`
      if (a.how === 'rto') rto(o, `AI NDR recommendation approved by ${by}: return to origin`)
      else if (a.how === 'counter') setSt(o, 'HOLD', stnName(o.stn), 'Held at counter for pickup (AI recommendation)')
      else if (o.st === 'NDR') {
        setSt(o, 'DS', stnName(o.stn), 'Reattempt booked (AI recommendation)')
        if (a.how === 'prepay') lcLog(o, 'Customer comms', 'Prepaid link sent')
      } else return `${o.awb} is not undelivered`
      return null
    case 'addr':
      if (!['NEW', 'RTD', 'MAN', 'LH', 'INB', 'DS', 'NDR'].includes(o.st)) return `${o.awb} is past address change`
      adRequests().push({ id: `AQ${510 + adRequests().length}`, o: o.id, na: a.a, km: 0, t: now(), otp: false, st: 'Pending', src: 'AI' })
      lcLog(o, 'Delivez DMS', 'Suggested address sent to customer for OTP confirmation')
      return null
    case 'flagR':
      CODHOLD[a.r] = now()
      return null
    case 'review':
      o.review = now()
      return null
    case 'reopen':
      if (o.st !== 'DEL') return `${o.awb} is no longer delivered`
      setSt(o, 'NDR', stnName(o.stn), 'Delivery reopened after POD check · reattempt with verified OTP')
      o.ndr = { r: 'POD under review', t: now() }
      return null
    case 'podok':
      o.podOk = now()
      return null
    case 'codblock':
      COD_BLOCK[a.ph] = now()
      return null
    case 'svc': {
      const r = jobNew(a.v, `Preventive service (AI): ${a.w}`, 'Authorised workshop')
      return r.err ?? null
    }
    case 'downsize': {
      const t = gt(a.tr)
      if (!t || !['Planned', 'Loading'].includes(t.st)) return 'Trip has already left'
      if (VCAP[a.vt] < tripLoad(t) * 1.2) return 'Load has grown; the smaller vehicle no longer fits'
      t.vt = a.vt
      return null
    }
    case 'hub':
      NETP.push({ k: a.k, pin: a.pin, t: now(), by })
      return null
    default:
      return 'Unknown action'
  }
}
export function aiApply(k, r, by) {
  const err = aiDo(r.act, by)
  if (err) {
    AID[r.id] = 'stale'
    bump()
    return { err: `Not applied: ${err}` }
  }
  AID[r.id] = 'applied'
  aiLog(k, r.title, by)
  bump()
  return { msg: `Applied: ${r.title}` }
}
export function aiAsk(k, r, by) {
  AIQ.push({ id: `AIQ-${1001 + AIQ.length}`, eng: k, r, t: now(), st: 'Pending', raised: by })
  AID[r.id] = 'queued'
  bump()
  return { msg: 'Sent to the approval queue' }
}
export function aiNo(id) {
  AID[id] = 'dismissed'
  bump()
}
export function aiAuto(k, x) {
  const L = recs(k, x).filter((r) => r.risk === 'Low')
  const ok = L.filter((r) => !aiApply(k, r, 'AI auto-apply').err).length
  return ok
}
export function aiAll(x) {
  const n = ENGINES.filter((k) => modeOf(k) === 'auto').reduce((a, k) => a + aiAuto(k, x), 0)
  bump()
  return n ? { msg: `${n} low-risk actions applied` } : { err: 'No engines on auto-apply · set one to "Auto-apply low risk"' }
}
// Approval: someone other than the person who raised it, and the action is re-checked now.
export function aiQok(q, user) {
  if (q.st !== 'Pending') return { err: 'Already decided' }
  if (q.raised === user.name) return { err: 'You raised this request; another person must approve it' }
  const off = offLock(user.name, 'High-risk AI action approval', q.id)
  if (off) return { err: off }
  const err = aiDo(q.r.act, user.name)
  q.by = `${user.name} · ${hm(now())}`
  if (err) {
    q.st = 'Could not apply'
    q.note = err
    AID[q.r.id] = 'stale'
    bump()
    return { err: `Approved but not applied: ${err}` }
  }
  q.st = 'Approved'
  AID[q.r.id] = 'applied'
  aiLog(q.eng, q.r.title, `Approved by ${user.name}`)
  bump()
  return { msg: 'Approved and applied' }
}
export function aiQno(q, user) {
  if (q.st !== 'Pending') return { err: 'Already decided' }
  q.st = 'Rejected'
  q.by = `${user.name} · ${hm(now())}`
  AID[q.r.id] = 'rejected'
  aiLog(q.eng, `Rejected: ${q.r.title}`, user.name)
  bump()
  return { msg: 'Rejected' }
}

/* ---------- Delivez Intelligence ---------- */
export const INTD = {} // engine|day → decision
export const intKey = (k) => `${k}|${ymd(now())}`
export function intelCards(x) {
  const D = x.drs.filter((d) => d.st === 'Open')
  const km = D.reduce((a, d) => { const os = d.ids.map(fo).filter((o) => o && o.st === 'OFD'); return os.length < 3 ? a : [a[0] + routeKm(os.map(oxy)), a[1] + routeKm(nnSeq(os).map(oxy))] }, [0, 0])
  const H = x.stations.map((k) => ({ k, h: hubLoad(k) })).sort((a, b) => b.h.u - a.h.u)[0]
  const W = recs('work', x)
  const RR = recs('rto', x)
  const FL = recs('fleet', x)
  const RT = recs('route', x)
  const HB = recs('hub', x)
  return [
    ['route', 'Optimise delivery routes', 'Potential reduction in kilometres on open runs', `${km[0] ? (((km[0] - km[1]) / km[0]) * 100).toFixed(1) : '0.0'}%`, 'g', [`${RT.length} of ${D.length} open runs can be re-sequenced`, `${Math.round(km[0] - km[1])} km saved if re-sequenced`], RT],
    ['hub', 'Redistribute hub workload', `${H ? STATIONS[H.k].name : 'Station'} capacity in the next 12 h`, H ? `${H.h.u}% load` : '—', 'y', H ? [`${H.h.floor} on the floor, ${H.h.inc} arriving`, `${HB.length} station${HB.length === 1 ? '' : 's'} above 70%`] : [], HB],
    ['work', 'Increase peak-hour staffing', 'Additional riders needed for forecast demand', `+${W.reduce((a, r) => a + r.act.n, 0)} riders`, 'y', W.slice(0, 2).map((r) => r.title), W],
    ['rto', 'Review high-risk returns', 'Shipments needing proactive customer contact', `${RR.length} shipments`, 'y', RR.slice(0, 2).map((r) => `${r.title} · ${r.why.slice(0, 2).join(', ')}`), RR],
    ['fleet', 'Preventive maintenance', 'Vehicles showing maintenance risk', `${FL.length} vehicles`, 'r', FL.slice(0, 2).map((r) => r.title), FL],
  ]
}
// Approving a card sends that engine's open recommendations to the approval queue.
export function intApprove(k, L, user) {
  const send = L.slice(0, 10)
  send.forEach((r) => aiAsk(k, r, user.name))
  INTD[intKey(k)] = { st: 'Approved', by: user.name, t: now(), n: send.length }
  bump()
  return { msg: `${send.length} recommendation${send.length === 1 ? '' : 's'} sent to the approval queue` }
}
export function intDismiss(k, user) {
  INTD[intKey(k)] = { st: 'Dismissed', by: user.name, t: now() }
  bump()
}

/* ---------- SLA risk prediction ---------- */
const NEED = { OFD: 1, DS: 3, HOLD: 4, NDR: 6, INB: 5, MAN: 24, RTD: 30, NEW: 36 }
const ACT = { DS: 'Put on the next run as priority', INB: 'Inbound-scan first and sort to the express bay', LH: 'Pre-book a feeder at the destination hub', OFD: 'Call the rider to re-sequence this stop', NDR: 'Call the customer and book the earliest reattempt', HOLD: 'Remind the customer to collect, or offer delivery', MAN: 'Move to the next line-haul', RTD: 'Pick and pack first', NEW: 'Release to the warehouse as priority' }
export function slaRisk(orders) {
  return orders.filter(open).map((o) => {
    const left = (o.sla - now()) / 36e5
    const t = o.trip && gt(o.trip)
    const need = o.st === 'LH' ? Math.max(6, (t?.eta ? Math.max(0, t.eta - now()) / 36e5 : 10) + 5) : NEED[o.st] ?? 30
    const risk = Math.max(0, Math.min(99, Math.round(50 + ((need - left) / Math.max(1, need)) * 50)))
    return { o, left, need, risk, act: ACT[o.st] ?? 'Expedite' }
  }).filter((x) => x.left < x.need).sort((a, b) => b.risk - a.risk)
}
export function slaAct(o, by) {
  o.slaAct = now()
  o.pri = true
  lcLog(o, 'Delivez DMS', `SLA risk action by ${by}: priority handling`)
  bump()
  return 'Priority handling applied'
}

/* ---------- AI Customer Support ---------- */
export const CHAT = [{ w: 'b', t: now(), m: 'Hello. Share an AWB or order ID and I will check it.' }]
export function aiAnswer(q) {
  const m = q.toUpperCase().match(/(DZ\d{8,}|OMS-\d+|[A-Z]{2,3}-\d{5,}(-\d)?)/)
  const o = m && fo(m[1])
  if (!o) return /\b(hello|hi)\b/i.test(q) ? { a: 'Hello. Share an AWB or order ID and I will check it.' } : { a: 'I could not find a shipment in that message. Please share the AWB or order ID. For anything else I will pass you to an agent.', esc: true }
  const last = o.ev.at(-1)
  const e = etaOf(o)
  let a = `${o.awb || o.id} is ${ST[o.st]?.[0].toLowerCase() ?? o.st} · last update ${hm(last.t)} at ${last.loc}.`
  if (o.st === 'OFD' && e) a += ` Expected between ${hm(e.lo)} and ${hm(e.hi)}.`
  else if (o.st === 'DEL') a += ` Delivered to ${o.pod?.rcv ?? o.cust}.`
  else if (o.st === 'NDR') a += ` Delivery failed: ${o.ndr?.r ?? '—'}. I can book a reattempt.`
  else a += ` Promised by ${new Date(o.sla).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.`
  if (/reschedul|tomorrow|later|reattempt/i.test(q) && o.st === 'NDR') return { a: `${a} Reattempt booked.`, act: { t: 'ndr', o: o.id, how: 'resch' }, o }
  if (/damag|missing|wrong|broken/i.test(q)) return { a: `${a} I have raised this with a support agent, who will call you.`, esc: true, o }
  return { a, o }
}
export function aiChat(q, by) {
  if (!q.trim()) return
  CHAT.push({ w: 'u', t: now(), m: q.trim() })
  const r = aiAnswer(q)
  let a = r.a
  if (r.act) {
    const err = aiDo(r.act, 'AI assistant')
    if (err) a = `${r.a.replace(/ Reattempt booked\.$/, '')} I could not book it: ${err}.`
    else aiLog('support', `Reattempt booked for ${r.o.awb}`, 'AI assistant')
  }
  if (r.esc && r.o) {
    const t = tkNew(r.o, /damag|broken/i.test(q) ? 'Damaged item' : 'Delivery marked but not received', 'P2', 'Chatbot')
    a += ` Ticket ${t.id}.`
    aiLog('support', `Ticket ${t.id} raised for ${r.o.awb}`, 'AI assistant')
  }
  CHAT.push({ w: 'b', t: now(), m: a, esc: !!r.esc, by })
  bump()
}

/* ---------- AI Document Processing ---------- */
export const DSAMP = {
  inv: 'TAX INVOICE\nNilgiri Electronics Pvt Ltd · GSTIN 29AABCN1234F1Z5\nInvoice No: NE/26-27/0418  Date: 07/12/2026\nShip to: Arjun Rao, 14, 5th Cross, Koramangala, Bengaluru 560034\nHSN 8517  Smartphone 128 GB × 2\nPackages 1  Weight 1.4 kg\nTotal ₹ 38,400',
  ewb: 'E-WAY BILL\nE-Way Bill No: 391004857261  Date: 07/12/2026\nFrom GSTIN 27AAACK2211M1Z8 Kaveri Retail, Bhiwandi 421302\nTo GSTIN 29AAGCS7781Q1Z2 Sahyadri Pharma, Whitefield, Bengaluru 560066\nHSN 3004  Value of goods ₹ 1,86,500\nVehicle KA 51 AB 4471  Packages 12  Weight 240 kg',
  lr: 'LORRY RECEIPT\nLR No: DZL/BLR/88213  Date: 06/12/2026\nConsignor: Trailhead Sports, Peenya 560058\nConsignee: Banyan Home Store, 22, 80 Feet Road, Koramangala, Bengaluru 560095\nVehicle KA 01 MN 2290  Packages 8  Weight 96 kg\nFreight ₹ 4,200',
}
export function extract(t) {
  const g = (re) => t.match(re)?.[1] ?? ''
  const pins = [...new Set(t.match(/\b[1-9]\d{5}\b/g) ?? [])]
  return [
    ['Document type', /E-WAY BILL/i.test(t) ? 'E-way bill' : /LORRY RECEIPT|LR No/i.test(t) ? 'Lorry receipt' : /INVOICE/i.test(t) ? 'Tax invoice' : ''],
    ['GSTIN', (t.match(/\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/g) ?? []).join(', ')],
    ['Invoice number', g(/Invoice\s*No\.?[:\s]*([A-Z0-9/-]+)/i)],
    ['E-way bill number', g(/E-?Way Bill No\.?[:\s]*(\d{12})/i)],
    ['LR number', g(/LR No\.?[:\s]*([A-Z0-9/-]+)/i)],
    ['Date', g(/\b(\d{2}[/-]\d{2}[/-]\d{4})\b/)],
    ['Amount', g(/(?:Total|Value of goods|Freight|Amount)[^0-9₹]*₹?\s*([\d,]+(?:\.\d+)?)/i)],
    ['HSN', g(/HSN\s*(\d{4,8})/i)],
    ['Vehicle', g(/\b([A-Z]{2}\s?\d{1,2}\s?[A-Z]{1,3}\s?\d{4})\b/)],
    ['PIN codes', pins.join(', ')],
    ['Delivery PIN', pins.filter((p) => stationOfPin(p)).at(-1) ?? ''],
    ['Weight', g(/(\d+(?:\.\d+)?)\s?kg/i)],
    ['Packages', g(/Packages\s*(\d+)/i)],
  ]
}
export const DOCS = [] // documents already turned into shipments
export function docCreate(t, by) {
  const F = Object.fromEntries(extract(t))
  const pin = F['Delivery PIN']
  if (!pin) return { err: 'No serviceable delivery PIN found' }
  const key = F['Invoice number'] || F['E-way bill number'] || F['LR number'] || t.trim()
  const dup = DOCS.find((d) => d.key === key)
  if (dup) return { err: `Already created as ${dup.o} from this document` }
  const name = t.match(/(?:Ship to|Consignee|To GSTIN \S+)[:\s]+([A-Za-z][A-Za-z ]+?),/i)?.[1]?.trim() || 'Consignee'
  const addr = t.match(new RegExp(`([^\\n:]*?)\\s*${pin}`))?.[1]?.replace(/^.*?,\s*/, '') || STATIONS[stationOfPin(pin)].area
  const o = createOrder({ ch: 'B2B', pin, name, phone: '', addr: addr.replace(/,\s*$/, ''), val: +(F.Amount || '0').replace(/,/g, '') || 0, wt: +F.Weight || 1, pcs: +F.Packages || 1, inv: F['Invoice number'] || undefined, via: 'AI document processing' })
  if (F['E-way bill number']) o.ewb = `EWB ${F['E-way bill number']}`
  DOCS.push({ key, o: o.id, t: Date.now(), by })
  aiLog('doc', `${o.id} created from ${F['Document type'] || 'document'}`, by)
  bump()
  return { msg: `${o.id} created · now in lifecycle stage 1` }
}

/* ---------- workflow builder ---------- */
export const WFTR = ['Order confirmed', 'WMS packing completed', 'Hub arrival', 'Dispatch assignment', 'ETA changed', 'Failed delivery', 'COD collected']
export const WFF = [['breach', 'Will shipment breach promised time?', 'yes'], ['att', 'Failed attempts', '>'], ['cod', 'COD amount (₹)', '>'], ['val', 'Shipment value (₹)', '>'], ['biz', 'Business is', '='], ['wt', 'Weight (kg)', '>']]
export const WFBIZ = [['B2B', 'Delivez Biz · B2B'], ['E-commerce', 'Delivez Express · E-commerce'], ['D2C', 'Delivez One · D2C']]
export const WFA = ['Create priority alert', 'Notify dispatcher', 'Start recovery workflow', 'Notify customer by SMS', 'Notify customer on WhatsApp', 'Reassign rider', 'Open exception case', 'Hold shipment', 'Update OMS', 'Escalate to city operations', 'Continue monitoring']
export const WFESC = ['Escalate to city operations', 'Notify dispatcher', 'Open exception case']
// Which shipments each trigger applies to in test mode.
const TRST = { 'Order confirmed': ['NEW'], 'WMS packing completed': ['RTD'], 'Hub arrival': ['INB', 'DS'], 'Dispatch assignment': ['OFD'], 'ETA changed': ['OFD', 'LH'], 'Failed delivery': ['NDR'], 'COD collected': ['DEL'] }
export const wfFits = (w, o) => (TRST[w.tr] ?? []).includes(o.st)
const cp = (w) => JSON.parse(JSON.stringify(w))
const seedW = (id, name, tr, cond, yes, no, extra = {}) => ({ id, name, tr, cond, yes, no, delay: 0, to: { min: 30, esc: 'Escalate to city operations' }, ap: { on: 0, role: 'Supervisor' }, ...extra })
const W0 = [
  seedW('WF-01', 'Automatic SLA escalation', 'ETA changed', { f: 'breach', op: 'yes', v: '' }, ['Create priority alert', 'Notify dispatcher', 'Start recovery workflow'], ['Continue monitoring']),
  seedW('WF-02', 'Failed delivery recovery', 'Failed delivery', { f: 'att', op: '>', v: '1' }, ['Open exception case', 'Notify customer on WhatsApp', 'Escalate to city operations'], ['Notify customer by SMS'], { delay: 30, ap: { on: 1, role: 'Supervisor' } }),
  seedW('WF-03', 'High-value COD check', 'Dispatch assignment', { f: 'cod', op: '>', v: '20000' }, ['Notify dispatcher', 'Notify customer by SMS'], ['Continue monitoring']),
]
export const WFS = W0.map((w) => ({ id: w.id, name: w.name, on: true, cur: w, draft: null, vers: [{ v: 1, w: cp(w), st: 'Active', by: 'Aarav Mehta', ap: 'Priya Nair', t: now() - 20 * DAY }] }))
export const WFL = []
NETWORK.orders.filter((o) => o.st === 'NDR' && o.att > 1).slice(-4).forEach((o) => WFL.push({ t: o.ndr?.t ?? now(), wf: 'WF-02', ref: o.awb, mode: 'Live', path: 'Yes', steps: ['Open exception case', 'Notify customer on WhatsApp'], res: 'Completed' }))
export const WF_UI = { wf: 'WF-01', test: null }
export const wfG = () => WFS.find((f) => f.id === WF_UI.wf) ?? WFS[0]
export const wfW = (f) => f.draft ?? f.cur
export function wfEval(w, o) {
  const c = w.cond
  const fv = { breach: o.st !== 'DEL' && o.sla < now() + 3 * 36e5, att: o.att || 0, cod: o.pay === 'COD' ? o.cod || 0 : 0, val: o.val, biz: o.ch, wt: o.wt }[c.f]
  const r = c.op === 'yes' ? !!fv : c.op === '>' ? +fv > +c.v : c.op === '<' ? +fv < +c.v : String(fv) === c.v
  return { r, fv }
}
export function wfNew(by) {
  const n = Math.max(0, ...WFS.map((f) => +f.id.slice(3))) + 1
  const id = `WF-${String(n).padStart(2, '0')}`
  const w = seedW(id, 'New workflow', 'Hub arrival', { f: 'breach', op: 'yes', v: '' }, ['Create priority alert'], ['Continue monitoring'], { to: { min: 30, esc: 'Notify dispatcher' } })
  WFS.push({ id, name: w.name, on: false, cur: null, draft: w, vers: [], by })
  WF_UI.wf = id
  WF_UI.test = null
  bump()
}
export function wfEdit() {
  const f = wfG()
  f.draft = cp(f.cur)
  bump()
}
export function wfDisc() {
  const f = wfG()
  f.draft = null
  if (!f.cur) {
    WFS.splice(WFS.indexOf(f), 1)
    WF_UI.wf = WFS[0]?.id
  }
  bump()
}
export function wfSet(k, v) {
  const d = wfG().draft
  if (!d) return
  if (k === 'name') d.name = v
  else if (k === 'tr') d.tr = v
  else if (k === 'cf') {
    const x = WFF.find((y) => y[0] === v)
    d.cond = { f: v, op: x[2], v: x[2] === 'yes' ? '' : v === 'biz' ? WFBIZ[0][0] : d.cond.v && d.cond.f !== 'biz' ? d.cond.v : '1' }
  } else if (k === 'op') d.cond.op = v
  else if (k === 'cv') d.cond.v = v
  else if (k === 'delay') d.delay = Math.max(0, +v || 0)
  else if (k === 'tmin') d.to.min = Math.max(5, +v || 5)
  else if (k === 'tesc') d.to.esc = v
  else if (k === 'ap') d.ap = v === '0' ? { on: 0, role: 'Supervisor' } : { on: 1, role: v }
  bump()
}
export function wfAdd(br, a) {
  wfG().draft[br].push(a)
  bump()
}
export function wfRm(br, i) {
  wfG().draft[br].splice(i, 1)
  bump()
}
export function wfSub(by) {
  const f = wfG()
  if (!f.draft.name.trim()) return { err: 'Give the workflow a name' }
  if (!f.draft.yes.length) return { err: 'The Yes branch needs at least one action' }
  const v = Math.max(0, ...f.vers.map((x) => x.v)) + 1
  f.vers = f.vers.filter((x) => x.st !== 'Pending approval')
  f.vers.push({ v, w: cp(f.draft), st: 'Pending approval', by, t: now() })
  f.draft = null
  bump()
  return { msg: `v${v} submitted; another person must publish it` }
}
export function wfPub(v, by) {
  const f = wfG()
  if (v.by === by) return { err: 'The author cannot publish their own change' }
  f.vers.forEach((x) => { if (x.st === 'Active') x.st = 'Retired' })
  v.st = 'Active'
  v.ap = by
  f.cur = cp(v.w)
  f.name = f.cur.name
  f.on = true
  bump()
  return { msg: `v${v.v} published` }
}
export function wfRoll(v, by) {
  const f = wfG()
  f.vers.forEach((x) => { if (x.st === 'Active') x.st = 'Retired' })
  v.st = 'Active'
  v.ap = `${by} (rollback)`
  f.cur = cp(v.w)
  f.name = f.cur.name
  bump()
  return { msg: `Rolled back to v${v.v}` }
}
export function wfToggle() {
  const f = wfG()
  f.on = !f.on
  bump()
  return f.on ? 'Workflow resumed' : 'Workflow paused'
}
export function wfTest(id) {
  const f = wfG()
  const w = wfW(f)
  const o = fo(id)
  if (!o) return { err: 'Pick a shipment to test with' }
  const r = wfEval(w, o)
  const path = r.r ? 'Yes' : 'No'
  const acts = r.r ? w.yes : w.no
  const log = [
    `Trigger: ${w.tr} on ${o.awb || o.id}${wfFits(w, o) ? '' : ' (this shipment would not fire this trigger live)'}`,
    `Condition value: ${typeof r.fv === 'boolean' ? (r.fv ? 'yes' : 'no') : r.fv} → ${path}`,
    ...(r.r && w.delay ? [`Wait ${w.delay} min`] : []),
    ...(w.ap.on && r.r ? [`Approval step: ${w.ap.role} (simulated approve)`] : []),
    ...acts.map((a) => `Action: ${a} (not sent in test mode)`),
    `Timeout ${w.to.min} min → ${w.to.esc}`,
  ]
  WF_UI.test = { wf: f.id, path, ref: o.awb || o.id, log }
  WFL.push({ t: now(), wf: f.id, ref: o.awb || o.id, mode: 'Test', path, steps: acts, res: 'Test passed' })
  bump()
  return { msg: 'Test run complete' }
}
