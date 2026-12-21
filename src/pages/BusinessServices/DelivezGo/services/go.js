// Delivez Go: on-demand and scheduled goods transport with employee drivers. Bookings move through
// allocation, pickup, loading, transit and drop; waiting, distance and loading charges need approval
// before the trip is closed.
import { FLEET } from '@/data/fleet.js'
import { permOf } from '@/config/permissions.js'
import { RIDERS } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { attOf, crew, licOk, rLoad } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { DRVS } from '@/pages/OrderToDelivery/ResourceAssignment/services/resource.js'
import { clsOf } from '@/pages/WorkforceFleet/FleetManagement/services/fleet.js'

const now = () => Date.now()
const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
const pk = (a, s) => a[Math.floor(h01(s) * a.length)]
const ymd = (t) => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 10)

// [code, name, payload kg, volume m³, tier]
export const GOVC = [['2W', 'Two-wheeler', 20, 0.1, 1], ['ECL', 'Electric loader', 500, 3, 2], ['C3W', 'Cargo three-wheeler', 600, 3.5, 2], ['MINI', 'Mini-truck (7 ft)', 750, 6, 3], ['T14', '14 ft truck', 2000, 18, 4], ['T17', '17 ft truck', 3000, 26, 4], ['T20', '20 ft truck', 4000, 32, 4]]
export const GOST = ['Requested', 'Allocated', 'At pickup', 'Loading', 'In transit', 'At drop', 'Delivered', 'Closed']
export const TYPES = ['Single-stop', 'Multi-stop', 'Round trip']
export const goVc = (k) => GOVC.find((v) => v[0] === k)
export const rate = (vc) => (goVc(vc)[4] >= 3 ? 28 : 12)
export const baseFare = (b) => Math.round(goVc(b.vc)[4] * 90 + b.km * rate(b.vc))
export const DEMO_OTP = '1234'
export const MAX_KM = 1000
export const GO_UI = { b: '', f: null }
export const newForm = () => ({ mode: 'Instant', vc: 'C3W', pu: '', drops: '', kg: 200, ty: 'Single-stop', cust: '' })

const TRUCK_DRIVERS = () => DRVS().map((d) => d.n)
const P = ['Peenya Industrial Area', 'Hebbal', 'Electronic City Phase 1', 'Yeshwanthpur APMC', 'Bommasandra', 'KR Market']
const D = ['Whitefield', 'Koramangala', 'JP Nagar', 'Marathahalli', 'Hosur Road', 'Rajajinagar', 'Sarjapur Road']
const RIDERS_BLR = () => crew().filter((c) => c.r === 'Rider' && c.stn.startsWith('BLR'))
const RN = Object.values(RIDERS).flat() // the artifact's network-wide rider name list

