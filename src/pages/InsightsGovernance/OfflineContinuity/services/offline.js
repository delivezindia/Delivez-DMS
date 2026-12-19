// Offline & Continuity: simulated loss of internet at one station, the device scan queue and its ordered
// replay, crew phone queues, the paper manifest, backup channels and disaster recovery.
import { STATIONS } from '@/config/scope.js'
import { RIDERS, ST } from '@/data/network.js'
import { fo } from '@/data/hub.js'
import { OFFLINE } from '@/data/security.js'
import { bump } from '@/data/store.js'
import { inbound } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'

const now = () => Date.now()
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
export const stName = (k) => STATIONS[k]?.name ?? k
export const stLabel = (s) => ST[s]?.[0] ?? s
export { OFFLINE }
export const OFF_UI = { k: '', manK: '' }
export const OFFQ = [] // { o, k, t, st0 }
export const OFFLOG = [] // { t, o, r }
export const ymd = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/* ---------- going offline and back ---------- */
export function goOffline(k) {
  OFFLINE.on = now()
  OFFLINE.k = k
  bump()
  return { msg: 'Offline: scans now stored on device' }
}
export function goOnline() {
  const R = syncAll()
  OFFLINE.on = 0
  bump()
  return { msg: `Back online · ${R.length} scans synced in order` }
}

/* ---------- device scan queue ---------- */
export function offScan(v) {
  const k = OFFLINE.k
  const o = fo(String(v ?? '').trim().toUpperCase())
  if (!o) return { err: `${v}: unknown AWB · stored for review` }
  if (OFFQ.some((x) => x.o === o.id && x.k === k)) return { err: `${o.awb}: already scanned · duplicate ignored` }
  OFFQ.push({ o: o.id, k, t: now(), st0: o.st })
  bump()
  return { msg: `${o.awb} stored on device (encrypted) · ${OFFQ.length} waiting to sync` }
}
// Replays the queue in scan order. Server cancellations and returns win.
export function syncAll() {
  const R = OFFQ.map((x) => {
    const o = fo(x.o)
    if (['CXL', 'RTO'].includes(o.st)) return [o, 'Conflict: cancelled or returned while offline · server wins, scan logged only']
    if (o.st === 'INB' && o.stn === x.k) {
      inbound(o.awb, x.k)
      return [o, 'Inbound applied with original scan time']
    }
    if (o.st === x.st0) return [o, 'No change needed · status already correct']
    return [o, `Server moved it to ${stLabel(o.st).toLowerCase()} · scan kept as history`]
  })
  R.forEach(([o, r]) => OFFLOG.push({ t: now(), o: o.id, r }))
  if (OFFLOG.length > 60) OFFLOG.splice(0, OFFLOG.length - 60)
  OFFQ.length = 0
  return R
}

/* ---------- crew phones ---------- */
// Events buffered on each rider's phone (POD, GPS, scans); used by Integrations › Offline sync.
const PSYNC = {} // rider → last sync time
export function phones(stations) {
  return stations.flatMap((k) => RIDERS[k].map((r) => {
    const h = h01(`${r}off${Math.floor(now() / 18e5)}`)
    const s = PSYNC[r]
    const on = s ? 1 : h > 0.15 ? 1 : 0
    return { r, k, on, down: !on, q: s ? 0 : h < 0.15 ? Math.round(2 + h * 40) : 0, since: now() - Math.round(5 + h * 90) * 6e4, last: s || now() - Math.round(h * 6) * 6e4 }
  }))
}
export function phoneSync(p) {
  PSYNC[p.r] = now()
  bump()
  return { msg: 'Queued events synced in order · no conflicts' }
}

/* ---------- backup communication ---------- */
export function channels() {
  const off = !!OFFLINE.on
  return [
    ['Mobile data (primary)', off ? 'Down' : 'Up', 'Crew app, scanners'],
    ['Hub broadband', off ? 'Down' : 'Up', 'Station PCs'],
    ['4G backup router', 'Up', 'Fails over in 30 s'],
    ['SMS fallback', 'Up', 'Crew app sends status by SMS when data fails'],
    ['IVR hotline', 'Up', 'Riders call to report delivery by keypad'],
    ['WhatsApp ops group', 'Up', 'Supervisor broadcasts'],
    ['Walkie-talkie (hub)', 'Up', 'Dock and yard'],
    ['Satellite phone (line-haul)', 'Up', 'Remote highway stretches'],
  ]
}
export const commTest = (c) => ({ msg: `${c[0]}: test message delivered` })

/* ---------- disaster recovery ---------- */
export const DR = { t: 0 } // last failover drill
export const lastDrill = () => DR.t || now() - 38 * 864e5
export function drDrill() {
  DR.t = now()
  bump()
  return { msg: 'Failover drill: standby region took over in 41 min · data loss 0' }
}
