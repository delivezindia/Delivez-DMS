import { useNetwork } from '@/hooks/useNetwork.js'
import { Adapter } from './components/shared.jsx'

/* ---------- Merchant adapter (artifact intView('mer')) ---------- */
export default function MerchantIntegration({ readOnly }) {
  useNetwork()
  return <Adapter k="mer" readOnly={readOnly} />
}