export const GOB = Array.from({ length: 9 }, (_, i) => {
  const vc = GOVC[[0, 1, 2, 3, 4, 2, 5, 6, 3][i]]
  const st = [0, 0, 1, 2, 3, 4, 5, 6, 7][i]
  const h = h01(`gob${i}`)
  const t0 = now() - (st ? st * 25 : 5) * 6e4 - h * 60 * 6e4
  const ty = TYPES[i % 3]
  const drops = ty === 'Multi-stop' ? [pk(D, `${i}a`), pk(D, `${i}b`)] : [pk(D, `${i}a`)]
  return {
    id: `GB${2101 + i}`, mode: i % 3 === 2 ? 'Scheduled' : 'Instant', at: i % 3 === 2 ? now() + (2 + i) * 36e5 : t0, vc: vc[0], pu: pk(P, `${i}p`), drops, ty,
    kg: Math.round(vc[2] * (0.3 + h * 0.6)), cust: pk(['Sri Balaji Traders', 'Mahalakshmi Steels', 'Green Leaf Organics', 'Udupi Caterers', 'Prestige Interiors'], `${i}c`), km: Math.round(6 + h * 28), st: GOST[st],
    drv: st ? (vc[4] >= 3 ? pk(TRUCK_DRIVERS(), `${i}d`) : pk(RN, `${i}d`)) : '',
    veh: st ? `KA ${10 + Math.floor(h * 60)} ${vc[0] === 'ECL' ? 'EV' : 'GT'} ${1000 + Math.floor(h * 8999)}` : '',
    tm: { arr: st >= 2 ? t0 + 12 * 6e4 : 0, ls: st >= 3 ? t0 + (20 + h * 30) * 6e4 : 0, le: st >= 4 ? t0 + (55 + h * 30) * 6e4 : 0, da: st >= 5 ? t0 + (90 + h * 20) * 6e4 : 0, ue: st >= 6 ? t0 + (110 + h * 40) * 6e4 : 0 },
    // The artifact's name pick hashes a number, so every closed booking shows the same receiver.
    ver: { p: st >= 4, c: st >= 4, d: st >= 6 }, chg: [], kmF: st >= 7 ? Math.round(6 + h * 28 + h * 5) : 0, pod: st >= 6 ? 'OTP verified · Store manager' : '',
  }
})
export function goSel() {
  let b = GOB.find((x) => x.id === GO_UI.b)
  if (!b) {
    b = GOB.find((x) => x.st !== 'Closed') ?? GOB[0]
    GO_UI.b = b.id
  }
  return b
}
export const stTone = (st) => (st === 'Closed' ? 'g' : st === 'Requested' ? 'y' : 'b')
export const stops = (b) => [b.pu, ...b.drops, ...(b.ty === 'Round trip' ? [b.pu] : [])]
// Booking summary route: pickup → drops, plus "→ back" on a round trip (artifact goSum).
export const routeOf = (b) => `${b.pu} → ${b.drops.join(' → ')}${b.ty === 'Round trip' ? ' → back' : ''}`
export const onTrip = (b) => ['At pickup', 'Loading', 'In transit', 'At drop'].includes(b.st)

/* ---------- drivers ---------- */
const active = (b) => !['Delivered', 'Closed'].includes(b.st)
export function drivers(b) {
  const truck = goVc(b.vc)[4] >= 3
  const L = truck
    ? TRUCK_DRIVERS().map((n) => ({ n, lic: 'Transport (LMV/HMV)', off: h01(n + ymd(now())) < 0.12, busy: GOB.some((x) => x !== b && x.drv === n && active(x)), stn: '' }))
    : RIDERS_BLR().map((c) => ({ n: c.n, lic: 'MCWG / LMV', off: ['Absent', 'On leave'].includes(attOf(c)), busy: GOB.some((x) => x !== b && x.drv === c.n && active(x)) || rLoad(c.n, c.stn) > 0, stn: c.stn }))
  return L.map((d) => ({ ...d, km: +(1 + h01(d.n + b.id) * 9).toFixed(1), ok: !d.busy && !d.off && licOk(d.n) })).sort((a, c) => c.ok - a.ok || a.km - c.km)
}

/* ---------- vehicles available now ---------- */
// Active vehicles of the category in the DMS fleet; 17 and 20 ft both count the large-truck class.
export const availNow = (k) => FLEET.filter((f) => (k === 'T17' || k === 'T20' ? clsOf(f) === 'T32' : clsOf(f) === k) && f.st === 'Active').length

/* ---------- waiting ---------- */
export function goWait(b) {
  const lw = b.tm.ls && b.tm.arr ? Math.max(0, (b.tm.ls - b.tm.arr) / 6e4 - 30) : 0
  const uw = b.tm.ue && b.tm.da ? Math.max(0, (b.tm.ue - b.tm.da) / 6e4 - 45) : 0
  return { lw: Math.round(lw), uw: Math.round(uw), amt: Math.round((lw + uw) * (goVc(b.vc)[4] >= 3 ? 4 : 2)) }
}

