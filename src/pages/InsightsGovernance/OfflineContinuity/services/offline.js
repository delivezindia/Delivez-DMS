// Offline & Continuity: simulated loss of internet at one station, the device scan queue and its ordered
// replay, crew phone queues, the paper manifest with back-fill, backup channels and disaster recovery.
// Replay uses Dispatch's inbound scan and keeps the original scan time; back-filled signatures close the
// delivery through Dispatch's deliver(). Recovery targets and drills come from Security › Business continuity.
import { STATIONS } from '@/config/scope.js'
import { NETWORK, RIDERS, ST } from '@/data/network.js'
import { fo } from '@/data/hub.js'
import { OFFLINE, audit } from '@/data/security.js'
import { bump } from '@/data/store.js'
import { deliver, inbound } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { BCP, bcpDrill, bcpOf, health } from '@/pages/InsightsGovernance/SecurityRisk/services/security.js'

const now = () => Date.now()
const MIN = 6e4
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
export const stName = (k) => (STATIONS[k] ? `${STATIONS[k].name}, ${STATIONS[k].city}` : k)
export const stLabel = (s) => ST[s]?.[0] ?? s
export { OFFLINE }
export const OFF_UI = { k: '', manK: '' }
export const OFFQ = [] // { code, o, k, t, st0, by }
export const OFFLOG = [] // { t, code, o, r, ok }
export const WIPE_H = 72

/* ---------- going offline and back ---------- */
export function goOffline(k, by) {
  if (!k) return { err: 'Choose the station that lost its connection' }
  OFFLINE.on = now()
  OFFLINE.k = k
  audit(by, 'Offline mode started', k, 'Offline operations')
  bump()
  return { msg: `${stName(k)} offline · scans now stored on the device` }
}
export function goOnline(by) {
  const R = syncAll(by)
  const k = OFFLINE.k
  OFFLINE.on = 0
  OFFLINE.k = ''
  audit(by, 'Back online', k, 'Offline operations', 'Done', '', `${R.filter((x) => x.ok).length} applied of ${R.length}`)
  bump()
  return { msg: `Back online · ${R.filter((x) => x.ok).length} scans applied, ${R.length - R.filter((x) => x.ok).length} kept as history or for review` }
}

/* ---------- device scan queue ---------- */
export function offScan(code, by) {
  const v = String(code || '').trim().toUpperCase()
  if (!OFFLINE.on) return { err: 'The station is online · scan in Hub operations instead' }
  if (!v) return { err: 'Scan or type an AWB' }
  const o = fo(v)
  if (OFFQ.some((x) => x.code === v || (o && x.o === o.id))) return { err: `${o?.awb || v}: already scanned · duplicate ignored` }
  OFFQ.push({ code: v, o: o?.id ?? '', k: OFFLINE.k, t: now(), st0: o?.st ?? '', by })
  return { msg: o ? `${o.awb} stored on device (encrypted) · ${OFFQ.length} waiting to sync` : `${v}: not known on this device · stored for review on sync`, warn: !o }
}
// Replays the queue in scan order. Server cancellations and returns win; inbound keeps the scan time.
export function syncAll(by) {
  const R = OFFQ.map((x) => {
    const o = x.o && fo(x.o)
    if (!o) return { code: x.code, r: 'Unknown AWB · sent to the hub supervisor for review', ok: false }
    if (['CXL', 'RTO'].includes(o.st)) return { code: x.code, o, r: `Conflict: ${stLabel(o.st).toLowerCase()} on the server while offline · server wins, scan logged only`, ok: false }
    if (o.st === 'INB' && o.stn === x.k) {
      const r = inbound(o.awb, x.k)
      if (r[0] === 'ok') {
        const e = o.ev.at(-1)
        e.t = x.t
        e.note += ` · offline scan synced ${new Date(now()).toTimeString().slice(0, 5)}`
        return { code: x.code, o, r: `Inbound applied with the original scan time · ${r[1].split(': ')[1]}`, ok: true }
      }
      return { code: x.code, o, r: r[1], ok: false }
    }
    if (o.st === x.st0) return { code: x.code, o, r: `No change needed · ${stLabel(o.st).toLowerCase()} is not an inbound step here`, ok: false }
    return { code: x.code, o, r: `Server moved it to ${stLabel(o.st).toLowerCase()} while offline · scan kept as history`, ok: false }
  })
  R.forEach((x) => OFFLOG.push({ t: now(), code: x.code, o: x.o?.id ?? '', r: x.r, ok: x.ok }))
  if (OFFLOG.length > 200) OFFLOG.splice(0, OFFLOG.length - 200)
  if (R.length) audit(by, 'Offline scans synced', OFFLINE.k, 'Offline scanning', 'Done', '', `${R.length} scans`)
  OFFQ.length = 0
  return R
}
export const inboundDue = (k) => NETWORK.orders.filter((o) => o.st === 'INB' && o.stn === k)

