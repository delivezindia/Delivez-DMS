import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, useToast } from '@/components/ui'
import { RANGE_L, rangeDays } from '../services/reports.js'

export async function copy(toast, txt, ok) {
  try {
    await navigator.clipboard.writeText(txt)
    toast(ok)
  } catch {
    toast('Copy is blocked here', true)
  }
}

export function useRange() {
  const n = useNetwork()
  return { ...n, days: rangeDays(n.scope.rng, n.orders), rl: RANGE_L[n.scope.rng] ?? 'All time' }
}

export const Bar = ({ v, max, tone }) => <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-line"><i className={`block h-full rounded-full ${tone ?? 'bg-brand'}`} style={{ width: `${Math.min(100, max ? (v / max) * 100 : 0)}%` }} /></div>

export const CsvBtn = ({ make }) => {
  const toast = useToast()
  return <Button small onClick={() => copy(toast, make(), 'CSV copied')}>Copy CSV</Button>
}
