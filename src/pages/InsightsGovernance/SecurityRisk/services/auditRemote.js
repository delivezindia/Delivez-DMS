// Server audit trail (api mode): sign-ins, user access, roles and settings, read from GET /audit-log.
// The backend opens it only to administrators, Security & Risk editors and the auditor; anyone else gets 403
// and the screens keep showing this browser's own entries.
import { useEffect, useState } from 'react'
import { USE_API } from '@/config/env.js'
import { adminApi } from '@/services/dmsApi.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { permOf } from '@/config/permissions.js'
import { roleName } from '@/pages/System/Administration/services/admin.js'

const LABEL = {
  'auth.login_success': 'Signed in',
  'auth.login_failed': 'Sign-in failed',
  'auth.locked': 'Sign-in blocked',
  'auth.otp_sent': 'Sign-in code sent',
  'auth.otp_failed': 'Sign-in code rejected',
  'auth.logout': 'Signed out',
  'auth.logout_all': 'Signed out on all devices',
  'auth.session_revoked': 'Session ended',
  'auth.reset_code_sent': 'Password reset code sent',
  'auth.reset_code_verified': 'Password reset code verified',
  'auth.reset_code_failed': 'Password reset code rejected',
  'auth.password_reset': 'Password changed',
  'user_access.create': 'User invited',
  'user_access.update': 'User access changed',
  'user_access.invitation_accepted': 'Invitation accepted',
  'user_access.auto_granted': 'Super administrator granted',
  'role.create': 'Role created',
  'role.update': 'Role changed',
  'role.delete': 'Role deleted',
  'setting.create': 'Setting saved',
  'setting.update': 'Setting changed',
  'setting.delete': 'Setting removed',
  // operations (api mode)
  'receiving.arrival': 'Vehicle arrival recorded',
  'receiving.bag': 'Bag scanned',
  'receiving.close': 'Receiving closed',
  'rider.create': 'Rider added',
  'rider.update': 'Rider changed',
  'runsheet.dispatch': 'Run sheet dispatched',
  'runsheet.close': 'Run sheet closed',
  'shipment.delivered': 'Delivered (POD)',
  'shipment.attempt_failed': 'Delivery attempt failed',
  'ndr.reattempt': 'NDR: re-attempt booked',
  'ndr.station_pickup': 'NDR: station pickup',
  'ndr.address_change': 'NDR: address changed',
  'ndr.rto': 'NDR: return to origin',
  'ndr.closed_in_oms': 'NDR closed (closed in OMS)',
  'counter.handover': 'Counter pickup handed over',
  'counter.rto': 'Counter pickup returned to origin',
  'rto.handover': 'RTO handed over to FC',
  'rto.wms_return': 'WMS return opened for RTO',
  'alert.raise': 'Alert raised',
  'alert.acknowledge': 'Alert acknowledged',
  'alert.assign': 'Alert assigned',
  'alert.escalate': 'Alert escalated',
  'alert.resolve': 'Alert resolved',
  'deposit.create': 'Bank deposit created',
  'deposit.reference': 'Bank reference added',
  'deposit.verified': 'Bank deposit verified',
  'deposit.rejected': 'Bank deposit rejected',
  'reverse.assign': 'Reverse pickup assigned',
  'reverse.picked_up': 'Reverse pickup collected',
  'reverse.qc_failed': 'Reverse pickup QC failed',
  'reverse.not_picked': 'Reverse pickup not picked up',
  'reverse.ship': 'Reverse pickup shipped to FC',
}
const REASON = {
  wrong_password: 'Failed: wrong password',
  unknown_user: 'Failed: no such user',
  inactive: 'Failed: account inactive',
  no_dms_access: 'Failed: no DMS access',
  locked: 'Blocked: too many attempts',
}
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '')

// before / after as one short line
const brief = (v, entity) => {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v !== 'object') return String(v).slice(0, 80)
  if (entity === 'user_access') return [v.roleKey && roleName(v.roleKey), v.status && cap(v.status)].filter(Boolean).join(' · ') || '—'
  if (entity === 'role') return [v.name, v.tier && `${v.tier} tier`].filter(Boolean).join(' · ') || '—'
  if (Array.isArray(v)) return `${v.length} item${v.length === 1 ? '' : 's'}`
  return JSON.stringify(v).slice(0, 80)
}
const record = (r) => {
  if (!r.entityId) return '—'
  if (r.entity === 'role') return roleName(r.entityId)
  if (r.entity === 'user' || r.entity === 'user_access') return `User ${r.entityId}`
  return r.entityId
}

/** a server row → the row the Audit explorer shows ({ t, u, a, e, b, af, s }) */
export const auditRow = (r) => ({
  t: new Date(r.at).getTime(),
  u: r.userName || 'Unknown',
  a: LABEL[r.action] || r.action,
  e: record(r),
  b: brief(r.before, r.entity),
  af: r.result === 'failure' ? REASON[r.reason] || r.reason || 'Failed' : brief(r.after, r.entity),
  s: r.result === 'failure' ? 'Failed' : 'Done',
})

const SIGN_IN = ['auth.login_success', 'auth.login_failed', 'auth.locked', 'auth.otp_failed']
/** a server sign-in row → the row Access monitoring shows ({ u, r, d, t }) */
const signInRow = (r) => ({
  u: r.userName || 'Unknown',
  r: r.action === 'auth.login_success' ? 'Success' : r.action === 'auth.otp_failed' ? 'Failed: wrong code' : REASON[r.reason] || 'Failed',
  d: r.device || '—',
  t: new Date(r.at).getTime(),
})

async function load(query) {
  const d = await adminApi.audit({ pageSize: 200, ...query })
  return d?.rows ?? []
}
// sign-in attempts only (codes sent, sign-outs etc. would crowd them out of the newest 200)
async function loadSignIns() {
  const parts = await Promise.all(['auth.login_', 'auth.locked', 'auth.otp_failed'].map((action) => load({ action })))
  return parts.flat().sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 200)
}

/**
 * api mode: the newest server entries (null while loading, or when this role can't read the trail).
 * kind 'all' → Audit explorer rows; 'signins' → Access monitoring sign-in attempts.
 */
export function useServerAudit(kind = 'all') {
  const { user } = useAuth() || {}
  const role = user?.role
  // who the server lets read the trail (auditController canReadAudit): Administration view, Security edit, or the auditor
  const can = role === 'auditor' || permOf(role, 'administration') !== 'none' || permOf(role, 'security-risk') === 'edit'
  const [rows, setRows] = useState(null)
  useEffect(() => {
    if (!USE_API) return
    if (!can) { setRows([]); return } // live data only: never the sample entries in their place
    let live = true
    ;(kind === 'signins' ? loadSignIns() : load({}))
      .then((list) => {
        if (!live) return
        setRows(kind === 'signins' ? list.filter((r) => SIGN_IN.includes(r.action)).map(signInRow) : list.map(auditRow))
      })
      .catch(() => {
        // offline or refused: no rows rather than sample ones
        if (live) setRows([])
      })
    return () => {
      live = false
    }
  }, [kind, can])
  return rows
}
