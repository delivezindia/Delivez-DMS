import { useRef, useState } from 'react'
import { beep } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { Card, Empty, Grid, LinkBtn, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { HO, RRL, rrScan } from './services/returns.js'
import { useRR } from './components/parts.jsx'

export default function ReturnReceiving({ readOnly }) {
  const { R, rtos, user } = useRR()
  const toast = useToast()
  const [v, setV] = useState('')
  const [z, setZ] = useState({})
  const ref = useRef(null)
  const exp = [...R.filter((r) => ['Picked up', 'In transit to FC'].includes(r.st)).map((r) => r.rawb), ...rtos.filter((o) => !HO[o.id] && !o.rtoRecv).map((o) => o.awb)]
  const scan = (code) => {
    if (readOnly) return toast('Not allowed for this role', true)
    const r = rrScan(code, user.name)
    if (r.ok || r.err) beep(!!r.ok)
    setZ(r)
    setV('')
    ref.current?.focus()
  }

  return (
    <>
      <PageHead title="Return receiving" sub="Scan each return at the warehouse, record condition and quantity, and take custody." />
      <Grid>
        <Card title="Scan">
          <input ref={ref} className={`${inputCls} font-mono ${z.err ? 'border-accent' : ''}`} placeholder="Scan reverse AWB or RTO AWB" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && scan(v)} />
          {z.err && <p className="mt-2 font-semibold text-accent">{z.err}</p>}
          {z.ok && <p className="mt-2 font-semibold text-ok">✓ {z.ok}</p>}
          <p className="mt-3 text-[13.5px] text-muted">Expected: {exp.length ? exp.map((x, i) => <span key={x}>{i > 0 && ', '}<LinkBtn className="font-mono text-[13px]" onClick={() => scan(x)}>{x}</LinkBtn></span>) : 'none'}</p>
        </Card>
        <Card title="Received today">
          {RRL.length ? (
            <Table cols={['Item', 'Type', 'Condition', 'Quantity#', 'Custody']}>
              {RRL.slice(-15).reverse().map((x, i) => <tr key={i}><Td className="font-mono">{x.id}</Td><Td>{x.ty}</Td><Td>{x.cond}</Td><Td num>{x.q}</Td><Td>{x.by} · {fT(x.t)}</Td></tr>)}
            </Table>
          ) : <Empty>Nothing received yet</Empty>}
        </Card>
      </Grid>
    </>
  )
}
