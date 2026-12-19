import { useNetwork } from '@/hooks/useNetwork.js'
import { Adapter } from './components/shared.jsx'

/* ---------- Finance adapter (artifact intView('fin')) ---------- */
export default function FinanceIntegration({ readOnly }) {
  useNetwork()
  return <Adapter k="fin" readOnly={readOnly} />
}
