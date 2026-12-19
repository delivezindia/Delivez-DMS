import { useRef, useState } from 'react'
import { beep } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { bump } from '@/data/store.js'
import { Card, LinkBtn, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { RRL, RR_UI, rrScan, rtoIn } from './services/returns.js'
import { useRR } from './components/parts.jsx'

export default function ReturnReceiving({ readOnly }) {
  const { R, rtos, user } = useRR()
  const toast = useToast()
  const [v, setV] = useState('')
  const ref = useRef(null)
  const z = RR_UI.rrz
  const exp = [...R.filter((r) => ['Picked up', 'In transit to FC'].includes(r.st)).map((r) => r.rawb), ...rtos.filter((o) => !rtoIn(o)).map((o) => o.awb)]
  const scan = (code, viaBtn) => {
    if (readOnly) return toast('Not allowed for this role', true)
    const r = rrScan(code, user.name, viaBtn)
    if (r.ok || r.err) beep(!!r.ok)
    RR_UI.rrz = r
    setV('')
    bump()
    setTimeout(() => ref.current?.focus(), 0)
  }

  return (
    <>
      <PageHead title="Return receiving" sub="Scan each return at the warehouse, record condition and quantity, and take custody." />
      <Card title="Scan">
        {!readOnly && <input ref={ref} className={`${inputCls} font-mono ${z.err ? 'border-accent' : ''}`} placeholder="Scan reverse AWB or RTO AWB" autoComplete="off" aria-label="Return barcode" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); scan(v) } }} />}
        {z.err ? <p className="mt-2 font-semibold text-accent">{z.err}</p> : z.ok ? <p className="mt-2 font-semibold text-ok">✓ {z.ok}</p> : null}
        <p className="mt-3 text-[13.5px] text-muted">Expected: {exp.length ? exp.map((x, i) => <span key={x}>{i > 0 && ' '}{readOnly ? <span className="font-mono text-[13px]">{x}</span> : <LinkBtn className="font-mono text-[13px]" onClick={() => scan(x, true)}>{x}</LinkBtn>}</span>) : 'none'}</p>
      </Card>
      <Card title="Received today">
        <Table empty cols={['Item', 'Type', 'Condition', 'Quantity#', 'Custody']}>
          {RRL.slice(-15).reverse().map((x, i) => <tr key={i}><Td className="font-mono">{x.id}</Td><Td>{x.ty}</Td><Td>{x.cond}</Td><Td num>{x.q}</Td><Td>{x.by} · {fT(x.t)}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
