// Network planning rules: serviceability, capacity, delivery promise, demand forecast,
// order orchestration (consolidate / split / multi-origin) and network simulation.
import { FULFILMENT_CENTRES as FCS, STATIONS, stationOfPin } from '@/config/scope.js'
import { HUBS, LANES, NETWORK, RIDERS, SKUS, hubDist } from '@/data/network.js'
import { FLEET } from '@/data/fleet.js'
import { UI_STATE, bump } from '@/data/store.js'
import { createOrder, log } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { HOLIDAYS, SLOTS, day0, ymd } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { inr, plural } from '@/utils/format.js'

export const COD_MAX = 50000
export const MAX_DROPS = 18
export const RAD = 8
export const CAPS = { stn: { store: 400, stage: 12 }, fc: { store: 2500, stage: 48 } }
export const GEO = { BLR: [12.97, 77.59], BOM: [19.08, 72.88], DEL: [28.61, 77.21], HYD: [17.44, 78.39], MAA: [13.08, 80.27], CCU: [22.57, 88.36], NAG: [21.15, 79.09] }
export const CARGOC = [['gen', 'General parcel', null], ['hv', 'High value', ['Two-wheeler', 'Secure van']], ['ph', 'Pharma', null], ['cc', 'Cold chain', ['Refrigerated vehicle']], ['dg', 'Dangerous goods', ['Mini-truck', '8–14 ft truck']], ['od', 'Oversize', ['8–14 ft truck', '17–32 ft truck']]]
export const VEHC = ['Two-wheeler', 'Electric cargo loader', 'Cargo three-wheeler', 'Mini-truck', '8–14 ft truck', '17–32 ft truck', 'Refrigerated vehicle', 'Secure van']
export const WF = [1, 0.96, 0.97, 1.02, 1.12, 1.22, 0.78] // weekday factors, Monday first
export const SEASONS = { Normal: 1, Festive: 1.6, 'Big sale': 2.2, Monsoon: 0.9, 'Long weekend': 0.7 }
export const SVC_MIX = { '': 1, 'Same day': 0.12, Express: 0.25, Standard: 0.48, B2B: 0.15 }
const DAY = 864e5

// Mutable network-planning state (shared with Delivery Management validation).
export const NETPLAN = {
  pinBlk: UI_STATE.pinBlk, zoneOff: UI_STATE.zoneOff, svcR: {}, rad: {}, cut: { same: 12, std: 14 },
  capRes: [], reps: {}, mo: [], lanesX: [],
}

// Demo seed: two open orders for the same customer and station, so consolidation has a candidate.
;(() => {
  const L = NETWORK.orders.filter((o) => o.st === 'NEW' && o.ch !== 'B2B')
  for (const a of L) {
    const b = L.find((x) => x !== a && x.stn === a.stn)
    if (b) {
      Object.assign(b, { phone: a.phone, cust: a.cust })
      break
    }
  }
})()

export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
export const hr = (t) => new Date(t).getHours() + new Date(t).getMinutes() / 60
export const dayOf = (t) => new Date(new Date(t).setHours(0, 0, 0, 0)).getTime()
const at = (d, h) => d + h * 3600e3
export const kmOf = (p, k) => +(0.8 + h01(p + k + 'km') * 10).toFixed(1)
export const radOf = (k) => NETPLAN.rad[k] || RAD
export const isHol = (d, opt) => HOLIDAYS.some((h) => h[0] === ymd(d)) || (new Date(d).getDay() === 0 && ['Appointment', 'Dock delivery'].includes(opt))
export const fD = (d) => new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })

