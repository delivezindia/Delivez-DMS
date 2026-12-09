import { useState } from 'react'
import { useAuth } from '@/context/AuthContext.jsx'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Grid, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { DOCS, DSAMP, docCreate, extract } from './services/ai.js'
import { say } from './components/shared.jsx'

/* ---------- AI Document Processing ---------- */
export default function AiDocs({ readOnly }) {
  useNetwork()
  const { user } = useAuth()
  const toast = useToast()
  const [t, setT] = useState(DSAMP.inv)
  const F = extract(t)
  const pin = F.find((f) => f[0] === 'Delivery PIN')[1]
  return (
    <>
      <PageHead title="AI Document Processing" sub="Reads invoices, e-way bills and lorry receipts and pulls out the shipment and transport details. Fields it cannot find are left for a person to check." />
      <Grid>
        <Card title="Document text">
          <div className="mb-2 flex flex-wrap gap-2">{[['inv', 'Invoice'], ['ewb', 'E-way bill'], ['lr', 'Lorry receipt']].map(([k, n]) => <Button key={k} small onClick={() => setT(DSAMP[k])}>Load sample {n.toLowerCase()}</Button>)}</div>
          <textarea className={`${inputCls} min-h-[260px] w-full font-mono text-[13px]`} value={t} onChange={(e) => setT(e.target.value)} aria-label="Document text" />
        </Card>
        <Card title="Extracted fields">
          <Table cols={['Field', 'Value', 'Confidence']}>{F.map(([k, v]) => <tr key={k}><Td>{k}</Td><Td className="font-mono text-[13.5px]">{v || '—'}</Td><Td>{v ? <Badge tone="g">Found</Badge> : <Badge tone="y">Check by hand</Badge>}</Td></tr>)}</Table>
          {!readOnly && <div className="mt-3">{pin ? <Button variant="primary" onClick={() => say(toast, docCreate(t, user?.name ?? 'Unknown'))}>Create shipment to PIN {pin}</Button> : <p className="font-semibold text-accent">No serviceable delivery PIN found</p>}</div>}
        </Card>
      </Grid>
      {DOCS.length > 0 && <Card title="Shipments created from documents"><Table cols={['Created', 'Shipment', 'Document', 'By']}>{DOCS.slice().reverse().map((d) => <tr key={d.o}><Td>{fT(d.t)}</Td><Td className="font-mono">{d.o}</Td><Td className="font-mono text-[13px]">{d.key.slice(0, 40)}</Td><Td>{d.by}</Td></tr>)}</Table></Card>}
    </>
  )
}
