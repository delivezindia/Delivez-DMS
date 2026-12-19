// AI & Automation: rule-based engines that recommend actions from live DMS data, an approval
// queue for high-risk actions, Delivez Intelligence, SLA risk prediction and a workflow builder.
// Engines, scores and actions follow the reference artifact.
import { STATIONS, stationOfPin } from '@/config/scope.js'
import { CH_TO_BIZ, NETWORK, SKUS, ST, VCAP, tripCost } from '@/data/network.js'
import { MFS, fo, gm, gt, tripWt } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { audit, offLock } from '@/data/security.js'
import { fD, fT, inr, plural } from '@/utils/format.js'
import { CODHOLD, RULE, allocate1, day0, hubLoad, rto, setSt, stnName, ymd } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { nnSeq, oxy, routeKm } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { addrIQ } from '@/pages/OrderToDelivery/DeliveryManagement/AddressIntelligence.jsx'
import { SKN, bestRiderFor, createOrder, needSk } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { capRid, heldReason, kmOf } from '@/pages/OrderToDelivery/NetworkPlanning/services/networkPlan.js'
import { B2BC } from '@/pages/BusinessServices/DelivezLocal/services/local.js'
import { OUTBOX } from '@/pages/FinanceCustomers/CustomerExperience/services/cx.js'
import { REPS, relOf, rosGap } from '@/pages/WorkforceFleet/CrewManagement/services/crew.js'
import { BD, SVCB, scopeV, soh, spec, tyres } from '@/pages/WorkforceFleet/FleetManagement/services/fleet.js'

const now = () => Date.now()
const DAY = 864e5
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
const hm = (t) => fT(t).split(', ')[1]
const lcLog = (o, loc, note) => o.ev.push({ t: now(), s: o.st, loc, note })
const open = (o) => !['DEL', 'RTO', 'CXL'].includes(o.st)
// Artifact tripOf: shipment → bag → trip; devi: trip off its planned route.
const tripOf = (o) => { const m = o.mf && gm(o.mf); return m?.trip ? gt(m.trip) : null }
const devi = (t) => h01(t.id + 'dv') < 0.18
// Artifact TR(): trips carrying at least one bag with a shipment in scope.
const tripsOf = (O) => { const ids = new Set(O.map((o) => o.id)); const B = new Set(MFS.filter((m) => m.ids.some((i) => ids.has(i))).map((m) => m.id)); return NETWORK.trips.filter((t) => (t.mfs ?? []).some((id) => B.has(id))) }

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
  ['pod', 'AI POD Verification', 'Detect duplicate or invalid delivery evidence', 'Invalid POD caught before billing: 93%'],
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
  if (AILOG.length > 300) AILOG.shift()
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
// Deliveries the riders available today can make (artifact capRid × max drops).
export const ridCap = (k) => capRid(k) * RULE.maxDrops
// Forecast against actual for the last 7 days (artifact Demand forecasting card).
export const fcActual = (k) => Array.from({ length: 7 }, (_, i) => {
  const d = day0() - (7 - i) * DAY
  const act = NETWORK.orders.filter((o) => o.stn === k && o.created >= d && o.created < d + DAY).length
  return { d, act, fc: Math.max(1, Math.round(act * (0.85 + h01(k + d) * 0.3))) }
})

/* ---------- risk scores ---------- */
export function rtoRisk(o) {
  const q = addrIQ(o.addr, o.pin)
  let s = 6
  const f = []
  if (o.pay === 'COD') { s += 18; f.push('Cash on delivery') }
  if (o.pay === 'COD' && o.cod > 5000) { s += 10; f.push(`High COD ${inr(o.cod)}`) }
  if (o.att) { s += o.att * 16; f.push(`${o.att} failed attempt${o.att > 1 ? 's' : ''}`) }
  if (q.sc < 100) { s += (100 - q.sc) / 2.5; f.push(`Address score ${q.sc}`) }
  if (h01(o.phone + 'h') < 0.15) { s += 18; f.push('Customer returned 2 of last 5 orders') }
  if (o.ch === 'B2B') s -= 10
  return { s: Math.max(2, Math.min(95, Math.round(s))), f }
}
export function fleetRisk(f) {
  let s = 5
  const w = []
  if (f.next - f.odo < 0) { s += 35; w.push('Service overdue') } else if (f.next - f.odo < 500) { s += 15; w.push('Service due within 500 km') }
  const ty = tyres(f).filter((t) => t.due).length
  if (ty) { s += 15; w.push(`${ty} tyre(s) worn out`) }
  if (spec(f).fuel === 'EV' && soh(f) < 80) { s += 20; w.push(`Battery health ${soh(f)}%`) }
  const age = 2026 - spec(f).yr
  if (age > 4) { s += age * 3; w.push(`${age} years old`) }
  if (BD().some((b) => b.veh === f.id)) { s += 15; w.push('Broke down recently') }
  return { s, w }
}
const LH_VT = ['14 ft', '17 ft', '20 ft', '24 ft', '32 ft MXL', '32 ft SXL']
const NDRMAP = {
  'Customer not available': ['resch', 'Reschedule to evening slot', 0.82],
  'Customer asked to reschedule': ['resch', 'Reschedule to the asked date', 0.9],
  'Address incomplete or not found': ['counter', 'Call customer, hold at counter meanwhile', 0.7],
  'Customer refused': ['rto', 'Return to origin', 0.86],
  'COD amount not ready': ['prepay', 'Send prepaid link, reattempt tomorrow', 0.75],
  'Premises closed': ['resch', 'Reattempt in evening window', 0.8],
  'Entry restricted at gate': ['counter', 'Offer counter pickup', 0.72],
  'Phone unreachable': ['resch', 'Try alternate number, reattempt tomorrow', 0.6],
}

