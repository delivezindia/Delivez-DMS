import { useNetwork } from '@/hooks/useNetwork.js'
import { Adapter } from './components/shared.jsx'

/* ---------- Crew adapter (artifact intView('crew')) ---------- */
export default function CrewIntegration({ readOnly }) {
  useNetwork()
  return <Adapter k="crew" readOnly={readOnly} />
}