/* ---------- actions ---------- */
const done = (r = {}) => {
  bump()
  return r
}
export const go = {
  create(f) {
    const drops = f.drops.split(',').map((x) => x.trim()).filter(Boolean)
    if (!f.cust.trim() || !f.pu.trim() || !drops.length) return { err: 'Customer, pickup and at least one drop are needed' }
    if (+f.kg > goVc(f.vc)[2]) return { err: 'Payload is over the vehicle limit' }
    const id = `GB${2101 + GOB.length}`
    GOB.push({ id, mode: f.mode, at: f.mode === 'Scheduled' ? now() + 3 * 36e5 : now(), vc: f.vc, pu: f.pu.trim(), drops, ty: f.ty, kg: +f.kg, cust: f.cust.trim(), km: Math.round(5 + Math.random() * 25), st: 'Requested', drv: '', veh: '', tm: { arr: 0, ls: 0, le: 0, da: 0, ue: 0 }, ver: { p: false, c: false, d: false }, chg: [], kmF: 0, pod: '' })
    GO_UI.b = id
    GO_UI.f = null
    return done({ msg: `${id} created; allocate a driver`, id })
  },
  alloc(b, d) {
    b.drv = d
    b.veh = `KA ${10 + Math.floor(Math.random() * 60)} ${b.vc === 'ECL' ? 'EV' : 'GT'} ${1000 + Math.floor(Math.random() * 8999)}`
    b.st = 'Allocated'
    return done({ msg: `${b.id} allocated to ${d}` })
  },
  category(b, k) {
    if (b.st !== 'Requested') return { err: 'Switch the category only before allocation' }
    if (b.kg > goVc(k)[2]) return { err: 'Payload is over the vehicle limit' }
    b.vc = k
    return done()
  },
  next(b) {
    const i = GOST.indexOf(b.st)
    const k = { Allocated: 'arr', 'At pickup': 'ls', Loading: 'le', 'In transit': 'da', 'At drop': 'ue' }[b.st]
    if (b.st === 'Loading' && !b.ver.c) return { err: 'Confirm cargo handover in Trip verification first' }
    if (b.st === 'At drop' && !b.ver.d) return { err: 'Confirm delivery in Trip verification first' }
    if (k) b.tm[k] = now()
    b.st = GOST[i + 1]
    if (b.st === 'Delivered') b.pod ||= 'Receiver OTP verified'
    return done()
  },
  waitCharge(b) {
    const w = goWait(b)
    b.chg.push({ k: 'Waiting', d: `${w.lw + w.uw} min beyond free time`, amt: w.amt, st: 'Pending' })
    return done({ msg: 'Waiting charge raised for approval' })
  },
  // Any role that can edit Delivez Go may decide; view-only roles are ignored without a message (artifact goChg).
  decide(b, i, v, user) {
    if (permOf(user.role, 'delivez-go') !== 'edit') return {}
    Object.assign(b.chg[i], { st: v, by: user.name })
    return done()
  },
  // Opening Additional charges raises the distance charge for any trip that ran past its quote.
  syncDistance() {
    GOB.forEach((b) => {
      if (b.kmF > b.km && !b.chg.some((c) => c.k === 'Distance')) b.chg.push({ k: 'Distance', d: `${+(b.kmF - b.km).toFixed(1)} km beyond the quoted ${b.km} km`, amt: Math.round((b.kmF - b.km) * rate(b.vc)), st: 'Pending' })
    })
  },
  loadCharge(b, n) {
    n = Math.max(1, +n || 1)
    b.chg.push({ k: 'Loading', d: `${n} helper-hours`, amt: n * 250, st: 'Pending' })
    return done({ msg: 'Loading charge added for approval' })
  },
  verify(b, k, otp) {
    if (k !== 'c' && otp !== DEMO_OTP) return { err: 'OTP does not match' }
    b.ver[k] = true
    if (k === 'd') b.pod = 'Receiver OTP verified'
    return done({ msg: 'Verified' })
  },
  close(b, kf) {
    kf = +(+kf).toFixed(1)
    if (!kf) return { err: 'Enter the final distance' }
    if (kf < 0) return { err: 'Final distance must be more than 0 km' }
    if (kf > MAX_KM) return { err: `Final distance cannot be more than ${MAX_KM} km` }
    b.kmF = kf
    if (kf > b.km && !b.chg.some((c) => c.k === 'Distance')) {
      const x = +(kf - b.km).toFixed(1)
      b.chg.push({ k: 'Distance', d: `${x} km beyond the quoted ${b.km} km`, amt: Math.round(x * rate(b.vc)), st: 'Pending' })
      return done({ err: 'Extra distance found: approve the distance charge, then close', redirect: true })
    }
    b.st = 'Closed'
    return done({ msg: `${b.id} closed` })
  },
}
export const pending = (b) => b.chg.filter((c) => c.st === 'Pending')
export const approved = (b) => b.chg.filter((c) => c.st === 'Approved')