/* ---------- engines ---------- */
// Each returns { id, title, why[], conf 0..1, risk Low|Medium|High, act, lab? }.
const ENG = {
  dispatch(x) {
    const ex = {}
    return x.orders.filter((o) => o.st === 'DS' && !o.hold && !heldReason(o)).map((o) => {
      const b = bestRiderFor(o, ex)
      const h = (o.sla - now()) / 36e5
      if (!b) return { id: `dispatch:${o.id}`, title: `${o.awb}: no qualified rider free`, why: ['All riders at drop cap, COD cap, missing a skill, or licence/vehicle issue'], conf: 0.9, risk: 'Medium', act: { t: 'rel', k: o.stn, d: now() }, lab: 'Add a reliever' }
      ex[b.r] = (ex[b.r] || 0) + 1
      const sk = needSk(o)
      return {
        id: `dispatch:${o.id}`, title: `${o.awb} → ${b.r}`, conf: 0.72 + h01(o.id + 'ad') * 0.25, risk: 'Low', act: { t: 'assign', o: o.id, r: b.r },
        why: [`${b.load} drops on run (cap ${RULE.maxDrops})`, sk.length ? `Certified for ${sk.map((k) => SKN[k]).join(', ')}` : 'No special skill needed', o.cod ? `COD ${inr(o.cod)} keeps rider under ${inr(RULE.codCap)}` : 'Prepaid', `${h < 0 ? 'Past SLA' : `${Math.round(h)} h to SLA`} · PIN ${o.pin}`, `Vehicle: ${o.wt > 20 ? 'cargo three-wheeler' : 'two-wheeler'}`],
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
      return { id: `route:${d.id}:${os.length}`, title: `${d.id} · ${d.rider}: resequence ${os.length} stops`, why: [`Current order ${cur.toFixed(1)} km → ${opt.toFixed(1)} km`, `Saves ≈${Math.round(((cur - opt) / 18) * 60)} min at 18 km/h`, 'Slot windows respected: slotted drops kept first'], conf: 0.8, risk: 'Low', act: { t: 'seq', d: d.id, ids: nn.map((o) => o.id) } }
    }).filter(Boolean)
  },
  eta(x) {
    return x.orders.filter((o) => ['OFD', 'LH'].includes(o.st)).map((o) => {
      const e = etaOf(o)
      if (!e || e.p <= o.sla) return null
      return { id: `eta:${o.id}:${Math.floor(e.p / 36e5)}`, title: `${o.awb}: likely ${Math.round((e.p - o.sla) / 6e4)} min after promise`, why: [...e.why, `Predicted ${hm(e.lo)}–${hm(e.hi)}, promised ${fT(o.sla)}`], conf: 0.78, risk: 'Low', act: { t: 'msg', o: o.id, txt: `Proactive update sent: new ETA ${fT(e.p)}` }, lab: 'Tell the customer' }
    }).filter(Boolean)
  },
  demand(x) {
    return x.stations.flatMap((k) => forecast(k).filter((d) => d.f > ridCap(k) * 0.9).slice(0, 2).map((d) => ({ id: `demand:${k}:${ymd(d.d)}`, title: `${STATIONS[k].name}: ${d.f} deliveries forecast on ${fD(d.d)}`, why: [`Range ${d.lo}–${d.hi}`, `Riders available deliver ≈${ridCap(k)}`, 'Weekend uplift and last-7-day trend'], conf: 0.8, risk: 'Low', act: { t: 'rel', k, d: d.d }, lab: 'Add a reliever' })))
  },
  hub(x) {
    return x.stations.map((k) => {
      const h = hubLoad(k)
      if (h.u < 70) return null
      return { id: `hub:${k}:${ymd(now())}`, title: `${STATIONS[k].name}: ${h.u}% load in the next 12 h`, why: [`${h.floor} on the floor + ${h.inc} arriving`, `Outbound capacity ≈${h.cap} before the evening wave`], conf: 0.75, risk: 'Medium', act: { t: 'rel', k, d: now() }, lab: 'Add a reliever and sorter shift' }
    }).filter(Boolean)
  },
  rto(x) {
    return x.orders.filter((o) => ['RTD', 'MAN', 'LH', 'INB', 'DS', 'OFD', 'NDR'].includes(o.st) && !o.aiConf).map((o) => [o, rtoRisk(o)]).filter(([, r]) => r.s >= 35).sort((a, b) => b[1].s - a[1].s).map(([o, r]) => {
      const pp = o.pay === 'COD' && r.s > 65
      return { id: `rto:${o.id}`, title: `${o.awb}: ${r.s}% return risk`, why: r.f, conf: r.s / 100, risk: pp ? 'Medium' : 'Low', act: { t: pp ? 'prepay' : 'confirm', o: o.id }, lab: pp ? 'Offer a prepaid link' : 'Confirm by WhatsApp and IVR' }
    })
  },
  ndr(x) {
    return x.orders.filter((o) => o.st === 'NDR').map((o) => {
      const m = NDRMAP[o.ndr?.r] ?? ['resch', 'Reattempt tomorrow', 0.6]
      return { id: `ndr:${o.id}:${o.att}`, title: `${o.awb}: ${m[1]}`, why: [`Reason: ${o.ndr?.r || '—'}`, `Attempt ${o.att} of ${RULE.maxAtt}`, `Similar cases recovered: ${Math.round(m[2] * 100)}%`], conf: m[2], risk: m[0] === 'rto' ? 'High' : 'Low', act: { t: 'ndr', o: o.id, how: m[0] } }
    })
  },
  addr(x) {
    return x.orders.filter((o) => ['NEW', 'RTD', 'MAN', 'LH', 'INB', 'DS', 'NDR'].includes(o.st) && !o.aconf).map((o) => {
      const k = stationOfPin(o.pin)
      const q = addrIQ(o.addr, o.pin)
      if (q.sc >= 100) return null
      let a = o.addr
      if (!q.c[0][1]) a = `[house no.], ${a}`
      if (!q.c[2][1] && k) a = `${a}, ${STATIONS[k].area}`
      return { id: `addr:${o.id}`, title: `${o.awb || o.id}: ${o.addr} → ${a}`, why: [...q.c.filter((c) => !c[1]).map((c) => `Missing: ${c[0].toLowerCase()}`), `Geocode ${q.conf.toLowerCase()}`], conf: 0.7 + q.sc / 400, risk: 'Low', act: { t: 'addr', o: o.id, a: a.replace('[house no.], ', '') }, lab: 'Apply and ask customer to confirm' }
    }).filter(Boolean)
  },
  fraud(x) {
    const R = []
    x.drs.filter((d) => d.st === 'Closed' && d.cash < d.cashExp).forEach((d) => R.push({ id: `fraud:cash:${d.id}`, title: `${d.rider}: cash short ${inr(d.cashExp - d.cash)} on ${d.id}`, why: ['Expected COD not handed in', `${NETWORK.drs.filter((y) => y.rider === d.rider && y.st === 'Closed' && y.cash < y.cashExp).length} short run(s) for this rider`], conf: 0.66, risk: 'High', act: { t: 'flagR', r: d.rider }, lab: 'Hold rider COD collection' }))
    x.orders.filter((o) => o.st === 'DEL' && o.pod?.drs).forEach((o) => {
      const d = NETWORK.drs.find((y) => y.id === o.pod.drs)
      if (d && o.pod.t - d.t < 12 * 6e4) R.push({ id: `fraud:fast:${o.id}`, title: `${o.awb}: delivered ${Math.round((o.pod.t - d.t) / 6e4)} min after run start`, why: ['Faster than travel time to the address', 'Possible fake delivery'], conf: 0.55, risk: 'Medium', act: { t: 'review', o: o.id }, lab: 'Mark for review' })
    })
    x.orders.filter((o) => o.st === 'DEL' && h01(o.id + 'otp') < 0.08).forEach((o) => R.push({ id: `fraud:otp:${o.id}`, title: `${o.awb}: OTP entered after 3 failed tries`, why: ['Guessing pattern on OTP', `Delivered value ${inr(o.val)}`], conf: 0.6, risk: o.val > 10000 ? 'High' : 'Medium', act: { t: 'reopen', o: o.id }, lab: 'Reopen and call customer' }))
    const ph = {}
    x.orders.filter((o) => o.st === 'RTO').forEach((o) => (ph[o.phone] ??= []).push(o))
    Object.values(ph).filter((L) => L.length > 1).forEach((L) => R.push({ id: `fraud:cust:${L[0].phone}`, title: `${L[0].cust}: ${L.length} returns on one phone`, why: ['Repeated refusals of COD orders'], conf: 0.7, risk: 'High', act: { t: 'codblock', ph: L[0].phone }, lab: 'Disable COD for this customer' }))
    return R
  },
  pod(x) {
    return x.orders.filter((o) => o.st === 'DEL' && o.pod && !o.podOk).map((o) => {
      const f = []
      if (h01(o.id + 'dup') < 0.04) f.push("Photo matches another shipment's POD")
      if (h01(o.id + 'gps') < 0.06) f.push(`Marked delivered ${(0.6 + h01(o.id) * 2).toFixed(1)} km from the address`)
      if (o.ch === 'B2B' && h01(o.id + 'sg') < 0.25) f.push('B2B delivery without signature')
      if (o.val >= (RULE.sigVal ?? 10000) && o.pod.rel === 'Security') f.push('High value handed to security')
      if (!f.length) return null
      return { id: `pod:${o.id}`, title: `${o.awb}: POD needs checking`, why: f, conf: 0.6 + f.length * 0.12, risk: f.length > 1 ? 'High' : 'Medium', act: f.length > 1 ? { t: 'reopen', o: o.id } : { t: 'podok', o: o.id }, lab: f.length > 1 ? 'Reopen delivery' : 'Mark verified after call' }
    }).filter(Boolean)
  },
  fleet(x) {
    return scopeV(x.cityOK, '', x.stations).map((f) => {
      const r = fleetRisk(f)
      if (r.s < 45 || SVCB[f.id]) return null
      return { id: `fleet:${f.id}`, title: `${f.id}: ${Math.min(90, r.s)}% chance of breakdown in 30 days`, why: r.w, conf: 0.7, risk: 'Low', act: { t: 'svc', v: f.id }, lab: 'Book service' }
    }).filter(Boolean)
  },
  work(x) {
    return x.stations.flatMap((k) => forecast(k).slice(0, 3).map((d) => {
      const need = Math.ceil(d.f / RULE.maxDrops)
      const have = rosGap(k, d.d).rid
      return need > have ? { id: `work:${k}:${ymd(d.d)}`, title: `${STATIONS[k].name} ${fD(d.d)}: ${need} riders needed, ${have} rostered`, why: [`Forecast ${d.f} deliveries`, `${RULE.maxDrops} drops per rider per day`], conf: 0.8, risk: 'Low', act: { t: 'rel', k, d: d.d, n: need - have }, lab: `Add ${need - have} reliever${need - have > 1 ? 's' : ''}`, n: need - have } : null
    }).filter(Boolean))
  },
  cost(x) {
    const R = []
    tripsOf(x.orders).filter((t) => t.st !== 'Arrived').forEach((t) => {
      const w = tripWt(t)
      const u = w / (VCAP[t.vt] || 5000)
      if (u < 0.35 && t.kind === 'Line-haul') R.push({ id: `cost:lf:${t.id}`, title: `${t.id}: ${Math.round(u * 100)}% full on a ${t.vt}`, why: [`Cost ${inr(tripCost(t))} for ${w} kg`, `≈${inr(tripCost(t) / Math.max(1, w))}/kg vs network ₹6/kg`], conf: 0.8, risk: 'Medium', act: { t: 'downsize', tr: t.id }, lab: 'Move to a smaller vehicle' })
    })
    x.orders.filter((o) => o.att >= 2 && !['DEL', 'RTO'].includes(o.st)).forEach((o) => R.push({ id: `cost:att:${o.id}`, title: `${o.awb}: ${o.att} attempts cost ≈${inr(o.att * 28)}`, why: ['Each extra attempt costs a last-mile drop', 'Counter pickup costs nothing extra'], conf: 0.7, risk: 'Low', act: { t: 'ndr', o: o.id, how: 'counter' }, lab: 'Offer counter pickup' }))
    return R
  },
  net(x) {
    return x.stations.map((k) => {
      const L = NETWORK.orders.filter((o) => o.stn === k)
      const far = L.filter((o) => kmOf(o.pin, k) > 7.5)
      if (far.length < L.length * 0.4 || far.length < 4) return null
      const pin = [...new Set(far.map((o) => o.pin))][0]
      return { id: `net:${k}`, title: `New satellite station near PIN ${pin} (${STATIONS[k].cn})`, why: [`${Math.round((far.length / L.length) * 100)}% of ${STATIONS[k].name} deliveries are over 7.5 km away`, `≈${Math.round((far.length / 7) * 30)} deliveries a month in the cluster`, 'Would cut ≈22 min per drop and free 1 rider', 'Payback ≈14 months on a 600 sq ft dark store'], conf: 0.65, risk: 'High', act: { t: 'hub', k, pin }, lab: 'Send to network planning' }
    }).filter(Boolean)
  },
}
export const ENGINES = Object.keys(ENG)
export const allRecs = (k, x) => (modeOf(k) === 'off' || !ENG[k] ? [] : ENG[k](x))
export const recs = (k, x) => allRecs(k, x).filter((r) => !AID[r.id])

/* ---------- AI ETA ---------- */
export function etaOf(o) {
  const hf = [17, 18, 19, 20].includes(new Date().getHours()) ? 1.35 : 1
  if (o.st === 'OFD') {
    const d = NETWORK.drs.find((y) => y.id === o.drs)
    const pend = d ? d.ids.map(fo).filter((y) => y && y.st === 'OFD') : [o]
    const pos = Math.max(0, pend.indexOf(o))
    const pace = 14 + h01((o.rider || '') + 'pc') * 10
    const p = now() + (pos + 1) * pace * hf * 6e4
    return { p, lo: p - 15 * 6e4, hi: p + 25 * 6e4, why: [`${pos} stops before this one`, `Rider pace ${Math.round(pace)} min per stop`, hf > 1 ? 'Evening traffic ×1.35' : 'Normal traffic'] }
  }
  const t = tripOf(o)
  if (t && t.st === 'Departed') {
    const dl = (devi(t) ? 1.5 : 0) + h01(t.id + 'dl') * 1.2
    const p = t.eta + dl * 36e5 + 8 * 36e5
    return { p, lo: p - 2 * 36e5, hi: p + 3 * 36e5, why: [`Truck ETA ${fT(t.eta)}`, devi(t) ? 'Route deviation adds ≈1.5 h' : 'On planned route', 'Sort and last mile ≈8 h'] }
  }
  return null
}

/* ---------- carrying out an action ---------- */
export const COD_BLOCK = {} // phone → time COD was disabled
export const NETP = [] // sites sent to network planning
function aiDo(a) {
  const o = a.o && fo(a.o)
  switch (a.t) {
    case 'assign':
      if (o && o.st === 'DS') allocate1(o, a.r)
      break
    case 'seq': {
      const d = NETWORK.drs.find((y) => y.id === a.d)
      if (d) d.ids = [...d.ids.filter((i) => !a.ids.includes(i)), ...a.ids]
      break
    }
    case 'msg':
      lcLog(o, 'Customer comms', a.txt)
      OUTBOX.push({ t: now(), msg: 'Updated ETA', ref: o.id, d: a.txt })
      break
    case 'rel': {
      const L = (REPS[`${a.k}|${ymd(a.d)}`] ??= [])
      const R = relOf(a.k)
      for (let i = 0; i < (a.n || 1); i++) L.push(R[L.length % R.length] + (L.length >= R.length ? ` (${L.length + 1})` : ''))
      break
    }
    case 'confirm':
      o.aiConf = now()
      lcLog(o, 'Customer comms', 'Delivery confirmation sent by WhatsApp and IVR')
      break
    case 'prepay':
      o.aiConf = now()
      lcLog(o, 'Customer comms', `Prepaid payment link sent for ${inr(o.cod)}`)
      break
    case 'ndr':
      if (a.how === 'rto') rto(o, 'AI NDR recommendation approved: return to origin')
      else if (a.how === 'counter') { if (['NDR', 'DS', 'OFD'].includes(o.st)) setSt(o, 'HOLD', stnName(o.stn), 'Held at counter for pickup (recommended action)') }
      else {
        setSt(o, 'DS', stnName(o.stn), 'Reattempt booked (recommended action)')
        if (a.how === 'prepay') lcLog(o, 'Customer comms', 'Prepaid link sent')
      }
      break
    case 'addr':
      o.addr = a.a
      o.aconf = now()
      lcLog(o, 'Delivez DMS', 'Address corrected by AI suggestion · confirmation sent to customer')
      break
    case 'flagR':
      CODHOLD[a.r] = now()
      break
    case 'review':
      o.review = now()
      break
    case 'reopen':
      setSt(o, 'NDR', stnName(o.stn), 'Delivery reopened after POD or OTP check · reattempt with verified OTP')
      o.ndr = { r: 'POD under review', t: now() }
      break
    case 'podok':
      o.podOk = now()
      break
    case 'codblock':
      COD_BLOCK[a.ph] = now()
      break
    case 'svc':
      SVCB[a.v] = { d: day0() + 2 * DAY, g: 'Authorised workshop' }
      break
    case 'downsize': {
      const t = gt(a.tr)
      const fit = t && LH_VT.slice().sort((p, q) => VCAP[p] - VCAP[q]).find((v) => VCAP[v] >= tripWt(t) * 1.2)
      if (fit) t.vt = fit
      break
    }
    case 'hub':
      NETP.push({ k: a.k, pin: a.pin, t: now() })
      break
  }
}
// by: 'Approved by <role>' for a person, 'AI auto-apply' for the engine.
export function aiApply(k, r, by) {
  aiDo(r.act)
  AID[r.id] = 'applied'
  aiLog(k, r.title, by)
  bump()
  return { msg: `Applied: ${r.title}` }
}
export function aiAsk(k, r) {
  AIQ.push({ id: `AQ${100 + AIQ.length}`, eng: k, r, t: now(), st: 'Pending' })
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
  L.forEach((r) => aiApply(k, r, 'AI auto-apply'))
  return `${L.length} low-risk actions applied`
}
export function aiAll(x) {
  let n = 0
  ENGINES.filter((k) => modeOf(k) === 'auto').forEach((k) => recs(k, x).filter((r) => r.risk === 'Low').forEach((r) => { aiApply(k, r, 'AI auto-apply'); n++ }))
  bump()
  return n ? `${n} low-risk actions applied` : 'No engines on auto-apply · set one to "Auto-apply low risk"'
}
// rn: the approver's role name (recorded on the decision); un: the signed-in user's name (audit trail).
export function aiQok(q, rn, un = rn) {
  const off = offLock(un, 'Approve high-risk AI action', q.id)
  if (off) return { err: off }
  aiDo(q.r.act)
  q.st = 'Approved'
  q.by = `${rn} · ${fT(now())}`
  AID[q.r.id] = 'applied'
  aiLog(q.eng, q.r.title, `Approved by ${rn}`)
  bump()
  return 'Approved and applied'
}
export function aiQno(q, rn) {
  q.st = 'Rejected'
  q.by = `${rn} · ${fT(now())}`
  AID[q.r.id] = 'rejected'
  bump()
}

/* ---------- Delivez Intelligence ---------- */
export const INTD = {} // engine + day → decision
export const intKey = (k) => k + ymd(now())
// [key, icon, title, sub, value, tone, why[], risk]
export function intelCards(x) {
  const D = x.drs.filter((d) => d.st === 'Open')
  const km = D.reduce((a, d) => { const os = d.ids.map(fo).filter((o) => o && o.st === 'OFD'); return os.length < 2 ? a : [a[0] + routeKm(os.map(oxy)), a[1] + routeKm(nnSeq(os).map(oxy))] }, [0, 0])
  const pct = km[0] ? ((km[0] - km[1]) / km[0]) * 100 : 0
  const H = x.stations.map((k) => ({ k, h: hubLoad(k) })).sort((a, b) => b.h.u - a.h.u)[0]
  const over = H ? Math.max(0, H.h.floor + H.h.inc - Math.round(H.h.cap * 0.8)) : 0
  const W = ENG.work(x)
  const crew2 = W.reduce((a, r) => a + r.n, 0)
  const RR = x.orders.filter((o) => open(o) && rtoRisk(o).s >= 35)
  const FL = ENG.fleet(x)
  return [
    ['route', '🧭', 'Optimise delivery routes', 'Potential reduction in kilometres on open runs', `${pct.toFixed(1)}%`, 'g', [`${D.length} open runs analysed`, `${Math.round(km[0] - km[1])} km saved if re-sequenced`], 'Low'],
    ['hub', '🏭', 'Redistribute hub workload', `Potential ${H ? STATIONS[H.k].name : 'hub'} capacity recovery`, plural(over, 'shipment'), 'y', H ? [`${H.h.u}% load in the next 12 h`, `${H.h.floor} on the floor, ${H.h.inc} arriving`] : [], 'Medium'],
    ['work', '👥', 'Increase peak-hour staffing', 'Additional crew required for forecast demand', `+${crew2} crew`, 'y', W.slice(0, 2).map((r) => r.title), 'Medium'],
    ['rto', '📦', 'Review high-risk returns', 'Shipments needing proactive customer contact', plural(RR.length, 'order'), 'y', RR.slice(0, 2).map((o) => `${o.awb}: ${rtoRisk(o).f.slice(0, 2).join(', ')}`), 'Low'],
    ['fleet', '🔧', 'Preventive maintenance', 'Vehicles showing maintenance risk', plural(FL.length, 'vehicle'), 'r', FL.slice(0, 2).map((r) => r.title), 'Medium'],
  ]
}
export function intApprove(k, rn, un = rn) {
  INTD[intKey(k)] = { st: 'Approved', by: rn, t: now() }
  audit(un, `Approved recommendation ${k}`, k, 'ai-intel')
  bump()
  return 'Approved; the engine\u2019s actions are now in its approval queue'
}
export function intDismiss(k, rn) {
  INTD[intKey(k)] = { st: 'Dismissed', by: rn, t: now() }
  bump()
}

/* ---------- SLA risk prediction ---------- */
const ACT = { DS: 'Put on the next run as priority', INB: 'Inbound-scan first and sort to express bay', LH: 'Pre-book a feeder at the destination hub', OFD: 'Call the rider to re-sequence this stop' }
export function slaRisk(orders) {
  return orders.filter(open).map((o) => {
    const left = (o.sla - now()) / 36e5
    const need = o.st === 'OFD' ? 1 : o.st === 'DS' ? 3 : o.st === 'INB' ? 5 : o.st === 'LH' ? Math.max(6, ((tripOf(o)?.eta ?? NaN) - now()) / 36e5 + 5 || 10) : o.st === 'MAN' ? 24 : 30
    const risk = Math.max(0, Math.min(99, Math.round(((need - left) / Math.max(1, need)) * 60 + 50)))
    return { o, left, need, risk, act: ACT[o.st] ?? 'Expedite to the next line-haul' }
  }).filter((x) => x.risk >= 50).sort((a, b) => b.risk - a.risk).slice(0, 40)
}
export function slaAct(o) {
  o.slaAct = now()
  o.ev.push({ t: now(), s: o.st, loc: '', note: 'SLA risk action applied: priority handling' })
  bump()
  return 'Priority handling applied'
}

/* ---------- AI Customer Support ---------- */
export const CHAT = [{ w: 'b', t: now() - 6e4, m: 'Hi, I am the Delivez assistant. Share your AWB or order ID and ask about status, delivery time or a problem.' }]
export function aiAnswer(q) {
  const m = q.toUpperCase().match(/(DZ\d{8,}|[A-Z]{2,3}-\d{5,}(-\d)?|OMS-\d+|WMS-\d+)/)
  const o = m && fo(m[1])
  if (!o) { const hi = /hello|hi\b/i.test(q); return { a: hi ? 'Hello. Share an AWB or order ID and I will check it.' : 'I could not find a shipment in that message. Please share the AWB or order ID. For anything else I will pass you to an agent.', esc: !hi } }
  const e = etaOf(o)
  const last = o.ev.at(-1)
  let a = `${o.awb || o.id} is ${ST[o.st]?.[0].toLowerCase() ?? o.st} · last update ${fT(last.t)} at ${last.loc}.`
  if (o.st === 'OFD' && e) a += ` Expected between ${hm(e.lo)} and ${hm(e.hi)}.`
  else if (o.st === 'DEL') a += ` Delivered to ${o.pod?.rcv ?? o.cust}.`
  else if (o.st === 'NDR') a += ` Delivery failed: ${o.ndr?.r}. I can book a reattempt or a counter pickup.`
  else a += ` Promised by ${fT(o.sla)}.`
  if (/reschedul|tomorrow|later/i.test(q) && ['NDR', 'DS', 'OFD'].includes(o.st)) return { a: `${a} Reattempt booked for tomorrow.`, act: { t: 'ndr', o: o.id, how: 'resch' } }
  if (/damag|missing|wrong/i.test(q)) return { a: `${a} I have raised this with a support agent, who will call you.`, esc: true }
  return { a }
}
export function aiChat(q) {
  if (!q.trim()) return
  CHAT.push({ w: 'u', t: now(), m: q })
  const r = aiAnswer(q)
  if (r.act) {
    aiDo(r.act)
    aiLog('support', r.a.split('.')[0], 'AI assistant')
  }
  CHAT.push({ w: 'b', t: now(), m: r.a, esc: !!r.esc })
  bump()
}

/* ---------- AI Document Processing ---------- */
export const DSAMP = {
  inv: 'TAX INVOICE\nNilgiri Electronics Pvt Ltd  GSTIN 29AABCN4471F1Z5\nInvoice No: NE/26-27/04417   Date: 06/12/2026\nShip to: Kaveri Retail Store 214, 80 Feet Road, Koramangala, Bengaluru 560034\nHSN 85171300  Smartphone 128 GB x 12\nTotal: ₹2,27,988.00  Gross weight 6.4 kg',
  ewb: 'E-WAY BILL\nE-Way Bill No: 381204459017  Generated: 06/12/2026\nFrom GSTIN 27AAACB1234C1Z2 Bhiwandi 421302\nTo GSTIN 29AABCN4471F1Z5 Bengaluru 560066\nValue of goods ₹1,48,500  HSN 8418\nVehicle No: MH 04 GT 1735  Mode: Road',
  lr: 'LORRY RECEIPT  LR No: LR/BLR/55011\nDate 07/12/2026  Vehicle KA 01 AB 4471\nConsignor Bengaluru FC Hoskote 562114\nConsignee Hyderabad Gateway 500081\nPackages 14  Weight 312 kg  Freight ₹9,850',
}
export function extract(t) {
  const g = (re) => t.match(re)?.[1] ?? ''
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
    ['PIN codes', (t.match(/\b[1-9]\d{5}\b/g) ?? []).join(', ')],
    ['Weight', g(/(\d+(?:\.\d+)?)\s?kg/i)],
    ['Packages', g(/Packages\s*(\d+)/i)],
  ]
}
// Delivery PIN: the last PIN in the document that a Delivez station serves.
export const docPin = (F) => (F['PIN codes'] ? F['PIN codes'].split(', ').reverse().find((p) => stationOfPin(p)) : undefined)
const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1))
const pick = (a) => a[Math.floor(Math.random() * a.length)]
const STREETS = ['80 Feet Road', '5th Cross', 'Main Road', 'Link Road', 'Station Road', 'Lake View Layout', 'Ring Road', 'Park Avenue', 'Temple Street']
// Artifact aiDocGo: a new B2B order (newOrder: generated consignee, address and items) for the document's
// delivery PIN; only value, invoice, e-way bill and weight are taken from the document.
export function docCreate(t, rn) {
  const F = Object.fromEntries(extract(t))
  const pin = docPin(F)
  if (!pin) return { err: 'No serviceable delivery PIN found' }
  const stn = stationOfPin(pin)
  const items = Array.from({ length: ri(2, 3) }, () => { const k = pick(SKUS); return { sku: k.sku, n: k.n, q: ri(6, 30), p: k.p, w: k.w, sr: '' } })
  const wt = Math.max(0.3, +items.reduce((a, i) => a + i.q * i.w, 0).toFixed(1))
  const opt = pick(['Appointment', 'Dock delivery'])
  const o = createOrder({
    ch: 'B2B', src: 'OMS', stn, pin, name: pick(B2BC), phone: `+91 80${ri(10000000, 99999999)}`, gst: `29AAB${String.fromCharCode(65 + ri(0, 25))}C${ri(1000, 9999)}F1Z${ri(1, 9)}`,
    addr: `${ri(2, 480)}, ${pick(STREETS)}, ${STATIONS[stn].area}`, items, item: items.map((i) => `${i.n} × ${i.q}`).join(', '), val: items.reduce((a, i) => a + i.q * i.p, 0), wt,
    pcs: Math.min(40, Math.max(2, Math.ceil(wt / 15))), dims: '60×40×40', pay: 'Credit', opt, slot: opt === 'Appointment' ? pick(['10:30 dock slot', '14:00 dock slot']) : '',
    via: 'AI document processing', validate: false, extra: { ref: `PO-${ri(100000, 999999)}`, attn: 'Attn: Receiving desk' },
  })
  const amt = +String(F.Amount).replace(/,/g, '')
  if (amt) o.val = amt
  if (F['Invoice number']) o.inv = F['Invoice number']
  if (F['E-way bill number']) o.ewb = `EWB ${F['E-way bill number']}`
  if (F.Weight) o.wt = +F.Weight
  lcLog(o, 'AI Document Processing', `Created from ${F['Document type'] || 'document'}${F['Invoice number'] ? ` ${F['Invoice number']}` : ''}`)
  aiLog('doc', `${o.id} created from ${F['Document type']}`, rn)
  bump()
  return { msg: `${o.id} created · now in lifecycle stage 1` }
}

