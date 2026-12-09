// Red strip at the bottom of every screen while a station is in simulated offline mode.
import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { CRIT, OFFLINE } from '@/data/security.js'
import { useStoreVersion } from '@/data/store.js'

export default function OfflineBanner() {
  useStoreVersion()
  if (!OFFLINE.on) return null
  return (
    <div className="fixed inset-x-0 bottom-0 z-[80] bg-accent px-4 py-2 text-center text-[14px] font-semibold text-white">
      Offline mode at {STATIONS[OFFLINE.k]?.name ?? 'this site'} · scans stored on device · {CRIT.length} critical actions locked until back online{' '}
      <Link className="underline" to="/offline-continuity/offline-operations">Details</Link>
    </div>
  )
}
