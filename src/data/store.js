// Tiny in-memory store over the sample network. Screens mutate NETWORK objects, then call bump()
// so every component using useNetwork() re-renders. Resets on page reload (dummy phase).
import { useSyncExternalStore } from 'react'
import { SEED_SEQ } from './network.js'

let version = 0
const subs = new Set()

export function bump() {
  version++
  subs.forEach((f) => f())
}

export const useStoreVersion = () =>
  useSyncExternalStore(
    (cb) => {
      subs.add(cb)
      return () => subs.delete(cb)
    },
    () => version,
    () => version,
  )

// Extra mutable state used by Delivery Management screens.
export const UI_STATE = {
  slotCap: {}, // 'BLR-KRM|10:00–13:00' → capacity
  slotOff: {}, // 'stn|slot|day0' → closed
  slotExtra: {}, // stn → [extra slots]
  slotRes: [], // checkout holds { k, s, d, exp }
  // Local date (toISOString would give the UTC date, one day early before 05:30 IST).
  blackouts: [{ k: 'BLR-KRM', d: ((t) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`)(new Date(Date.now() + 3 * 864e5)), r: 'City marathon road closures' }],
  pinBlk: {}, // PIN → reason, set by Network planning › Serviceability
  zoneOff: {}, // station → time its zone was disabled
  // Next ids continue from the artifact seed, as in the artifact: OMS-240226, DZ502000252…, MF3130, LH905, FRT/26-27/4114.
  seq: { awb: SEED_SEQ.awb, mf: SEED_SEQ.mf, trip: SEED_SEQ.lh, bill: SEED_SEQ.bill, ord: SEED_SEQ.o, lr: 400 },
}

// Cross-module checks registered by lazily loaded modules (e.g. COD & Finance sets the credit-hold check).
export const HOOKS = { creditHold: () => false }
