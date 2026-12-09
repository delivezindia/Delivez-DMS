// Delivez Move: household and office relocations through ten stages, from site survey to closure.
// Stage only moves forward; each stage screen records its own evidence.
import { RIDERS } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { crew } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { VLS } from '@/pages/OrderToDelivery/TransportManagement/services/transport.js'

const now = () => Date.now()
const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
const pk = (a, s) => a[Math.floor(h01(s) * a.length)]
const day0 = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime()

export { VLS }
export const MVST = [['survey', 'Site survey'], ['inv', 'Moving inventory'], ['pack', 'Packing planner'], ['labour', 'Labour planning'], ['veh', 'Vehicle planning'], ['load', 'Loading checklist'], ['transit', 'Transit'], ['unload', 'Unloading'], ['inst', 'Installation'], ['close', 'Relocation closure']]
export const MVSLUG = { survey: 'site-survey', inv: 'moving-inventory', pack: 'packing-planner', labour: 'labour-planning', veh: 'vehicle-planning', load: 'loading-checklist', transit: 'transit', unload: 'unloading', inst: 'installation', close: 'relocation-closure' }
export const mvPath = (k) => `/delivez-move/${MVSLUG[k]}`
export const MV_UI = { mv: '' }
export const SKILLS = ['Packing', 'Heavy lift', 'Carpentry', 'Electrical', 'Appliance handling']
export const EXC_TYPES = ['Delay', 'Damage in transit', 'Vehicle breakdown', 'Access issue at destination']
export const RN = Object.values(RIDERS).flat()
// Name plus crew ID: two supervisors can share a name, and the move must name exactly one of them.
export const SUPS = () => crew().filter((c) => c.r === 'Supervisor').slice(0, 8).map((c) => `${c.n} (${c.id})`)

const MVITEMS = [['Double bed', 1, '180×200×40', 60], ['Wardrobe (3 door)', 1, '150×60×210', 90], ['Sofa set', 1, '210×90×85', 75], ['Refrigerator', 1, '70×70×180', 70], ['Washing machine', 1, '60×60×85', 65], ['Dining table', 1, '150×90×75', 40], ['TV 55 inch', 1, '125×10×75', 18], ['Kitchen cartons', 8, '45×45×45', 12], ['Book cartons', 5, '40×30×30', 15], ['Clothes cartons', 6, '60×45×45', 10]]
const C = ['Ritika Sharma', 'Arjun Nair', 'Farah Khan', 'Vivek Menon']
const P = [['2 BHK apartment', 4, 1], ['3 BHK villa', 2, 0], ['1 BHK apartment', 7, 1], ['Office (20 desks)', 3, 1]]
const R = [['HSR Layout, Bengaluru', 'Whitefield, Bengaluru', 24], ['Koramangala, Bengaluru', 'Banjara Hills, Hyderabad', 570], ['Andheri, Mumbai', 'Powai, Mumbai', 14], ['Indiranagar, Bengaluru', 'Anna Nagar, Chennai', 345]]

export const MOVES = C.map((n, i) => {
  const items = MVITEMS.slice(0, 7 + i).map((x, k) => ({ id: `MI${i * 20 + k + 1}`, n: x[0], q: x[1], cond: 'Good', dims: x[2], kg: x[3], bc: i > 0 || k < 3 ? `MV-${5000 + i * 20 + k}` : '', ver: i > 1, ld: i > 2, rc: false, dc: '' }))
  return {
    id: `MV${301 + i}`, cust: n, from: R[i][0], to: R[i][1], km: R[i][2], date: day0() + (i - 1) * 864e5, stage: [0, 2, 6, 8][i],
    sv: { prop: P[i][0], fl: P[i][1], lift: !!P[i][2], acc: pk(['Parking 20 m from lift', 'Narrow lane, small truck only', 'Society permission needed', 'Ground floor access'], n), ph: i ? 4 : 1, st: i ? 'Approved' : 'Submitted' },
    items, mats: null, team: i ? `${pk(RN, n)} (packing lead)` : '',
    lab: { size: i ? 4 + i : 0, sk: i ? ['Packing', 'Heavy lift'] : [], sup: i ? pk(RN, `${n}s`) : '', st: i ? 'Assigned' : '' },
    veh: i > 1 ? { cat: '17 ft truck', id: `KA 51 TK ${3000 + i * 7}` } : null, lv: i > 2,
    tr: { cust: i > 1 ? [[day0() + (i - 1) * 864e5 + 6 * 36e5, `Loading verified · ${items.length} items · custody with supervisor`]] : [], exc: [] },
    inst: { svc: [['Bed assembly', i > 2], ['Wardrobe assembly', i > 2], ['TV wall mount', false], ['Appliance connection', false]], done: false },
    cl: { acc: '', st: 'Open', claims: [] },
  }
})
export const getMove = () => {
  const m = MOVES.find((x) => x.id === MV_UI.mv) ?? MOVES[0]
  MV_UI.mv = m.id
  return m
}
export const mvItem = (m, id) => m.items.find((x) => x.id === id)
export const mvVol = (m) => m.items.reduce((a, x) => a + x.q * x.dims.split('×').reduce((p, d) => p * (+d / 100 || 0), 1), 0)
export const mvKg = (m) => m.items.reduce((a, x) => a + x.q * x.kg, 0)
export const mvMats = (m) =>
  m.mats || [
    ['Cartons', m.items.filter((x) => /carton/i.test(x.n)).reduce((a, x) => a + x.q, 0) + 4, false],
    ['Bubble wrap (rolls)', Math.ceil(m.items.length / 3), false],
    ['Stretch film (rolls)', 2, false],
    ['Corner guards', m.items.filter((x) => !/carton/i.test(x.n)).length * 4, false],
    ['Wardrobe boxes', 2, false],
  ]