/* ---------- serviceability ---------- */
export function svc(pin) {
  const k = stationOfPin(pin)
  if (!k) return { ok: 0, why: 'PIN code not served by any Delivez station' }
  const blk = NETPLAN.pinBlk[pin] || (NETPLAN.zoneOff[k] && 'Zone disabled')
  const km = kmOf(pin, k)
  const inR = km <= radOf(k)
  const same = Object.values(FCS).some((f) => f.city === STATIONS[k].city)
  const L = [
    ['Standard', 1], ['Express', 1],
    ['Same day', same && inR, same ? (inR ? '' : 'Outside same-day radius') : 'No FC stock in this city'],
    ['Scheduled slot', inR, inR ? '' : 'Outside slot radius'], ['Pickup point', 1], ['Open box', inR], ['Doorstep QC', inR],
    ['COD', 1, `Up to ${inr(COD_MAX)}`], ['Appointment (B2B)', 1], ['Dock delivery (B2B)', 1],
  ]
  return {
    ok: !blk, k, km, inR, blk,
    L: L.map(([s, a, n]) => {
      const rs = NETPLAN.svcR[`${pin}|${s}`]
      return [s, !blk && !!a && !rs, blk ? `Suspended: ${blk}` : rs ? 'Restricted by operations' : n || '']
    }),
  }
}
export const polyOf = (k) => {
  const g = GEO[STATIONS[k].city]
  const o = (h01(k) - 0.5) * 0.05
  return [[g[0] - 0.06 + o, g[1] - 0.06], [g[0] - 0.06 + o, g[1] + 0.06], [g[0] + 0.06 + o, g[1] + 0.07], [g[0] + 0.07 + o, g[1] - 0.05]]
}
export function inPoly(pt, P) {
  let c = false
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [yi, xi] = P[i]
    const [yj, xj] = P[j]
    if (xi > pt[1] !== xj > pt[1] && pt[0] < ((yj - yi) * (pt[1] - xi)) / (xj - xi) + yi) c = !c
  }
  return c
}

/* ---------- slots (shared with Slot management state) ---------- */
export const slotCap = (k, s) => UI_STATE.slotCap[`${k}|${s}`] ?? RIDERS[k].length * 5
export const slotClosed = (k, s, d) => !!UI_STATE.slotOff[`${k}|${s}|${d}`] || UI_STATE.blackouts.some((b) => b.k === k && b.d === ymd(d))
export const slotUsed = (k, s, d) => NETWORK.orders.filter((o) => o.stn === k && o.slot === s && dayOf(o.sla) === d && !['DEL', 'RTO', 'CXL'].includes(o.st)).length
export const slotsOf = (k) => SLOTS.concat(UI_STATE.slotExtra[k] || [])

/* ---------- capacity ---------- */
export const capRid = (k) => Math.max(1, Math.round(RIDERS[k].length * 0.9))
const OPEN = (o) => !['DEL', 'RTO', 'CXL', 'SPL', 'CON'].includes(o.st)
export function capDay(k, d) {
  const rid = capRid(k)
  const crewC = rid * MAX_DROPS
  const veh = FLEET.filter((f) => f.base === k && f.st === 'Active').length * MAX_DROPS
  const route = Math.ceil(rid * 1.5) * MAX_DROPS
  const hub = CAPS.stn.store
  const slot = SLOTS.reduce((a, s) => a + slotCap(k, s), 0)
  const dem = NETWORK.orders.filter((o) => o.stn === k && OPEN(o) && (dayOf(o.sla) <= d || (d === day0() && ['DS', 'OFD', 'HOLD', 'INB'].includes(o.st)))).length
  const lim = Math.min(crewC, veh, route, hub)
  return { dem, parts: { Hub: hub, Crew: crewC, Vehicles: veh, Routes: route, Slots: slot }, lim, u: Math.round((dem / lim) * 100) }
}
const VVOL = { 'Two-wheeler': 0.12, 'Electric cargo loader': 1.2, 'Cargo three-wheeler': 1.5, 'Mini-truck': 4 }
export function capDetail(k, d, f) {
  const vf = FLEET.filter((x) => x.base === k && x.st === 'Active' && (!f.vt || x.t === f.vt))
  const rid = Math.max(1, Math.round((capRid(k) * f.crew) / 100))
  const sorters = 2 + Math.floor(h01(k + 'sort') * 3)
  const reserved = NETPLAN.capRes.filter((r) => r.k === k && r.d === ymd(d)).reduce((a, r) => a + r.n, 0)
  const dem = capDay(k, d).dem + reserved
  const slots = (f.sl ? [f.sl] : slotsOf(k)).filter((s) => !slotClosed(k, s, d)).reduce((a, s) => a + slotCap(k, s), 0)
  const avgW = 1.4
  const avgV = 0.012
  return {
    dem, reserved,
    rows: [
      ['Weight', Math.round((vf.reduce((a, x) => a + (x.cap > 50 ? x.cap : 20 * avgW), 0) * 2) / avgW), 'Vehicle payload over 2 trips a day'],
      ['Cubic volume', Math.round((vf.reduce((a, x) => a + (VVOL[x.t] || 0.12), 0) * 2) / avgV), 'Vehicle load space over 2 trips'],
      ['Sorting throughput', sorters * 120 * 8, `${sorters} sorters × 120 parcels an hour × 8 h`],
      ['Staging space', CAPS.stn.stage * 40, `${CAPS.stn.stage} bays × 40 parcels`],
      ['Delivery slots', slots, f.sl ? `Slot ${f.sl}` : 'All open slots'],
      ['Crew hours', Math.round(rid * 9 * 4.5), `${rid} riders × 9 h × 4.5 drops an hour`],
      ['Vehicles', vf.length * MAX_DROPS, `${vf.length} vehicles × ${MAX_DROPS} drops`],
    ],
  }
}

