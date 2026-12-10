// Hub data: bags/manifests (MF) and the trips that carry them, derived from the sample orders,
// plus hub master, discrepancies and per-hub session state. Imported once by useNetwork().
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, NETWORK, VCAP, hubDist } from './network.js'

const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
const NOW = Date.now()
const HOUR = 3600e3
const DRIVERS = ['Baldev Singh', 'Murugan S', 'Rajesh Yadav', 'Sukhwinder Gill', 'Anil Pawar', 'Venkatesh R', 'Shaikh Javed', 'Ramesh Bhat']
const PLATE = { BLR: 'KA', BOM: 'MH', DEL: 'HR', HYD: 'TS', MAA: 'TN', CCU: 'WB', NAG: 'MH' }

export const MFS = []
export const DISC = []
export const SCAN = {} // 'i'+mfId → inbound session, 'o'+tripId → outbound session
export const UNL = {} // tripId → { dock, c: { mfId: condition }, done }
export const HOVX = {} // tripId → handover extras
export const ARRLOG = []
export const SEQ = { mf: 3100, trip: 1200, disc: 700, seal: 400000 } // trip: clear of network.js (881+) and Delivery Management (UI_STATE.seq.trip 951+)

/* ---------- hub identity ---------- */
export const HCAT = { fc: 'Fulfilment and sort centre', gw: 'Gateway hub', ds: 'Delivery station' }
export const BUS6 = [['biz', 'Delivez Biz'], ['exp', 'Delivez Express'], ['one', 'Delivez One'], ['now', 'Delivez Now'], ['ful', 'Delivez Fulfilment'], ['spc', 'Delivez Specialised']]
export const BRULE = {
  biz: 'Pallets and cartons on the B2B dock, appointment slots, GRN on receipt, e-way bill check',
  exp: 'Sorted by PIN code to station chutes, standard bags, COD flagged for cash reconciliation',
  one: 'Sender ID checked at receiving, single-piece parcels consolidated into D2C bags',
  now: 'Bypasses sorting and line-haul; picked from the express rack and dispatched within 30 minutes',
  ful: 'Stock transfers kept sealed end to end, delivery challan and e-way bill verified at both docks',
  spc: 'Secure zone for high-value, cold-chain room for temperature-controlled, chain of custody on every move',
}
export const hubKind = (k) => (FCS[k] ? 'fc' : HUBS[k] ? 'gw' : 'ds')
export const hubName = (k) => (FCS[k] ? FCS[k].name : HUBS[k] ? HUBS[k].name : STATIONS[k]?.name ?? k)
export const hubCity = (k) => (FCS[k] ? FCS[k].city : HUBS[k] ? k : STATIONS[k]?.city)
export const allHubs = () => [...Object.keys(FCS), ...Object.keys(HUBS), ...Object.keys(STATIONS)]
export const HMASTER = Object.fromEntries(
  allHubs().map((k) => {
    const kd = hubKind(k)
    const h = h01(k + 'hm')
    return [k, {
      code: `DLZ-${k.replace(/-/g, '')}${kd === 'gw' ? '-GW' : ''}`, cat: HCAT[kd], hours: kd === 'ds' ? '06:00–23:00' : '24 × 7',
      biz: kd === 'ds' ? ['biz', 'exp', 'one', 'now', 'spc'] : ['biz', 'exp', 'one', 'now', 'ful', 'spc'],
      area: kd === 'fc' ? Math.round(60 + h * 60) * 1000 : kd === 'gw' ? Math.round(30 + h * 40) * 1000 : Math.round(4 + h * 6) * 1000,
      docks: kd === 'ds' ? 2 : kd === 'gw' ? 10 : 6, cold: kd !== 'ds' || h < 0.4, secure: kd !== 'ds' || h < 0.6, st: 'Active',
    }]
  }),
)

