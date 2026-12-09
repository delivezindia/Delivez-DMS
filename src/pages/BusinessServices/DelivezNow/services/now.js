// Delivez Now: quick-commerce orders from local merchants (food, grocery, pharmacy, stores) delivered
// straight to the customer. Merchant preparation, rider dispatch, batching, verification and failures.
import { RIDERS } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { dkm } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { attOf, crew, rLoad } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'

const now = () => Date.now()
const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000

// [name, area, category, base prep minutes]
export const NOWM = [['Meghana Foods', 'Koramangala 5th Block', 'Food', 18], ['FreshMart', 'HSR Layout Sector 2', 'Grocery', 10], ['Apollo Pharmacy', 'Indiranagar 100 Ft Rd', 'Pharmacy', 6], ['Chai Point', 'Koramangala 1st Block', 'Food', 8], ['More Supermarket', 'BTM 2nd Stage', 'Grocery', 12], ['Wellness Forever', 'Koramangala 6th Block', 'Pharmacy', 5], ['Petals Flower Corner', 'Jayanagar 4th Block', 'Local store', 15]]
export const CATS = ['Food', 'Grocery', 'Pharmacy', 'Local store']
export const NOWV = { Food: 'Delivery OTP', Grocery: 'Handover or approved safe drop with photo', Pharmacy: 'Delivery OTP and prescription check', 'Local store': 'Handover to customer' }
export const NOWF = { Food: 'No re-attempt: return to restaurant or discard per merchant policy; customer refunded', Grocery: 'One re-attempt within 2 hours, then return chilled items first', Pharmacy: 'Return to the same pharmacy; never leave with neighbours', 'Local store': 'Re-attempt next slot or return to store' }
export const RECOVERY = ['Notify customer of new ETA', 'Release rider to another order', 'Cancel and refund']
export const DEMO_OTP = '4826'
export const STT = { Accepted: 'n', Preparing: 'y', Ready: 'g', Delayed: 'r', Picked: 'b', Delivered: 'g', Failed: 'r' }
export const NOW_UI = { f: 'All', o: '' }

const C = ['Ananya', 'Rahul', 'Meera', 'Karthik', 'Sneha', 'Imran', 'Divya', 'Rohit', 'Pooja', 'Vikram', 'Nisha', 'Arjun', 'Fatima', 'Sameer']
const ST0 = ['Accepted', 'Preparing', 'Preparing', 'Ready', 'Delayed', 'Picked', 'Picked', 'Delivered', 'Ready', 'Preparing', 'Delivered', 'Failed', 'Accepted', 'Ready']
export const NOWO = C.map((n, i) => {
  const m = i % NOWM.length
  const h = h01(`now${i}`)
  const st = ST0[i]
  return {
    id: `NW${8801 + i}`, m, cust: n, loc: [Math.cos(h * 6.28) * (1 + h * 3), Math.sin(h * 6.28) * (1 + h * 3)], items: Math.round(1 + h * 5), val: Math.round(180 + h * 1400),
    t: now() - Math.round(3 + h * 38) * 6e4, prep: NOWM[m][3] + Math.round(h * 6), st, rider: ['Picked', 'Delivered', 'Failed'].includes(st) ? RIDERS['BLR-KRM'][i % 3] : '', batch: '',
    ver: st === 'Delivered' ? NOWV[NOWM[m][2]] : '', fail: st === 'Failed' ? { why: 'Customer not reachable', calls: 2 } : null, mwait: st === 'Delayed' ? Math.round(8 + h * 14) : 0,
  }
})
export const nowM = (o) => NOWM[o.m]
export const cat = (o) => nowM(o)[2]
export const nowDue = (o) => o.t + (cat(o) === 'Food' ? 35 : cat(o) === 'Pharmacy' ? 30 : 45) * 6e4
export const nowRdy = (o) => o.t + o.prep * 6e4
export const isOpen = (o) => !['Delivered', 'Failed'].includes(o.st)
export const getO = (id) => NOWO.find((o) => o.id === id)
export const mPos = (o) => [Math.cos(o.m) * 1.5, Math.sin(o.m) * 1.5]

