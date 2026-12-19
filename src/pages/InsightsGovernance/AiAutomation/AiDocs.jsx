import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { DSAMP, docCreate, docPin, extract } from './services/ai.js'
import { say, useRn } from './components/shared.jsx'

/* ---------- AI Document Processing ---------- */
export default function AiDocs({ readOnly }) {
  useNetwork()
  const rn = useRn()
  const toast = useToast()
  const [t, setT] = useState('')
  const F = t ? extract(t) : []
  const pin = t && docPin(Object.fromEntries(F))
  return (
    <>
      <PageHead title="AI Document Processing" sub="Reads invoices, e-way bills and lorry receipts and pulls out the shipment and transport details. Low-confidence fields are left for a person to check." />
      <Card title="Document text">
        <p className="mb-1.5 text-[13.5px] text-muted">Paste text from a scanned document, or load a sample: {[['inv', 'invoice'], ['ewb', 'e-way bill'], ['lr', 'lorry receipt']].map(([k, n], i) => <span key={k}>{i > 0 && ' · '}<button className="font-semibold text-info hover:underline" onClick={() => setT(DSAMP[k])}>{n}</button></span>)}</p>
        <textarea rows={8} className={`${inputCls} w-full py-2 font-mono text-[13px]`} value={t} onChange={(e) => setT(e.target.value)} aria-label="Document text" />
      </Card>
      {t && (
        <Card title="Extracted fields">
          <Table cols={['Field', 'Value', 'Confidence']}>{F.map(([k, v]) => <tr key={k}><Td>{k}</Td><Td className="font-mono text-[13.5px]">{v || <span className="font-sans text-muted">Not found</span>}</Td><Td>{v ? <Badge tone="g">High</Badge> : <Badge tone="n">Check by hand</Badge>}</Td></tr>)}</Table>
          <div className="mt-2.5">{pin ? !readOnly && <Button variant="yellow" onClick={() => say(toast, docCreate(t, rn))}>Create shipment from this document</Button> : <span className="text-[13.5px] text-muted">No serviceable delivery PIN found</span>}</div>
        </Card>
      )}
    </>
  )
}
