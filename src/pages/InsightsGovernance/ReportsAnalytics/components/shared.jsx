import { useNetwork } from '@/hooks/useNetwork.js'
import { useState } from 'react'
import { Button, Modal, inputCls, useToast } from '@/components/ui'
import { RANGE_L } from '../services/reports.js'

export async function copy(toast, txt, ok, fail) {
  try {
    await navigator.clipboard.writeText(txt)
    toast(ok)
  } catch {
    if (fail) fail(txt)
    else toast('Copy is blocked here', true)
  }
}

export function useRange() {
  const n = useNetwork()
  return { ...n, rl: RANGE_L[n.scope.rng] ?? 'All time' }
}

export const Bar = ({ v, max, tone }) => <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-line"><i className={`block h-full rounded-full ${tone ?? 'bg-brand'}`} style={{ width: `${Math.min(100, max ? (v / max) * 100 : 0)}%` }} /></div>

// When the clipboard is blocked the CSV opens in a dialog to copy by hand.
export const CsvBtn = ({ make }) => {
  const toast = useToast()
  const [txt, setTxt] = useState(null)
  return (
    <>
      <Button small onClick={() => copy(toast, make(), 'CSV copied', setTxt)}>Copy CSV</Button>
      {txt != null && (
        <Modal title="CSV" onClose={() => setTxt(null)}>
          <textarea readOnly rows={14} className={`${inputCls} py-2 font-mono text-[12.5px]`} value={txt} />
        </Modal>
      )}
    </>
  )
}
