// Customer name, address and phone as the signed-in role may see them (Security › Data privacy, artifact pvN/pvA/pvP).
// Masked: initials, the station area instead of the street, and the phone with its middle digits hidden.
import { CITIES, STATIONS } from '@/config/scope.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { mName, mPh, privOf, reveal, revealed } from '@/pages/InsightsGovernance/SecurityRisk/services/security.js'

const WHY = ['Customer called about delivery', 'Rider cannot find address', 'Claim investigation']

// Plain (non-hook) view of the same rules for one user: nm(o) = name as shown, ph(o) = phone visible. Used by search.
export function privView(user) {
  const by = user?.name ?? 'Unknown'
  const pv = privOf(user?.role ?? '')
  return { nm: (o) => (pv.n || revealed(o, by) ? o.cust : mName(o.cust)), ph: (o) => !!(pv.ph || revealed(o, by)) }
}

export function usePriv() {
  const { user } = useAuth()
  const by = user?.name ?? 'Unknown'
  const pv = privOf(user?.role ?? '')
  const rv = (o) => revealed(o, by)
  const city = (o) => CITIES[o.city] ?? o.city
  return {
    by,
    pvN: (o) => (pv.n || rv(o) ? o.cust : mName(o.cust)),
    pvA: (o) => (pv.ad || rv(o) ? `${o.addr}, ${city(o)} ${o.pin}` : `${STATIONS[o.stn]?.area ?? ''}, ${city(o)} ${o.pin}`),
    // true when the phone is shown in full; otherwise render mPh(o.phone) with a Reveal button.
    phOk: (o) => !!(pv.ph || rv(o)),
    mPh: (o) => mPh(o.phone ?? ''),
    // Logs the reveal with its reason (Data privacy reveal log and audit trail); returns the toast text.
    doReveal: (o) => reveal(o, by, WHY[Math.floor(Math.random() * WHY.length)], user?.roleLabel).msg,
  }
}
