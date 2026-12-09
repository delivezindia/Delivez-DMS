import { useState } from 'react'
import { useAuth } from '@/context/AuthContext.jsx'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Kpis, PageHead, inputCls } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { AILOG, CHAT, aiChat } from './services/ai.js'

/* ---------- AI Customer Support ---------- */
export default function AiSupport({ readOnly }) {
  const { orders } = useNetwork()
  const { user } = useAuth()
  const [q, setQ] = useState('')
  const ndr = orders.find((o) => o.st === 'NDR') ?? orders[0]
  const ask = (t) => { aiChat(t, user?.name); setQ('') }
  const tries = ndr ? [`Where is ${ndr.awb}?`, `Please reschedule ${ndr.awb} for tomorrow`, `${ndr.awb} arrived damaged`] : []
  return (
    <>
      <PageHead title="AI Customer Support" sub="Answers shipment status and exception questions from live DMS data, books simple fixes, and raises a support ticket for anything else." />
      <Kpis items={[{ v: CHAT.filter((m) => m.w === 'u').length, l: 'Questions' }, { v: CHAT.filter((m) => m.esc).length, l: 'Handed to an agent', tone: 'r' }, { v: AILOG.filter((l) => l.eng === 'support').length, l: 'Actions taken' }]} />
      <Card title="Assistant">
        <div className="mb-3 flex max-h-[420px] flex-col gap-2 overflow-y-auto">
          {CHAT.slice(-14).map((m, i) => <div key={i} className={`max-w-[80%] rounded-xl px-3 py-2 text-[14.5px] ${m.w === 'u' ? 'self-end bg-brand/30' : 'self-start bg-panel'}`}>{m.m}{m.esc && <> <Badge tone="r">Agent</Badge></>}<br /><small className="text-muted">{fT(m.t)}</small></div>)}
        </div>
        {!readOnly && (
          <>
            <div className="flex gap-2">
              <input className={`${inputCls} flex-1`} placeholder="Ask about a shipment, e.g. where is DZ…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ask(q)} aria-label="Question" />
              <Button variant="primary" onClick={() => ask(q)}>Send</Button>
            </div>
            <p className="mt-2 text-[13.5px] text-muted">Try: {tries.map((t, i) => <span key={t}>{i > 0 && ' · '}<button className="font-semibold text-info hover:underline" onClick={() => ask(t)}>{t}</button></span>)}</p>
          </>
        )}
      </Card>
    </>
  )
}
