// Per-user data kept in memory or in this tab: dropped at sign-out (or when another account takes over the tab)
// so the next person never sees the previous one's badges, inbox, hub picks or captured proofs.
// Modules register their own reset when they load; this file imports nothing (no import cycles).
const resets = new Set()
// tab keys: hub picked on hub screens, last-mile hub and its filter, warehouse-handover drafts and warehouse (dms_hov_*)
const TAB_KEYS = ['dms_hub_fac', 'dms_lm_hub', 'dms_lm_hub_filter', 'dms_ndr_hub', 'dms_track_q']
const TAB_PREFIX = 'dms_hov_'

export const onUserReset = (fn) => {
  resets.add(fn)
  return () => resets.delete(fn)
}

export function resetUserData() {
  resets.forEach((fn) => {
    try {
      fn()
    } catch {
      /* one module failing to reset does not keep the others' data */
    }
  })
  try {
    for (const k of TAB_KEYS) sessionStorage.removeItem(k)
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i)
      if (k?.startsWith(TAB_PREFIX)) sessionStorage.removeItem(k)
    }
  } catch {
    /* storage unavailable: nothing kept there */
  }
}
