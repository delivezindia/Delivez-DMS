// Shared integration state: the external systems DMS talks to, their connection state and health
// figures, and the integration audit log. The header status, Security › Business continuity,
// Offline › Backup communication, Administration and every Integrations screen read this one source.
// Health figures follow the artifact's sysM: stable for 15 minutes, worse while a system is degraded.
const now = () => Date.now()
const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000

// [key, name, carries]
export const SYS = [
  ['oms', 'Delivez OMS', 'Orders, changes, cancellations'],
  ['wms', 'Delivez WMS', 'Pick, pack, staging, returns'],
  ['app', 'Crew app', 'Scans, POD, location'],
  ['pay', 'UPI and card gateway', 'COD collections'],
  ['sms', 'SMS / WhatsApp gateway', 'Customer messages'],
  ['hrms', 'HRMS and finance', 'Attendance, payroll, invoices'],
  ['mer', 'Merchant webhooks', 'Status updates to merchants'],
  ['gps', 'GPS telematics', 'Vehicle positions'],
]
export const sysN = (k) => SYS.find((s) => s[0] === k)?.[1] ?? k

// INTST[k] = 'Disconnected' when the Integration control centre marks a system disconnected (artifact S.intOff).
// INTDOWN[k] = 1 while an outage is simulated from the monitoring centre (artifact S.intDown); the SMS
// gateway is always degraded.
export const INTST = {}
export const INTDOWN = {}
export const isDeg = (k) => k === 'sms' || !!INTDOWN[k]
export const stOf = (k) => (INTST[k] === 'Disconnected' ? 'Disconnected' : isDeg(k) ? 'Degraded' : 'Connected')
export const isUp = (k) => stOf(k) !== 'Disconnected'

// Health figures (artifact sysM). hs is the monitoring status (Healthy / Degraded); st the connection state.
// `queued` (optional) adds messages waiting for the system to the queue.
export function sysM(k, queued = 0) {
  const h = h01(k + Math.floor(now() / 9e5))
  const deg = isDeg(k)
  return {
    st: stOf(k),
    hs: deg ? 'Degraded' : 'Healthy',
    up: (deg ? 97 + h * 1.5 : 99.5 + h * 0.49).toFixed(2),
    p95: Math.round((deg ? 1800 : 120) + h * 300),
    rpm: Math.round(20 + h * 180),
    err: +(deg ? 3 + h * 4 : h * 0.6).toFixed(2),
    q: (deg ? Math.round(40 + h * 200) : Math.round(h * 6)) + queued,
  }
}

// Header status and Security › Business continuity service list.
const SVC = [['OMS order feed', 'oms'], ['WMS order feed', 'wms'], ['AWB and label service', ''], ['Tracking API', 'gps'], ['SMS and WhatsApp gateway', 'sms'], ['UPI COD collections', 'pay']]
export const systemHealth = () =>
  SVC.map(([name, k]) => {
    const st = k ? stOf(k) : 'Connected'
    return { name, k, status: st === 'Connected' ? 'Operational' : st === 'Degraded' ? 'Degraded' : 'Down', ms: k ? sysM(k).p95 : 60 }
  })

/* ---------- integration audit log ---------- */
export const INLOG = [] // { t, by (role), a, d }
export function inLog(by, a, d = '') {
  INLOG.push({ t: now(), by: by || 'Unknown', a, d })
  if (INLOG.length > 1000) INLOG.splice(0, INLOG.length - 1000)
}