/* ---------- workflow builder ---------- */
export const WFTR = ['Order confirmed', 'WMS packing completed', 'Hub arrival', 'Dispatch assignment', 'ETA changed', 'Failed delivery', 'Missed GPS update', 'COD collected', 'Document expiry']
export const WFF = [['breach', 'Will shipment breach promised SLA?', 'yes'], ['att', 'Failed attempts', '>'], ['cod', 'COD amount (₹)', '>'], ['gps', 'Minutes since last GPS', '>'], ['exp', 'Days to expiry', '<'], ['val', 'Shipment value (₹)', '>'], ['biz', 'Business is', '=']]
export const WFA = ['Create priority alert', 'Notify dispatcher', 'Start recovery workflow', 'Notify customer by SMS', 'Notify customer on WhatsApp', 'Reassign rider', 'Open exception case', 'Hold shipment', 'Update OMS', 'Escalate to city operations', 'Send renewal reminder', 'Create maintenance job', 'Continue monitoring']
export const WFESC = ['Escalate to city operations', 'Notify dispatcher', 'Open exception case']
const cp = (w) => JSON.parse(JSON.stringify(w))
const seedW = (id, name, tr, cond, yes, no, extra = {}) => ({ id, name, tr, cond, yes, no, delay: 0, to: { min: 30, esc: 'Escalate to city operations' }, ap: { on: 0, role: 'Supervisor' }, ...extra })
const W0 = [
  seedW('WF-01', 'Automatic SLA escalation', 'ETA changed', { f: 'breach', op: 'yes', v: '' }, ['Create priority alert', 'Notify dispatcher', 'Start recovery workflow'], ['Continue monitoring']),
  seedW('WF-02', 'Failed delivery recovery', 'Failed delivery', { f: 'att', op: '>', v: '1' }, ['Open exception case', 'Notify customer on WhatsApp', 'Escalate to city operations'], ['Notify customer by SMS'], { delay: 30, ap: { on: 1, role: 'Supervisor' } }),
  seedW('WF-03', 'Document expiry reminder', 'Document expiry', { f: 'exp', op: '<', v: '15' }, ['Send renewal reminder', 'Notify dispatcher'], ['Continue monitoring'], { delay: 1440 }),
]
export const WFS = W0.map((w) => ({ id: w.id, name: w.name, on: true, cur: w, draft: null, vers: [{ v: 1, w: cp(w), st: 'Active', by: 'Network admin', ap: 'City operations manager', t: now() - 20 * DAY }] }))
export const WFL = []
NETWORK.orders.filter((o) => o.st === 'NDR').slice(-4).forEach((o, i) => WFL.push({ t: o.ndr ? o.ndr.t + 6e4 : now() - i * 36e5, wf: 'WF-02', ref: o.awb, mode: 'Live', path: 'Yes', steps: ['Open exception case', 'Notify customer on WhatsApp'], res: 'Completed' }))
NETWORK.orders.filter((o) => o.st === 'OFD').slice(-3).forEach((o, i) => WFL.push({ t: now() - (i + 1) * 2 * 36e5, wf: 'WF-01', ref: o.awb, mode: 'Live', path: h01(o.id + 'wf') < 0.4 ? 'Yes' : 'No', steps: [], res: 'Completed' }))
export const WF_UI = { wf: 'WF-01', test: null }
export const wfG = () => WFS.find((f) => f.id === WF_UI.wf) ?? WFS[0]
export const wfW = (f) => f.draft ?? f.cur
export function wfEval(w, o) {
  const c = w.cond
  const fv = { breach: o.sla < (o.st === 'DEL' ? 0 : now() + 3 * 36e5), att: o.att || 0, cod: o.cod || 0, gps: Math.round(h01(o.id + 'gp') * 40), exp: Math.round(h01(o.id + 'ex') * 40), val: o.val, biz: CH_TO_BIZ[o.ch] || 'exp' }[c.f]
  const r = c.op === 'yes' ? !!fv : c.op === '>' ? +fv > +c.v : c.op === '<' ? +fv < +c.v : String(fv) === c.v
  return { r, fv }
}
export function wfNew(rn) {
  const id = `WF-${String(WFS.length + 1).padStart(2, '0')}`
  const w = seedW(id, 'New workflow', 'Hub arrival', { f: 'breach', op: 'yes', v: '' }, ['Create priority alert'], ['Continue monitoring'], { to: { min: 30, esc: 'Notify dispatcher' } })
  WFS.push({ id, name: w.name, on: false, cur: w, draft: cp(w), vers: [{ v: 1, w, st: 'Draft', by: rn, t: now() }] })
  WF_UI.wf = id
  bump()
}
export function wfEdit() {
  const f = wfG()
  f.draft = cp(f.cur)
  bump()
}
export function wfDisc() {
  wfG().draft = null
  bump()
}
export function wfSet(k, v) {
  const d = wfG().draft
  if (!d) return
  if (k === 'tr') d.tr = v
  else if (k === 'cf') { const y = WFF.find((z) => z[0] === v); d.cond = { f: v, op: y[2], v: y[2] === 'yes' ? '' : d.cond.v || '1' } }
  else if (k === 'op') d.cond.op = v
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
export function wfSub(rn) {
  const f = wfG()
  if (!f.draft.yes.length) return { err: 'The Yes branch needs at least one action' }
  const v = Math.max(...f.vers.map((x) => x.v)) + 1
  f.vers = f.vers.filter((x) => x.st !== 'Pending approval' && x.st !== 'Draft')
  f.vers.push({ v, w: cp(f.draft), st: 'Pending approval', by: rn, t: now() })
  f.draft = null
  bump()
  return { msg: `v${v} submitted; another approver must publish it` }
}
export function wfPub(v, rn) {
  const f = wfG()
  if (v.by === rn) return { err: 'The author cannot publish their own change. Switch role to approve.' }
  f.vers.forEach((x) => { if (x.st === 'Active') x.st = 'Retired' })
  v.st = 'Active'
  v.ap = rn
  f.cur = cp(v.w)
  f.name = f.cur.name
  f.on = true
  bump()
  return { msg: `v${v.v} published` }
}
export function wfRoll(v, rn) {
  const f = wfG()
  f.vers.forEach((x) => { if (x.st === 'Active') x.st = 'Retired' })
  v.st = 'Active'
  v.ap = `${rn} (rollback)`
  f.cur = cp(v.w)
  bump()
  return { msg: `Rolled back to v${v.v}` }
}
export function wfTest(id) {
  const f = wfG()
  const w = wfW(f)
  const o = fo(id)
  if (!o) return
  const r = wfEval(w, o)
  const path = r.r ? 'Yes' : 'No'
  const acts = r.r ? w.yes : w.no
  const log = [
    `Trigger: ${w.tr} on ${o.awb || o.id}`,
    `Condition value: ${typeof r.fv === 'boolean' ? (r.fv ? 'yes' : 'no') : r.fv} → ${path}`,
    ...(r.r && w.delay ? [`Wait ${w.delay} min`] : []),
    ...(w.ap.on && r.r ? [`Approval step: ${w.ap.role} (simulated approve)`] : []),
    ...acts.map((a) => `Action: ${a} (not sent in test mode)`),
    `Timeout ${w.to.min} min → ${w.to.esc}`,
  ]
  WF_UI.test = { wf: f.id, path, ref: o.awb || o.id, log }
  WFL.push({ t: now(), wf: f.id, ref: o.awb || o.id, mode: 'Test', path, steps: acts, res: 'Test passed' })
  bump()
}
