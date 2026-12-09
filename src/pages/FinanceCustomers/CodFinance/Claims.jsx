import { useState } from 'react'
import { fo } from '@/data/hub.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { CL_ST, claimNew, claimNext, claimReject, claims, liab } from './services/finance.js'
import { say, useFin } from './components/parts.jsx'

/* ---------- Claims ---------- */
export default function Claims({ readOnly }) {
  useFin()
  const toast = useToast()
  const [f, setF] = useState({ awb: '', ty: 'Damaged', why: 'Reported by customer within 48 hours' })
  const C = claims()
  const open = C.filter((c) => !['Paid', 'Rejected'].includes(c.st))
  const pay = (c) => liab(fo(c.o), c.val)
  return (
    <>
      <PageHead title="Claims management" sub="Loss, damage and short-delivery claims: liability, investigation, compensation and recovery." />
      <Kpis items={[{ v: open.length, l: 'Open' }, { v: inr(open.reduce((a, c) => a + pay(c), 0)), l: 'Liability' }, { v: inr(C.filter((c) => c.st === 'Paid').reduce((a, c) => a + pay(c), 0)), l: 'Paid' }]} />
      <Card title="Claims">
        <Table cols={['Claim', 'Shipment', 'Type', 'Reason', 'Declared#', 'Payable#', 'Recover from', 'Status', '']}>
          {C.slice().reverse().map((c) => {
            const nx = CL_ST[CL_ST.indexOf(c.st) + 1]
            return (
              <tr key={c.id}>
                <Td className="font-mono">{c.id}</Td><Td>{fo(c.o) && <AwbLink o={fo(c.o)} />}</Td><Td>{c.ty}</Td><Td className="text-[13.5px]">{c.why}</Td><Td num>{inr(c.val)}</Td><Td num>{inr(pay(c))}</Td>
                <Td>{c.rec || <span className="text-muted">Under investigation</span>}</Td>
                <Td><Badge tone={c.st === 'Paid' ? 'g' : c.st === 'Rejected' ? 'n' : 'y'}>{c.st}</Badge></Td>
                <Td className="whitespace-nowrap">{nx && c.st !== 'Rejected' && !readOnly && <><Button small onClick={() => claimNext(c)}>{nx}</Button> <Button small variant="red" onClick={() => claimReject(c)}>Reject</Button></>}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Liability is capped at ₹5,000 per shipment unless the shipment was declared above ₹50,000 and insured.</p>
      </Card>
      {!readOnly && (
        <Card title="Raise a claim">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[13px] text-muted">AWB<input className={`${inputCls} font-mono`} value={f.awb} onChange={(e) => setF({ ...f, awb: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Type<select className={inputCls} value={f.ty} onChange={(e) => setF({ ...f, ty: e.target.value })}>{['Damaged', 'Lost', 'Short delivery'].map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="flex min-w-[260px] flex-1 flex-col gap-1 text-[13px] text-muted">Reason<input className={inputCls} value={f.why} onChange={(e) => setF({ ...f, why: e.target.value })} /></label>
            <Button variant="primary" onClick={() => say(toast, claimNew(f.awb, f.ty, f.why))}>Raise claim</Button>
          </div>
        </Card>
      )}
    </>
  )
}