/* ---------- riders ---------- */
export const nowRiders = () =>
  ['BLR-KRM', 'BLR-WFD'].flatMap((k) =>
    RIDERS[k].map((r) => ({ r, k, pos: [Math.cos(h01(`${r}p`) * 6.28) * 3, Math.sin(h01(`${r}p`) * 6.28) * 3], load: NOWO.filter((o) => o.rider === r && o.st === 'Picked').length + rLoad(r, k), c: crew().find((c) => c.n === r && c.stn === k) })),
  )
export function riderCands(o) {
  return nowRiders()
    .map((x) => {
      const off = x.c && ['Absent', 'On leave'].includes(attOf(x.c))
      return { ...x, km: dkm(x.pos, mPos(o)), off, full: x.load >= 3, ok: !off && x.load < 3 }
    })
    .sort((a, b) => b.ok - a.ok || a.km - b.km)
}

/* ---------- batching ---------- */
export function batchCands() {
  const g = {}
  NOWO.filter((o) => ['Ready', 'Preparing'].includes(o.st) && !o.batch).forEach((o) => (g[o.m] ??= []).push(o))
  return Object.values(g)
    .filter((L) => L.length >= 2)
    .map((L) => {
      const d = dkm(L[0].loc, L[1].loc)
      const slack = Math.min(...L.map((o) => Math.round((nowDue(o) - now()) / 6e4)))
      return { L, d, slack, ok: d <= 2 && slack >= 15 }
    })
}
export const batches = () => {
  const B = {}
  NOWO.filter((o) => o.batch).forEach((o) => (B[o.batch] ??= []).push(o.id))
  return B
}

/* ---------- actions ---------- */
const done = (r = {}) => {
  bump()
  return r
}
export const nw = {
  status(o, st) {
    o.st = st
    if (st === 'Delayed') o.mwait = o.rider ? 5 : 0
    // A rider already waiting at the merchant picks the order up as soon as it is ready.
    if (st === 'Ready' && o.rider) o.st = 'Picked'
    return done()
  },
  assign(o, r) {
    o.rider = r
    if (o.st === 'Ready') o.st = 'Picked'
    return done({ msg: `${o.id} assigned to ${r}${o.st === 'Picked' ? ' · picked up' : ' · waiting at the merchant'}` })
  },
  batch(L) {
    const b = `NB${31 + Object.keys(batches()).length}`
    L.forEach((o) => (o.batch = b))
    return done({ msg: `${b}: ${L.length} orders batched for one rider` })
  },
  recover(o, k) {
    o.rec = k
    if (/Cancel/.test(k)) {
      o.st = 'Failed'
      o.fail = { why: 'Cancelled after merchant delay', calls: 0, done: 'Refund issued to customer' }
    }
    if (/Release/.test(k)) o.rider = ''
    return done({ msg: k })
  },
  verify(o, k, otp) {
    if (k === 'otp' && otp !== DEMO_OTP) return { err: 'OTP does not match' }
    o.st = 'Delivered'
    o.ver = k === 'otp' ? 'OTP verified' : k === 'drop' ? 'Safe drop with photo' : 'Handed over'
    return done({ msg: `${o.id} delivered · ${o.ver}` })
  },
  fail(o) {
    o.st = 'Failed'
    o.fail = { why: 'Customer not reachable', calls: 2 }
    return done({ msg: `${o.id} marked failed` })
  },
  call(o) {
    o.fail.calls++
    return done({ msg: 'Calling customer through masked number' })
  },
  rule(o) {
    o.fail.done = NOWF[cat(o)].split(':')[0].split(',')[0]
    return done({ msg: `Applied: ${o.fail.done}` })
  },
}