/* ---------- delivery promise ---------- */
export function promise(fc, k, opt, t0 = Date.now()) {
  const a = FCS[fc].city
  const b = STATIONS[k].city
  const same = a === b
  const steps = []
  let t = t0
  if (opt === 'Same day' && (!same || hr(t0) >= 12)) return { no: same ? 'Order after the 12:00 same-day cut-off' : 'Same day needs stock in this city' }
  const cut = opt === 'Same day' ? NETPLAN.cut.same : NETPLAN.cut.std
  if (hr(t) >= cut) {
    t = at(dayOf(t) + DAY, 9)
    steps.push(['Pick and pack', `Next morning, after the ${cut}:00 cut-off`, t])
  } else {
    t += (opt === 'Same day' ? 1.5 : 3) * 3600e3
    steps.push(['Pick and pack', `${opt === 'Same day' ? '1.5' : '3'} h in WMS`, t])
  }
  if (same) {
    t += 1.5 * 3600e3
    steps.push(['Feeder to station', '1.5 h within the city', t])
  } else {
    const lhH = lh(a, b)
    t += (lhH + 1) * 3600e3
    steps.push(['Line-haul', `${HUBS[a].name} → ${HUBS[b].name} · ${lhH} h`, t])
    t += 3 * 3600e3
    steps.push(['Gateway sort and shuttle', '3 h', t])
  }
  const waves = opt === 'Same day' || opt === 'Express' ? [9, 13, 16] : [9, 13]
  let d = dayOf(t)
  let w = waves.find((x) => hr(t) <= x - 0.5)
  if (w == null) {
    d += DAY
    w = waves[0]
  }
  if (opt === 'Standard') {
    d += DAY
    w = 9
  }
  for (let g = 0; isHol(d, opt) && g < 10; g++) d += DAY
  let moved = 0
  while (capDay(k, d).u > 100 && moved < 3) {
    d += DAY
    moved++
  }
  if (moved) steps.push(['Capacity', `Station over capacity · moved ${plural(moved, 'day')}`, 0])
  let win
  if (opt === 'Scheduled slot') {
    let s = SLOTS.find((x) => +x.slice(0, 2) >= w && !slotClosed(k, x, d) && slotUsed(k, x, d) < slotCap(k, x))
    if (!s) {
      d += DAY
      s = SLOTS.find((x) => !slotClosed(k, x, d) && slotUsed(k, x, d) < slotCap(k, x)) || SLOTS[0]
    }
    win = s
  } else win = `${String(w + 1).padStart(2, '0')}:00–${String(Math.min(21, w + 8)).padStart(2, '0')}:00`
  steps.push(['Last mile', `Dispatch wave ${w}:00 from ${STATIONS[k].name}`, at(d, w)])
  return { d, win, steps, end: at(d, +win.slice(6, 8)) }
}