/* ---------- shipment helpers ---------- */
export const fo = (id) => (id ? NETWORK.orders.find((o) => o.id === id || o.awb === id) : undefined)
export const gm = (id) => MFS.find((m) => m.id === id)
export const gt = (id) => NETWORK.trips.find((t) => t.id === id)
export const pkgs = (o) => (o.pcs > 1 ? Array.from({ length: o.pcs }, (_, k) => `${o.awb}-${String(k + 1).padStart(3, '0')}`) : [o.awb])
export const zoneOf = (o) => o.zone || `STG-${String.fromCharCode(65 + Math.floor(h01(o.id + 'z') * 6))}${1 + Math.floor(h01(o.id + 'zz') * 8)}`
export const bagOf = (m) => `BG${m.id.slice(2)}`
export const crewId = (t) => `DRV-${1001 + Math.max(0, DRIVERS.indexOf(t.drv))}`
export const sortCode = (o) => `${STATIONS[o.stn].city} · ${o.stn.split('-')[1]} · B${String((+o.pin.slice(-2) % 12) + 1).padStart(2, '0')}`
export const bayOf = (o) => sortCode(o).split('· ')[2]
export const mfDest = (o) => (FCS[o.fc].city === STATIONS[o.stn].city ? o.stn : STATIONS[o.stn].city)
export const dest = (k) => (STATIONS[k] ? `${STATIONS[k].name}, ${STATIONS[k].city}` : HUBS[k] ? HUBS[k].name : FCS[k]?.name ?? k)
export const isHL = (o) => o.ch !== 'B2B' && FCS[o.fc].city === STATIONS[o.stn].city && ['Same day', 'Express', 'Scheduled slot'].includes(o.opt)
export const tripOrders = (t) => (t.mfs?.length ? t.mfs.flatMap((id) => gm(id)?.ids ?? []) : NETWORK.orders.filter((o) => o.trip === t.id).map((o) => o.id)).map(fo).filter(Boolean)
export const tripWt = (t) => +tripOrders(t).reduce((a, o) => a + o.wt, 0).toFixed(1)
export const loadOk = (t) => tripWt(t) <= (VCAP[t.vt] || 5000)
export const bagSt = (m) => (m.rec ? 'Reconciled' : m.st === 'Closed' ? (m.trip ? 'Loaded' : 'Sealed') : m.st)
const ev = (o, s, loc, note, t = Date.now()) => o.ev.push({ t, s, loc, note })

/* ---------- create bags & trips ---------- */
export function newBag(fc, to, os, st = 'Closed', t = Date.now()) {
  const m = { id: `MF${++SEQ.mf}`, fc, to, direct: !!STATIONS[to], ids: os.map((o) => o.id), seal: `BS${++SEQ.seal + 500000}`, t, st, trip: '', wt: +os.reduce((a, o) => a + o.wt, 0).toFixed(1) }
  MFS.push(m)
  os.forEach((o) => (o.mf = m.id))
  return m
}
// Bag ready (RTD) shipments by origin FC and next destination; RTD → MAN.
export function createManifests(orders) {
  const g = {}
  orders.filter((o) => o.st === 'RTD').forEach((o) => (g[`${o.fc}>${mfDest(o)}`] ??= []).push(o))
  return Object.values(g).map((os) => {
    const m = newBag(os[0].fc, mfDest(os[0]), os)
    os.forEach((o) => {
      o.st = 'MAN'
      ev(o, 'MAN', FCS[o.fc].name, `Bagged in ${bagOf(m)} (seal ${m.seal}) for ${dest(m.to)}`)
    })
    return m
  })
}
export function newTrip(bags, st, extra = {}) {
  const m0 = bags[0]
  const from = FCS[m0.fc]?.city ?? m0.fc
  const feeder = !!STATIONS[m0.to]
  const hrs = feeder ? 1.5 : +(2 + hubDist(from, m0.to) * 0.045).toFixed(1)
  const vt = feeder ? 'Bolero Pickup' : ['24 ft', '20 ft', '32 ft MXL'][SEQ.trip % 3]
  const t = {
    id: `${feeder ? 'FD' : 'LH'}${++SEQ.trip}`, kind: feeder ? 'Feeder' : 'Line-haul', fc: m0.fc, from, to: m0.to, vt,
    veh: `${PLATE[from]} ${String(10 + (SEQ.trip % 40)).padStart(2, '0')} ${['AB', 'GT', 'HM', 'KL'][SEQ.trip % 4]} ${1000 + ((SEQ.trip * 37) % 9000)}`,
    drv: DRIVERS[SEQ.trip % DRIVERS.length], hrs, st, seal: `TS${2255000 + SEQ.trip}`, sealOk: st === 'Arrived' ? true : null,
    mfs: bags.map((m) => m.id), bags: bags.length, ...extra,
  }
  const os = bags.flatMap((m) => m.ids).map(fo)
  t.shp = os.length
  t.wt = Math.round(os.reduce((a, o) => a + o.wt, 0))
  bags.forEach((m) => (m.trip = t.id))
  os.forEach((o) => (o.trip = t.id))
  NETWORK.trips.push(t)
  return t
}

