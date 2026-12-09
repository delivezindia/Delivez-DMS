import { useState } from 'react'
import { useStoreVersion } from '@/data/store.js'
import { Button, Card, Empty, PageHead, inputCls, useToast } from '@/components/ui'
import { LMS, lm } from './services/local.js'
import { say } from './components/shared.jsx'

export default function HandoverVerification({ readOnly }) {
  useStoreVersion()
  const toast = useToast()
  const [H, setH] = useState({})
  const L = LMS.filter((x) => x.st === 'Out for delivery')
  const set = (id, k, v) => setH({ ...H, [id]: { ...H[id], [k]: v } })
  return (
    <>
      <PageHead title="Handover verification" sub="Invoice, package count and an authorised recipient before a B2B delivery is closed." />
      {!L.length && <Empty>No B2B deliveries out right now</Empty>}
      {L.map((x) => {
        const h = H[x.id] || {}
        return (
          <Card key={x.id} title={`${x.id} · ${x.buyer}`}>
            <label className="flex items-center gap-2 py-0.5 text-[14.5px]"><input type="checkbox" className="size-4" disabled={readOnly} checked={!!h.inv} onChange={(e) => set(x.id, 'inv', e.target.checked)} />Invoice {x.inv} matches the buyer’s PO {x.ord}</label>
            <label className="flex items-center gap-2 py-0.5 text-[14.5px]"><input type="checkbox" className="size-4" disabled={readOnly} checked={!!h.cnt} onChange={(e) => set(x.id, 'cnt', e.target.checked)} />{x.pk} packages counted</label>
            <label className="mt-2 flex max-w-sm flex-col gap-1 text-[13px] text-muted">Authorised recipient<input className={inputCls} disabled={readOnly} placeholder="Name on buyer’s authorised list" value={h.who ?? ''} onChange={(e) => set(x.id, 'who', e.target.value)} /></label>
            {!readOnly && (
              <div className="mt-3 flex gap-2">
                <Button variant="primary" disabled={!h.inv || !h.cnt || !h.who?.trim()} onClick={() => say(toast, lm.deliver(x, h))}>Confirm handover</Button>
                <Button variant="red" onClick={() => say(toast, lm.refuse(x))}>Buyer refused</Button>
              </div>
            )}
          </Card>
        )
      })}
    </>
  )
}