/* ---------- crew phones ---------- */
// Events buffered on each rider's phone (POD, GPS, scans). Riders at an offline station cannot sync.
const PSYNC = {} // rider → last sync time
export function phones(stations) {
  return stations.flatMap((k) => RIDERS[k].map((r) => {
    const h = h01(`${r}off`)
    const s = PSYNC[r]
    const down = OFFLINE.on && OFFLINE.k === k
    const q = down ? Math.round(3 + h * 25) + Math.floor((now() - OFFLINE.on) / (5 * MIN)) : s ? 0 : h < 0.2 ? Math.round(2 + h * 40) : 0
    return { r, k, q, down, last: down ? OFFLINE.on : s ?? now() - Math.round(1 + h * 6) * MIN }
  }))
}
export function phoneSync(p, by) {
  if (p.down) return { err: `${stName(p.k)} is offline · the phone will sync when the connection returns` }
  PSYNC[p.r] = now()
  audit(by, 'Crew phone synced', p.r, 'Offline operations', 'Done', `${p.q} events`, '0 events')
  bump()
  return { msg: `${p.r}: ${p.q} events synced in order · no conflicts` }
}

/* ---------- emergency manifest ---------- */
export const manNo = (k) => `EMERGENCY-${k}-${new Date(now()).toISOString().slice(0, 10).replace(/-/g, '')}`
export const manRows = (k) => NETWORK.orders.filter((o) => o.stn === k && ['INB', 'DS', 'OFD'].includes(o.st))
// Back-fill signed lines once systems are back: each signed out-for-delivery line becomes a delivery.
export function backfill(L, by) {
  if (OFFLINE.on) return { err: 'Still offline · back-fill once the connection returns' }
  const ok = L.filter((x) => x.o.st === 'OFD')
  if (!ok.length) return { err: 'Tick the lines the customer signed (out for delivery only)' }
  ok.forEach(({ o, pm }) => {
    deliver(o, { rcv: o.cust, rel: 'Self', pm: o.pay === 'COD' ? pm || 'Cash' : undefined })
    o.pod.via = 'Paper manifest signature'
    const e = o.ev.at(-1)
    e.note = e.note.replace('OTP verified', 'signed on emergency manifest · back-filled')
  })
  audit(by, 'Emergency manifest back-filled', ok.map((x) => x.o.awb).join(', '), 'Emergency manifest')
  bump()
  return { msg: `${ok.length} signed line${ok.length > 1 ? 's' : ''} back-filled as delivered` }
}

/* ---------- backup communication ---------- */
const sms = () => health().find((h) => /SMS/.test(h[0]))?.[1] ?? 'Operational'
export const COMMLOG = []
export function channels() {
  const off = !!OFFLINE.on
  const s = sms() === 'Operational' ? 'Up' : sms() === 'Down' ? 'Down' : 'Degraded'
  return [
    ['Mobile data (primary)', off ? 'Down' : 'Up', 'Crew app, scanners'],
    ['Hub broadband', off ? 'Down' : 'Up', 'Station PCs'],
    ['4G backup router', 'Up', 'Fails over in 30 s'],
    ['SMS fallback', s, 'Crew alerts, customer OTP'],
    ['IVR hotline', 'Up', 'Riders call in status'],
    ['WhatsApp ops group', s, 'Supervisors and city ops'],
    ['Walkie-talkie (hub)', 'Up', 'Dock and sort floor'],
    ['Satellite phone (line-haul)', 'Up', 'Drivers on remote stretches'],
  ]
}
export function commTest(c, by) {
  const ok = c[1] !== 'Down'
  COMMLOG.push({ t: now(), c: c[0], by, r: c[1] === 'Down' ? 'Failed · no network' : c[1] === 'Degraded' ? 'Delivered with delay' : 'Delivered' })
  audit(by, 'Backup channel tested', c[0], 'Backup communication', 'Done', '', COMMLOG.at(-1).r)
  bump()
  return ok ? { msg: `${c[0]}: test message ${COMMLOG.at(-1).r.toLowerCase()}` } : { err: `${c[0]}: test failed · channel is down` }
}

/* ---------- disaster recovery ---------- */
export const DR_PLAN = 'Cloud region failure'
export const drTargets = () => {
  const b = BCP.find((x) => x[0] === DR_PLAN)
  return { rto: b[3], rpo: b[4] }
}
export const lastDrill = () => bcpOf(DR_PLAN).drill
export function drDrill(by) {
  bcpDrill(DR_PLAN, by)
  return { msg: `Failover drill recorded · standby region took over within the ${drTargets().rto} target` }
}