/* ---------- forecast ---------- */
const wfOf = (d) => WF[(new Date(d).getDay() + 6) % 7]
export function forecastBase(k) {
  const L = NETWORK.orders.filter((o) => o.stn === k && Date.now() - o.created < 7 * DAY)
  const base = 18 + h01(k + 'dm') * 34 + (L.length / 7) * 6
  const d1 = day0(1)
  return { d: d1, f: Math.round(base * wfOf(d1) * (0.95 + h01(k + 0) * 0.1)) }
}
export function fcCalc(k, season, service) {
  const sf = SEASONS[season]
  const sv = SVC_MIX[service] || 1
  const b = forecastBase(k)
  const unit = b.f / wfOf(b.d)
  const hist = Array.from({ length: 28 }, (_, i) => {
    const d = day0() - (28 - i) * DAY
    return [d, Math.round(unit * wfOf(d) * (0.85 + h01(k + i + 'h') * 0.3) * sv)]
  })
  const fc = Array.from({ length: 14 }, (_, i) => {
    const d = day0(i + 1)
    const v = Math.round(unit * wfOf(d) * sf * sv * (1 + i * 0.005))
    return [d, v, Math.round(v * 0.88), Math.round(v * 1.12)]
  })
  return { hist, fc, mx: Math.max(...hist.map((x) => x[1]), ...fc.map((x) => x[3]), 1), cap: capRid(k) * MAX_DROPS, sf, sv }
}
export const repsOf = (k, d) => NETPLAN.reps[`${k}|${ymd(d)}`] ?? []
export function planStaffing(stations, season, service) {
  let n = 0
  stations.forEach((k) => {
    fcCalc(k, season, service).fc.forEach(([d, v]) => {
      const need = Math.ceil(v / MAX_DROPS)
      const L = (NETPLAN.reps[`${k}|${ymd(d)}`] ??= [])
      while (capRid(k) + L.length < need && n < 200) {
        L.push(`Reliever ${L.length + 1} (city pool)`)
        n++
      }
    })
  })
  bump()
  return n
}

/* ---------- orchestration ---------- */
export const wtOfSku = (sku) => SKUS.find((s) => s.sku === sku)?.w ?? 1
export const fulfilType = (o) => (o.par ? 'Multi-origin' : o.splitOf ? 'Split' : o.cons ? 'Consolidated' : o.rdm === 'WMS' ? 'WMS fulfilment' : 'Merchant pickup')
export function consGroups(orders) {
  const g = {}
  orders.filter((o) => o.st === 'NEW' && o.ch !== 'B2B').forEach((o) => (g[`${o.phone}|${o.stn}`] ??= []).push(o))
  return Object.values(g).filter((x) => x.length > 1)
}
export function consolidate(G) {
  const [m, ...rest] = G
  rest.forEach((o) => {
    o.items.forEach((i) => m.items.push(i))
    m.val += o.val
    m.wt = +(m.wt + o.wt).toFixed(1)
    m.cod += o.cod
    m.sla = Math.max(m.sla, o.sla)
    o.into = m.id
    o.st = 'CON'
    log(o, 'Delivez DMS', `Consolidated into ${m.id}`)
    o.cls = Date.now()
  })
  log(m, 'Delivez DMS', `Consolidated ${rest.map((o) => o.id).join(', ')} into this shipment · one delivery to the customer`)
  m.cons = rest.map((o) => o.id)
  bump()
}
export const splitCandidates = (orders) =>
  orders.filter((o) => o.st === 'NEW' && !o.cons && o.items.length > 1 && (o.wt > 20 || o.items.some((i) => i.sr)))
