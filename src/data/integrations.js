// Shared integration state: the external systems DMS talks to, one connection state per system,
// their health figures and the integration audit log. The header status, Security › Business continuity,
// Offline › Backup communication and every Integrations screen read this one source.
const now = () => Date.now()
const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000

// [key, name, carries, integration screen]
export const SYS = [
  ['oms', 'Delivez OMS', 'Orders, changes, cancellations', 'oms'],
  ['wms', 'Delivez WMS', 'Pick, pack, staging, returns', 'wms'],
  ['app', 'Crew app', 'Scans, POD, location', 'offline-sync'],
  ['pay', 'UPI and card gateway', 'COD collections', 'finance'],
  ['sms', 'SMS and WhatsApp gateway', 'Customer messages', 'api-monitoring'],
  ['hrms', 'HRMS', 'Attendance and payroll', 'crew'],
  ['erp', 'Finance ERP', 'Deposits, invoices, settlements', 'finance'],
  ['mer', 'Merchant webhooks', 'Status updates to merchants', 'merchant-systems'],
  ['gps', 'GPS telematics', 'Vehicle positions', 'api-monitoring'],
]
export const sysN = (k) => SYS.find((s) => s[0] === k)?.[1] ?? k

// Connection state set from Integrations: 'Connected' | 'Degraded' | 'Disconnected'.
// The SMS gateway starts degraded (slow carrier delivery); everything else starts connected.
export const INTST = { sms: 'Degraded' }
export const stOf = (k) => INTST[k] ?? 'Connected'
export const isUp = (k) => stOf(k) !== 'Disconnected'

// Health figures: stable per system, worsened by the state. Queue = failed messages waiting for that system.
export function sysM(k, queued = 0) {
  const h = h01(`${k}m`)
  const st = stOf(k)
  const deg = st === 'Degraded'
  if (st === 'Disconnected') return { st, up: 0, p95: 0, rpm: 0, err: 100, q: queued }
  return { st, up: +(deg ? 97 + h * 1.5 : 99.6 + h * 0.39).toFixed(2), p95: Math.round((deg ? 1800 : 110) + h * 260), rpm: Math.round(20 + h * 180), err: +(deg ? 3 + h * 4 : h * 0.6).toFixed(2), q: queued + (deg ? Math.round(40 + h * 160) : 0) }
}

// Header status and Security › Business continuity service list.
const SVC = [['OMS order feed', 'oms'], ['WMS order feed', 'wms'], ['AWB and label service', ''], ['Tracking API', 'gps'], ['SMS and WhatsApp gateway', 'sms'], ['UPI COD collections', 'pay']]
export const systemHealth = () =>
  SVC.map(([name, k]) => {
    const st = k ? stOf(k) : 'Connected'
    return { name, k, status: st === 'Connected' ? 'Operational' : st === 'Degraded' ? 'Degraded' : 'Down', ms: k ? sysM(k).p95 : 60 }
  })

/* ---------- integration audit log ---------- */
export const INLOG = [] // { t, by, a, d }
export function inLog(by, a, d = '') {
  INLOG.push({ t: now(), by: by || 'Unknown', a, d })
  if (INLOG.length > 1000) INLOG.splice(0, INLOG.length - 1000)
}
