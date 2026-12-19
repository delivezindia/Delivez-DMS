import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Card, Kpis, PageHead, inputCls } from '@/components/ui'
import { AILOG, CHAT, aiChat } from './services/ai.js'

/* ---------- AI Customer Support ---------- */
export default function AiSupport({ readOnly }) {
  const { orders } = useNetwork()
  const [q, setQ] = useState('')
  const sm = orders.find((o) => o.st === 'NDR') ?? orders[0]
  const ask = (t) => { if (t.trim()) aiChat(t); setQ('') }
  const tries = [['status', `Where is ${sm?.awb ?? ''}?`], ['reschedule', `Please reschedule ${sm?.awb ?? ''} for tomorrow`], ['complaint', `My parcel ${sm?.awb ?? ''} arrived damaged`]]
  return (
    <>
      <PageHead title="AI Customer Support" sub="Answers shipment status and exception questions from live DMS data, books simple fixes, and hands anything else to an agent." />
      <Kpis items={[{ v: CHAT.filter((m) => m.w === 'u').length, l: 'Questions' }, { v: CHAT.filter((m) => m.esc).length, l: 'Handed to agent', tone: 'r' }, { v: AILOG.filter((l) => l.eng === 'support').length, l: 'Actions taken' }]} />
      <Card title="Assistant">
        <div className="flex max-h-[420px] flex-col gap-2 overflow-y-auto">
          {CHAT.slice(-14).map((m, i) => <div key={i} className={`max-w-[80%] rounded-lg px-3 py-2 text-[14.5px] ${m.w === 'u' ? 'self-end bg-brand/30' : 'self-start bg-panel'}`}>{m.m}{m.esc && <><br /><small className="text-muted">Handed to a support agent</small></>}</div>)}
        </div>
        {!readOnly && (
          <>
            <label className="mt-2.5 flex flex-col gap-1 text-[13px] text-muted">Customer message
              <input className={inputCls} placeholder={`e.g. Where is ${sm ? sm.awb || sm.id : 'DZ…'}? Can you deliver tomorrow?`} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ask(q)} />
            </label>
            <p className="mt-2 text-[13.5px] text-muted">Try: {tries.map(([l, t], i) => <span key={l}>{i > 0 && ' · '}<button className="font-semibold text-info hover:underline" onClick={() => ask(t)}>{l}</button></span>)}</p>
          </>
        )}
      </Card>
    </>
  )
}