export function splitOrder(o) {
  if (o.st !== 'NEW' || o.items.length < 2) return []
  const kids = o.items.map((it, i) => {
    const n = { ...JSON.parse(JSON.stringify(o)), id: `${o.id}-${i + 1}`, items: [it], val: it.q * it.p, pcs: 1, par: '', splitOf: o.id, cons: undefined }
    n.wt = Math.max(0.3, +(it.q * wtOfSku(it.sku)).toFixed(1))
    n.cod = o.pay === 'COD' ? n.val : 0
    n.item = it.n
    n.ev = [{ t: Date.now(), s: 'NEW', loc: 'Delivez DMS', note: `Split from ${o.id} · item ${i + 1} of ${o.items.length}` }]
    NETWORK.orders.push(n)
    return n.id
  })
  o.kids = kids
  o.st = 'SPL'
  log(o, 'Delivez DMS', `Split into ${kids.join(', ')}`)
  o.cls = Date.now()
  bump()
  return kids
}
const NAMES = ['Aarav Mehta', 'Diya Iyer', 'Kabir Shah', 'Ananya Rao', 'Meera Pillai', 'Arjun Reddy']
export function multiOrigin(stations) {
  const k = stations[Math.floor(Math.random() * stations.length)]
  const A = Object.keys(FCS)
  const f1 = A.find((f) => FCS[f].city === STATIONS[k].city) || A[0]
  const f2 = A.filter((f) => f !== f1)[Math.floor(Math.random() * (A.length - 1))]
  const name = NAMES[Math.floor(Math.random() * NAMES.length)]
  const phone = `+91 9${100000000 + Math.floor(Math.random() * 899999999)}`
  const addr = `${10 + Math.floor(Math.random() * 400)}, Main Road, ${STATIONS[k].area}`
  const id = `MO-${9000 + NETPLAN.mo.length}`
  const kids = [f1, f2].map((fc, i) => {
    const o = createOrder({ stn: k, fc, pin: STATIONS[k].pins[0], name, phone, addr, sku: ['EL-HP-220', 'HM-BS-QN'][i], qty: 1, opt: 'Standard', pay: 'Prepaid', via: 'multi-origin OMS order' })
    o.par = id
    log(o, 'Delivez OMS', `Part of multi-origin order ${id} · ships from ${FCS[fc].name}`)
    return o.id
  })
  NETPLAN.mo.push({ id, kids, tog: 1, t: Date.now(), stn: k, cust: name })
  bump()
  return id
}
export const moWaiting = (m) => !!m.tog && m.kids.map((id) => NETWORK.orders.find((o) => o.id === id)).some((x) => x && !['DS', 'OFD', 'DEL', 'HOLD'].includes(x.st))

/* ---------- network ---------- */
export const lh = (a, b) => +(2 + hubDist(a, b) * 0.045).toFixed(1)
export function simNet(lanes, closed) {
  const H = Object.keys(HUBS).filter((h) => h !== closed)
  const D = (a, b) => {
    const dist = {}
    const Q = new Set(H)
    H.forEach((h) => (dist[h] = 1e9))
    dist[a] = 0
    while (Q.size) {
      const u = [...Q].sort((x, y) => dist[x] - dist[y])[0]
      Q.delete(u)
      if (dist[u] >= 1e9) break
      lanes.forEach(([x, y]) => {
        if (x === closed || y === closed) return
        const v = x === u ? y : y === u ? x : null
        if (!v || !Q.has(v)) return
        const w = lh(u, v) + 2
        if (dist[u] + w < dist[v]) dist[v] = dist[u] + w
      })
    }
    return dist[b]
  }
  let sum = 0
  let n = 0
  let un = 0
  H.forEach((a, i) =>
    H.slice(i + 1).forEach((b) => {
      const x = D(a, b)
      if (x >= 1e9) un++
      else {
        sum += x
        n++
      }
    }),
  )
  return { avg: n ? sum / n : 0, un, pairs: n + un }
}
export function addLane(a, b) {
  if (a === b) return 'Pick two different hubs'
  if (LANES.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) return 'That corridor already exists'
  LANES.push([a, b])
  NETPLAN.lanesX.push([a, b])
  bump()
  return ''
}