export const vehRec = (m) => VLS.find((v) => v[0] !== 'Two-wheeler' && v[2] >= mvKg(m) * 1.1 && v[3] >= mvVol(m) * 1.2)
export const heavy = (x) => /TV|Refrigerator|Washing|Wardrobe|Sofa/.test(x.n)
export const etaOf = (m) => m.date + (8 + m.km / 40) * 36e5
export const missing = (m) => m.items.filter((x) => !x.rc)
export const damaged = (m) => m.items.filter((x) => x.rc && x.dc === 'Damaged')
export const stageLabel = (m) => MVST[Math.min(9, m.stage)][1]

const adv = (m, i) => (m.stage = Math.max(m.stage, i))
const done = (r) => {
  bump()
  return r
}
export const mv = {
  photo: (m) => done(m.sv.ph++),
  survey(m, by) {
    Object.assign(m.sv, { st: 'Approved', by })
    adv(m, 1)
    return done('Survey approved')
  },
  addItem(m, f) {
    if (!f.n.trim()) return { err: 'Enter the item' }
    m.items.push({ id: `MI${(Date.now() % 100000) + m.items.length}`, n: f.n.trim(), q: Math.max(1, +f.q || 1), cond: 'Good', dims: f.dims.trim() || '60×40×40', kg: 15, bc: '', ver: false, ld: false, rc: false, dc: '' })
    return done({})
  },
  barcodes(m) {
    let n = 0
    m.items.forEach((x) => {
      if (!x.bc) {
        x.bc = `MV-${6000 + Math.floor(Math.random() * 3999)}`
        n++
      }
    })
    return done(`${n} barcode labels generated`)
  },
  verify(m, id) {
    mvItem(m, id).ver = true
    if (m.items.every((x) => x.ver)) adv(m, 2)
    return done()
  },
  set(m, id, k, v) {
    mvItem(m, id)[k] = v
    return done()
  },
  team(m, v) {
    m.team = v
    return done()
  },
  materials(m) {
    if (!m.team) return { err: 'Choose the packing team lead' }
    m.mats = mvMats(m).map(([t, q]) => [t, q, true])
    adv(m, 3)
    return done({ msg: `Materials allocated to ${m.team}` })
  },
  lab(m, k, v) {
    if (k === 'date') m.date = new Date(`${v}T00:00:00`).getTime() || m.date
    else m.lab[k] = k === 'size' ? Math.max(2, Math.min(12, +v || 2)) : v
    return done()
  },
  skill(m, s, on) {
    m.lab.sk = on ? [...new Set([...m.lab.sk, s])] : m.lab.sk.filter((x) => x !== s)
    return done()
  },
  assign(m) {
    m.lab.st = 'Assigned'
    adv(m, 4)
    return done('Team assigned')
  },
  reschedule(m) {
    m.date += 864e5
    m.lab.st = 'Rescheduled'
    return done()
  },
  vehicle(m, cat) {
    m.veh = { cat, id: `KA ${10 + Math.floor(Math.random() * 60)} TK ${1000 + Math.floor(Math.random() * 8999)}` }
    adv(m, 5)
    return done(`${cat} allocated`)
  },
  loadVerify(m) {
    m.lv = true
    m.tr.cust.push([now(), `Loading verified · ${m.items.length} items · custody with ${m.lab.sup || 'supervisor'}`])
    adv(m, 6)
    return done('Loading verified')
  },
  exception(m, ty, note) {
    m.tr.exc.push([now(), `Exception: ${ty}${note ? ` · ${note}` : ''}`])
    return done()
  },
  unload(m) {
    const miss = missing(m)
    m.tr.cust.push([now(), `Unloaded · ${m.items.length - miss.length} of ${m.items.length} received`])
    adv(m, 8)
    return done(miss.length)
  },
  instSvc(m, i, on) {
    m.inst.svc[i][1] = on
    return done()
  },
  instDone(m) {
    m.inst.done = true
    adv(m, 9)
    return done('Installation confirmed')
  },
  claim(m, id) {
    const x = mvItem(m, id)
    m.cl.claims.push({ id: `MC${800 + m.cl.claims.length + +m.id.slice(2)}`, it: x.n, itId: id, amt: Math.round(x.kg * 350), st: 'Raised' })
    return done(`Claim raised for ${x.n}`)
  },
  // Found during investigation: receive it and reopen the move for closure.
  found(m, id) {
    Object.assign(mvItem(m, id), { rc: true, dc: 'Good' })
    m.tr.cust.push([now(), `Found during investigation: ${mvItem(m, id).n}`])
    if (m.cl.st === 'Under investigation' && !missing(m).length) m.cl.st = 'Open'
    return done(`${mvItem(m, id).n} marked found`)
  },
  acc(m, v) {
    m.cl.acc = v
    return done()
  },
  close(m) {
    m.cl.st = 'Closed'
    m.cl.t = now()
    adv(m, 10)
    return done(`${m.id} closed with customer acceptance`)
  },
  investigate(m) {
    m.cl.st = 'Under investigation'
    return done(`${m.id} sent for investigation`)
  },
}