/* ---------- derive bags and trips from the seed orders (runs once) ---------- */
function derive() {
  const chunk = (L, n) => Array.from({ length: Math.ceil(L.length / n) }, (_, i) => L.slice(i * n, i * n + n))
  const groups = (st, keyFn) => {
    const g = {}
    NETWORK.orders.filter((o) => o.st === st && o.awb).forEach((o) => (g[keyFn(o)] ??= []).push(o))
    return Object.values(g)
  }
  // MAN: sealed bags at the FC; the first few lanes get a planned trip.
  let planned = 0
  groups('MAN', (o) => `${o.fc}>${mfDest(o)}`).forEach((os) => {
    const bags = chunk(os, 6).map((L) => newBag(L[0].fc, mfDest(L[0]), L, 'Closed', L[0].ev.at(-1).t))
    if (planned < 3) {
      planned++
      newTrip(bags, 'Planned', { etd: NOW + (40 + planned * 50) * 60e3, eta: NOW + (40 + planned * 50) * 60e3 + 6 * HOUR })
    }
  })
  // LH: bags in transit on departed trips.
  groups('LH', (o) => `${o.fc}>${mfDest(o)}`).forEach((os) => {
    const bags = chunk(os, 6).map((L) => newBag(L[0].fc, mfDest(L[0]), L, 'In transit', L[0].ev.at(-1).t))
    const dep = Math.min(...os.map((o) => o.ev.at(-1).t))
    const t = newTrip(bags, 'Departed', { dep, etd: dep })
    t.eta = dep + t.hrs * HOUR
  })
  // INB: same-city shipments arrived on a feeder at the station; cross-city ones on line-haul at the gateway.
  groups('INB', (o) => `${o.fc}>${mfDest(o)}>${o.stn}`).forEach((os) => {
    const bags = chunk(os, 6).map((L) => newBag(L[0].fc, mfDest(L[0]), L, 'Received', L[0].ev.at(-2)?.t ?? NOW))
    const arr = Math.max(...os.map((o) => o.ev.at(-1).t))
    const t = newTrip(bags, 'Arrived', { arr })
    t.dep = t.etd = arr - t.hrs * HOUR
    t.eta = arr
  })
  // Discrepancy seed
  const L = NETWORK.orders.filter((o) => ['INB', 'DS', 'RTD', 'MAN'].includes(o.st)).slice(-160)
  ;[['Missing', 0.03], ['Extra', 0.015], ['Damaged', 0.03], ['Misrouted', 0.02]].forEach(([ty, p]) =>
    L.forEach((o) => {
      if (h01(o.id + ty) < p)
        DISC.push({
          id: `HD${++SEQ.disc}`, ty, hub: ['RTD', 'MAN'].includes(o.st) ? o.fc : o.stn, o: o.id, awb: o.awb, t: o.ev.at(-1).t + 18e5,
          src: ty === 'Misrouted' ? 'Inbound scan' : ty === 'Extra' ? 'Bag scan, not on manifest' : ty === 'Damaged' ? 'Unloading' : 'Manifest reconciliation', st: 'Open', note: '',
        })
    }),
  )
}
derive()

// extra: { code } the raw barcode scanned, { trip } the trip a seal mismatch belongs to.
export function addDisc(ty, hub, o, src, extra = {}) {
  const d = { id: `HD${++SEQ.disc}`, ty, hub, o: o?.id ?? '', awb: o?.awb ?? extra.code ?? '', t: Date.now(), src, st: 'Open', note: '', ...extra }
  DISC.push(d)
  return d
}
