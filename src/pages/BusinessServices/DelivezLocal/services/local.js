// Delivez Local: B2B merchant logistics. Pickups from merchants, consolidation by delivery area,
// buyer appointments, handover checks and per-merchant reconciliation.
import { MER } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { VLS } from '@/pages/OrderToDelivery/TransportManagement/services/transport.js'

const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
const pk = (a, s) => a[Math.floor(h01(s) * a.length)]

export const B2BC = ['Kaveri Retail · Store 214', 'Nilgiri Electronics', 'Sahyadri Pharma DC', 'Trailhead Sports', 'Lumen Optics Hub', 'Banyan Home Store', 'Indus Wholesale Mart']
export const SLOTS = ['09:30', '11:30', '14:00', '16:30']
export const LMB = { Delivered: 'g', Refused: 'r', 'Out for delivery': 'b', 'Awaiting pickup': 'n' }
const A2 = ['Peenya', 'Jayanagar', 'Koramangala', 'Malleshwaram', 'HSR Layout']
const ST0 = ['Awaiting pickup', 'Awaiting pickup', 'Ready for pickup', 'Picked', 'Picked', 'Consolidated', 'Out for delivery', 'Delivered', 'Delivered', 'Refused', 'Ready for pickup', 'Picked']

export const LMS = ST0.map((st, i) => {
  const h = h01(`lm${i}`)
  return {
    id: `LM${4401 + i}`, mer: MER[i % MER.length], br: pk(A2, `${i}b`), buyer: pk(B2BC, `${i}y`), ord: `PO-${55000 + Math.floor(h * 9999)}`, inv: `INV/LCL/${12000 + Math.floor(h * 8999)}`,
    pk: Math.round(2 + h * 14), kg: Math.round(10 + h * 240), area: pk(['Whitefield', 'Electronic City', 'Yeshwanthpur', 'Hebbal'], `${i}a`), hrs: pk(['09:00–18:00', '10:00–19:00', '08:00–14:00'], `${i}h`),
    appt: st === 'Out for delivery' || i % 4 === 0 ? '11:30' : '', st, rdy: st !== 'Awaiting pickup', hov: st === 'Delivered' ? { inv: 1, cnt: 1, who: 'Stores manager' } : null, fin: st === 'Delivered' ? `SET-${7700 + i}` : '',
  }
})
export const getL = (id) => LMS.find((x) => x.id === id)

// Buyer opening hours as numbers, e.g. '09:00–18:00' → [9, 18].
export const hrsOf = (x) => x.hrs.split('–').map((t) => +t.slice(0, 2) + +t.slice(3) / 60)
export const slotOk = (x, s) => {
  const [a, b] = hrsOf(x)
  const v = +s.slice(0, 2) + +s.slice(3) / 60
  return v >= a && v < b
}
export const vehFor = (kg) => VLS.find((v) => v[0] !== 'Two-wheeler' && v[2] >= kg * 1.1)

export function bulkGroups() {
  const g = {}
  LMS.filter((x) => x.st === 'Picked').forEach((x) => (g[x.area] ??= []).push(x))
  return Object.entries(g).map(([area, L]) => {
    const kg = L.reduce((a, x) => a + x.kg, 0)
    return { area, L, kg, pk: L.reduce((a, x) => a + x.pk, 0), v: vehFor(kg) }
  })
}
export function collectionRoutes() {
  const g = {}
  LMS.filter((x) => ['Awaiting pickup', 'Ready for pickup'].includes(x.st)).forEach((x) => (g[x.br] ??= []).push(x))
  return Object.entries(g).map(([br, L], i) => {
    const S = L.slice().sort((a, b) => b.rdy - a.rdy) // packing merchants visited last
    return { id: `CR-${br.slice(0, 3).toUpperCase()}${i + 1}`, br, L: S, pk: L.reduce((a, x) => a + x.pk, 0), km: +(3 + L.length * 1.8).toFixed(1) }
  })
}
export function recon() {
  return MER.map((m) => {
    const L = LMS.filter((x) => x.mer === m)
    const D = L.filter((x) => x.st === 'Delivered')
    return { m, n: L.length, d: D.length, r: L.filter((x) => x.st === 'Refused').length, o: L.filter((x) => !['Delivered', 'Refused'].includes(x.st)).length, fin: D.map((x) => x.fin) }
  }).filter((x) => x.n)
}

/* ---------- actions ---------- */
const done = (r = {}) => {
  bump()
  return r
}
export const lm = {
  ready(x) {
    x.rdy = true
    x.st = 'Ready for pickup'
    return done({ msg: `${x.id} packed and ready for pickup` })
  },
  pick(x) {
    x.st = 'Picked'
    return done({ msg: `${x.id} picked from ${x.mer}` })
  },
  consolidate(g) {
    if (!g.v) return { err: `${g.kg} kg is more than the largest vehicle; split the load first` }
    g.L.forEach((x) => (x.st = 'Consolidated'))
    return done({ msg: `Consolidated for ${g.area} on ${/^[AEIOU]/.test(g.v[0]) ? "an" : "a"} ${g.v[0]}` })
  },
  appt(x, s) {
    x.appt = s
    return done()
  },
  out(x) {
    x.st = 'Out for delivery'
    return done({ msg: `${x.id} out for delivery · ${x.appt}` })
  },
  deliver(x, h) {
    if (!h?.inv || !h?.cnt || !h?.who?.trim()) return { err: 'Check the invoice, count the packages and name the recipient' }
    x.st = 'Delivered'
    x.hov = { ...h, who: h.who.trim() }
    x.fin = `SET-${7700 + LMS.indexOf(x)}`
    return done({ msg: `${x.id} delivered to ${x.hov.who}` })
  },
  refuse(x) {
    x.st = 'Refused'
    return done({ err: 'Recorded as refused; return to merchant' })
  },
}
