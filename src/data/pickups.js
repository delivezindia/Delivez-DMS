// Merchant pickups (first mile): requests, recurring schedules, bulk runs and merchant holds.
// Mutable sample data; screens change it and call bump().
import { STATIONS } from '@/config/scope.js'
import { RIDERS } from './network.js'
import { FLEET, riderVehicle, vehicleOk } from './fleet.js'

export const MER = ['Kaveri Retail', 'Nilgiri Electronics', 'Trailhead Sports', 'Banyan Home Store', 'Lumen Optics', 'Saffron Kitchenware', 'Indigo Threads', 'Urban Pantry']
export const PKCARGO = ['Parcels', 'Apparel cartons', 'Electronics', 'Fragile', 'Documents', 'Heavy cartons']
export const PKWIN = ['09:00–11:00', '10:00–12:00', '12:00–14:00', '14:00–16:00', '16:00–18:00', '18:00–20:00']
export const PKSLOTS = ['10:00–12:00', '14:00–16:00', '16:00–18:00']
export const PKFR = ['Merchant not ready', 'Shop closed', 'Packages not packed', 'Address not found', 'Vehicle too small', 'Merchant refused handover']
export const PKCOND = ['Good', 'Damaged', 'Wet', 'Open or tampered']
export const PKNX = ['Today 16:00–18:00', 'Today 18:00–20:00', 'Tomorrow 10:00–12:00', 'Tomorrow 14:00–16:00', 'Day after 10:00–12:00']
export const PKCANCEL = ['Merchant cancelled', 'Duplicate request', 'Address outside service area', 'Raised in error']
export const EVIDENCE = ['Photo at location', 'GPS location captured', 'Call attempted to merchant']
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const PK_MAX = 500 // packages in one request
export const WT_MAX = 1200 // kg, the biggest station vehicle

export const h01 = (s) => ([...String(s)].reduce((h, c) => (Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0), 2166136261) % 10000) / 10000
// Local midnight `offset` calendar days from today (setDate keeps DST days correct).
export const day0 = (offset = 0) => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + offset)
  return d.getTime()
}
export const dayOff = (t) => Math.round((t - day0()) / 864e5)
export const dayLabel = (t) => {
  const n = dayOff(t)
  return { '-1': 'Yesterday', 0: 'Today', 1: 'Tomorrow', 2: 'Day after' }[n] ?? new Date(t).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
}
export const todayIdx = () => (new Date().getDay() + 6) % 7 // Monday = 0
// Merchant that ships a merchant-sourced order (matched by name only).
export const merOf = (o) => MER[Math.floor(h01(o.id + 'mer') * MER.length)]

// End of a 'HH:MM–HH:MM' window on the given day.
export const winEnd = (date, win) => {
  const m = String(win || '').match(/–(\d\d):(\d\d)/)
  const d = new Date(date || day0())
  d.setHours(m ? +m[1] : 20, m ? +m[2] : 0, 0, 0)
  return d.getTime()
}
export const winPassed = (date, win) => winEnd(date, win) < Date.now()
// 'Tomorrow 10:00–12:00' → { off: 1, win: '10:00–12:00' }
export const nxParse = (nx) => ({ off: nx.startsWith('Day after') ? 2 : nx.startsWith('Tomorrow') ? 1 : 0, win: nx.replace(/^(Today|Tomorrow|Day after)\s*/, '') })
export const nxOptions = () => PKNX.filter((x) => !winPassed(day0(nxParse(x).off), nxParse(x).win))

const riderFor = (k, j, wt) => {
  const own = RIDERS[k][j]
  return vehicleOk(riderVehicle(own), wt) ? own : RIDERS[k].find((r) => vehicleOk(riderVehicle(r), wt)) ?? own
}

function fill(p) {
  const h = h01(p.id + 'x')
  p.cargo ??= PKCARGO[Math.floor(h * PKCARGO.length)]
  p.wt ??= +(p.pk * (0.5 + h * 1.6)).toFixed(1)
  p.win ??= p.slot
  p.ap ??= p.st !== 'Requested' || h > 0.35
  // Packed and labelled, as confirmed by the merchant (Merchant readiness).
  p.ready ??= p.st !== 'Requested' || h01(p.id + 'rdy') > 0.3
  p.date ??= day0()
  p.sc ??= []
  p.cond ??= {}
  p.otp ??= String(1000 + Math.floor(h01(p.id + 'otp') * 8999))
  if (p.st === 'Failed') {
    p.evd ??= ['Photo at location', 'GPS location captured', 'Call attempted to merchant']
    p.nx ??= PKNX[2]
  }
  if (p.st === 'Picked' && !p.sc.length) p.sc = Array.from({ length: p.got }, (_, i) => `${p.id}-${i + 1}`)
  if (p.r && !p.v) p.v = riderVehicle(p.r)?.id ?? ''
  return p
}

const seed = []
Object.keys(STATIONS).forEach((k, i) => {
  ;[0, 1].forEach((j) => {
    const h = h01(k + j)
    const st = h < 0.35 ? 'Requested' : h < 0.6 ? 'Assigned' : h < 0.9 ? 'Picked' : 'Failed'
    const n = 2 + Math.floor(h * 18)
    const id = `PK${4100 + i * 2 + j}`
    const wt = +(n * (0.5 + h01(id + 'x') * 1.6)).toFixed(1)
    seed.push(
      fill({
        id, mer: MER[Math.floor(h01(k + j + 'm') * MER.length)], stn: k, wt,
        addr: `${['Unit', 'Shop', 'Plot'][j]} ${10 + Math.floor(h * 80)}, ${STATIONS[k].area}`,
        slot: PKSLOTS[Math.floor(h * 3)], pk: n, got: st === 'Picked' ? n : 0, st,
        r: st === 'Requested' ? '' : riderFor(k, j, wt), t: day0() + (8 + j * 3) * 3600e3,
        ho: st === 'Picked' && h < 0.75 ? day0() + 15 * 3600e3 : 0, why: st === 'Failed' ? 'Merchant not ready' : '',
      }),
    )
  })
})

