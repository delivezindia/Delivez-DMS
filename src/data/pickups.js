// Merchant pickups (first mile): requests, recurring schedules, bulk runs and merchant holds.
// Mutable sample data; screens change it and call bump().
import { STATIONS } from '@/config/scope.js'
import { RIDERS } from './network.js'
import { riderVehicle } from './fleet.js'

export const MER = ['Kaveri Retail', 'Nilgiri Electronics', 'Trailhead Sports', 'Banyan Home Store', 'Lumen Optics', 'Saffron Kitchenware', 'Indigo Threads', 'Urban Pantry']
export const PKCARGO = ['Parcels', 'Apparel cartons', 'Electronics', 'Fragile', 'Documents', 'Heavy cartons']
export const PKWIN = ['09:00–11:00', '10:00–12:00', '12:00–14:00', '14:00–16:00', '16:00–18:00', '18:00–20:00']
export const PKSLOTS = ['10:00–12:00', '14:00–16:00', '16:00–18:00']
export const PKFR = ['Merchant not ready', 'Shop closed', 'Packages not packed', 'Address not found', 'Vehicle too small', 'Merchant refused handover']
export const PKCOND = ['Good', 'Damaged', 'Wet', 'Open or tampered']
export const PKNX = ['Today 16:00–18:00', 'Today 18:00–20:00', 'Tomorrow 10:00–12:00', 'Tomorrow 14:00–16:00', 'Day after 10:00–12:00']
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export const h01 = (s) => ([...String(s)].reduce((h, c) => (Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0), 2166136261) % 10000) / 10000
export const day0 = (offset = 0) => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.getTime() + offset * 864e5
}
// Merchant that ships a merchant-sourced order (matched by name only).
export const merOf = (o) => MER[Math.floor(h01(o.id + 'mer') * MER.length)]

function fill(p) {
  const h = h01(p.id + 'x')
  p.cargo ??= PKCARGO[Math.floor(h * PKCARGO.length)]
  p.wt ??= +(p.pk * (0.5 + h * 1.6)).toFixed(1)
  p.win ??= p.slot
  p.ap ??= p.st !== 'Requested' || h > 0.35
  p.date ??= day0()
  p.sc ??= []
  p.cond ??= {}
  p.otp ??= String(1000 + Math.floor(h01(p.id + 'otp') * 8999))
  if (p.st === 'Failed') {
    p.evd ??= ['Photo of closed shutter', `GPS ${20 + Math.floor(h * 60)} m from address`, '2 call attempts to merchant']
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
    seed.push(
      fill({
        id: `PK${4100 + i * 2 + j}`, mer: MER[Math.floor(h01(k + j + 'm') * MER.length)], stn: k,
        addr: `${['Unit', 'Shop', 'Plot'][j]} ${10 + Math.floor(h * 80)}, ${STATIONS[k].area}`,
        slot: PKSLOTS[Math.floor(h * 3)], pk: n, got: st === 'Picked' ? n : 0, st,
        r: st === 'Requested' ? '' : RIDERS[k][j], t: day0() + (8 + j * 3) * 3600e3,
        ho: st === 'Picked' && h < 0.75 ? day0() + 15 * 3600e3 : 0, why: st === 'Failed' ? 'Merchant not ready' : '',
      }),
    )
  })
})

// Extra approved requests at two stations so bulk consolidation has something to combine.
;[['BLR-KRM', 'Urban Pantry'], ['BLR-KRM', 'Indigo Threads'], ['BOM-ADH', 'Lumen Optics'], ['BOM-ADH', 'Kaveri Retail']].forEach(([k, m], i) =>
  seed.push(fill({ id: `PK${4180 + i}`, mer: m, stn: k, addr: `Shop ${21 + i * 7}, ${STATIONS[k].area}`, slot: PKSLOTS[i % 3], pk: 4 + i * 3, got: 0, st: 'Requested', r: '', t: day0() + 9 * 3600e3, ho: 0, why: '', ap: true })),
)

export const PICKUPS = seed
export const SCHEDULES = MER.slice(0, 5).map((m, i) => {
  const stn = Object.keys(STATIONS)[i * 2]
  const r = RIDERS[stn][(i + 1) % RIDERS[stn].length]
  return { id: `PS${i + 1}`, mer: m, stn, days: [1, 1, 1, 1, 1, i % 2, 0], slot: ['10:00–12:00', '14:00–16:00'][i % 2], pk: 5 + i * 3, on: 1, r, v: riderVehicle(r)?.id ?? '', res: 0 }
})
export const BULK_RUNS = []
export const MERCHANT = { hold: {}, notified: {} }

export const addPickup = (p) => {
  const x = fill({ got: 0, st: 'Requested', r: '', t: Date.now(), ho: 0, why: '', ...p })
  PICKUPS.push(x)
  return x
}
export const nextPkId = (base) => `PK${base + PICKUPS.length}`

export const pkEnd = (p) => {
  const m = String(p.win || '').match(/–(\d\d):(\d\d)/)
  return (p.date || day0()) + (m ? +m[1] + m[2] / 60 : 20) * 3600e3
}
export const pkStat = (p) => (p.st === 'Picked' ? 'Completed' : p.st === 'Failed' || (p.st === 'Assigned' && pkEnd(p) < Date.now()) ? 'Missed' : p.st === 'Assigned' ? 'Assigned' : 'Pending')
export const PK_TONE = { Pending: 'y', Assigned: 'b', Completed: 'g', Missed: 'r' }
export const crewLoad = (r, k) => PICKUPS.filter((p) => p.stn === k && p.r === r && p.st === 'Assigned').length
export const vNeed = (wt) => (wt <= 20 ? 'Two-wheeler' : wt <= 500 ? 'Electric cargo loader' : wt <= 600 ? 'Cargo three-wheeler' : wt <= 1200 ? 'Mini-truck' : '8–14 ft truck')
