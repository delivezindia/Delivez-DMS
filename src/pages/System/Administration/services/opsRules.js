import { bump } from '@/data/store.js'
import { adminApi } from '@/services/dmsApi.js'
import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'

/* ---------- business rules saved on the server (api mode) ----------
   Administration › Rules, Auto-dispatch and Geofencing share these through the setting "ops.rules", so every device and
   every screen (dispatch, planning, lifecycle, POD checks, reports) works with the same values. The server checks them. */
export const OPS_KEY = 'ops.rules'
export const OPS = ['respHrs', 'maxDrops', 'codCap', 'gpsTol', 'photoCod', 'sigVal', 'otpAll']
// the built-in values, the same as the server's defaults
const OPS_DEF = { respHrs: 24, maxDrops: 18, codCap: 50000, gpsTol: 0.5, photoCod: 5000, sigVal: 10000, otpAll: true }
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v)
const num = (x) => typeof x === 'number' && Number.isFinite(x)

/** the saved value → every field, a missing or broken one taking its built-in value */
export const opsOf = (v) => {
  const n = isObj(v) ? v : {}
  return Object.fromEntries(OPS.map((k) => [k, k === 'otpAll' ? (typeof n.otpAll === 'boolean' ? n.otpAll : OPS_DEF.otpAll) : num(n[k]) ? n[k] : OPS_DEF[k]]))
}

/** the server's values become the ones the screens read (RULE keeps otpAll as 1 / 0) */
export function applyOps(o) {
  for (const k of OPS) RULE[k] = k === 'otpAll' ? (o.otpAll ? 1 : 0) : o[k]
  bump()
  return o
}

/** after sign-in: load the saved rules once; nothing saved yet → the built-in values */
export async function syncOpsRules() {
  const list = await adminApi.settings()
  const row = (Array.isArray(list) ? list : []).find((r) => r.key === OPS_KEY)
  return applyOps(opsOf(row?.value))
}

/** saves one rule; returns { msg, ops } or { err }. Only the changed field is sent: the server merges it with the rest. */
export async function saveOpsRule(k, v) {
  if (!OPS.includes(k)) return { err: 'Unknown rule' }
  try {
    const d = await adminApi.saveSetting(OPS_KEY, { [k]: k === 'otpAll' ? !!v : Number(v) })
    return { msg: 'Rule saved', ops: applyOps(opsOf(d?.value)) }
  } catch (e) {
    return { err: e?.message || 'Something went wrong' }
  }
}