// Extra approved, packed requests at two stations, two per shared window, so bulk consolidation has
// something to combine. If today's window has already ended they are booked for tomorrow.
;[['BLR-KRM', 'Urban Pantry'], ['BLR-KRM', 'Indigo Threads'], ['BOM-ADH', 'Lumen Optics'], ['BOM-ADH', 'Kaveri Retail']].forEach(([k, m], i) => {
  const slot = PKSLOTS[2]
  const date = winPassed(day0(), slot) ? day0(1) : day0()
  seed.push(fill({ id: `PK${4180 + i}`, mer: m, stn: k, addr: `Shop ${21 + i * 7}, ${STATIONS[k].area}`, slot, date, pk: 4 + i * 3, got: 0, st: 'Requested', r: '', t: day0() + 9 * 3600e3, ho: 0, why: '', ap: true, ready: true }))
})

export const PICKUPS = seed
export const SCHEDULES = MER.slice(0, 5).map((m, i) => {
  const stn = Object.keys(STATIONS)[i * 2]
  const r = RIDERS[stn][(i + 1) % RIDERS[stn].length]
  return { id: `PS${i + 1}`, mer: m, stn, days: [1, 1, 1, 1, 1, i % 2, 0], slot: ['10:00–12:00', '14:00–16:00'][i % 2], pk: 5 + i * 3, on: 1, r, v: riderVehicle(r)?.id ?? '', res: 0 }
})
export const BULK_RUNS = []
export const MERCHANT = { hold: {}, notified: {} }
// First-mile handovers at the origin hub: { key: 'stn|rider', t, exp, rcv, why, ids }
export const HANDOVERS = []

export const addPickup = (p) => {
  const x = fill({ got: 0, st: 'Requested', r: '', t: Date.now(), ho: 0, why: '', ...p })
  PICKUPS.push(x)
  return x
}
export const nextPkId = (base) => `PK${base + PICKUPS.length}`
export const nextScheduleId = () => `PS${SCHEDULES.length + 1}`

export const pkEnd = (p) => winEnd(p.date || day0(), p.win)
export const pkStat = (p) =>
  p.st === 'Cancelled'
    ? 'Cancelled'
    : p.st === 'Picked'
      ? 'Completed'
      : p.st === 'Failed'
        ? p.retry ? 'Rescheduled' : 'Missed'
        : p.st === 'Assigned'
          ? pkEnd(p) < Date.now() ? 'Missed' : 'Assigned'
          : 'Pending'
export const PK_TONE = { Pending: 'y', Assigned: 'b', Completed: 'g', Missed: 'r', Rescheduled: 'n', Cancelled: 'n' }
export const crewLoad = (r, k) => PICKUPS.filter((p) => p.stn === k && p.r === r && p.st === 'Assigned').length
export const vNeed = (wt) => (wt <= 20 ? 'Two-wheeler' : wt <= 500 ? 'Electric cargo loader' : wt <= 600 ? 'Cargo three-wheeler' : wt <= 1200 ? 'Mini-truck' : '8–14 ft truck')
export const article = (w) => (/^[aeiou8]/i.test(w) ? 'an' : 'a')
// Weight estimate for a recurring schedule (the heaviest a generated request can be).
export const schedWt = (s) => +(s.pk * 2.1).toFixed(1)

// Why a crew cannot be sent yet ('' = can assign). date/win override the pickup's own window.
export const assignBlock = (p, date = p.date, win = p.win) =>
  !p.ap
    ? 'Approve the request first'
    : MERCHANT.hold[p.mer]
      ? `${p.mer} is on hold. Release the merchant first.`
      : !p.ready
        ? `${p.mer} has not confirmed the packages are packed and labelled`
        : winPassed(date, win)
          ? 'That pickup window has already ended. Choose a later window.'
          : ''
// A vehicle the rider may use: their own, or a shared station vehicle nobody owns.
export const vehicleFree = (f, r) => !!f && (!f.who || f.who === r)
export const vehicleById = (id) => FLEET.find((x) => x.id === id)

/* ---------- daily generation from recurring schedules ---------- */
// Creates today's request for every active schedule due today (once per schedule per day).
// Reserved crew and vehicle are kept on the request and assigned once the merchant confirms readiness.
export function generateDue(scheds = SCHEDULES) {
  const today = day0()
  const due = scheds.filter((s) => s.on && s.days[todayIdx()])
  const made = []
  const passed = []
  due.forEach((s) => {
    if (PICKUPS.some((p) => p.sched === s.id && p.date === today)) return
    if (winPassed(today, s.slot)) return passed.push(s)
    made.push(
      addPickup({
        id: nextPkId(5000), mer: s.mer, stn: s.stn, addr: `${s.mer} warehouse, ${STATIONS[s.stn].area}`, slot: s.slot, pk: s.pk,
        sched: s.id, ap: true, ready: false, date: today, resv: s.res && s.r ? { r: s.r, v: s.v } : null,
      }),
    )
  })
  return { due, made, passed }
}
export const GEN = { day: 0 }
// Runs generateDue once per calendar day; true when it created requests.
export function autoGenerate() {
  if (GEN.day === day0()) return false
  GEN.day = day0()
  return generateDue().made.length > 0
}
autoGenerate()
