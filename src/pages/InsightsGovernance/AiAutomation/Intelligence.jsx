import { Link } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { AIN, INTD, intApprove, intDismiss, intKey, intelCards } from './services/ai.js'
import { P, engPath, say } from './components/shared.jsx'

/* ---------- Delivez Intelligence ---------- */
const ENGT = [['dispatch', 'Best rider and vehicle for each waiting shipment'], ['demand', '7-day volume forecast against rider capacity'], ['eta', 'Arrival windows and late-arrival warnings'], ['sla', 'Shipments likely to miss their promised time'], ['ndr', 'Recovery action for each failed delivery'], ['rto', 'Return risk with reasons'], ['addr', 'Incomplete addresses and suggested fixes'], ['fleet', 'Vehicles likely to break down'], ['work', 'Rider shortfall for the next 3 days'], ['fraud', 'Cash shortages, too-fast deliveries, serial returners'], ['net', 'Where a new satellite station would help'], ['cost', 'Under-filled trucks and repeat attempts']]

export default function Intelligence({ readOnly }) {
  const x = useNetwork()
  const { user } = useAuth()
  const toast = useToast()
  const C = intelCards(x)
  return (
    <>
      <PageHead title="Delivez Intelligence" sub="Operational recommendations with their supporting evidence. Approving a card sends that engine's recommendations to the approval queue; nothing is applied until a person approves it there." />
      <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,200px),1fr))] gap-3">
        {C.map(([k, t, s, v, tone, why, L]) => {
          const d = INTD[intKey(k)]
          return (
            <Card key={k} title={t}>
              <p className="-mt-1 text-[13.5px] text-muted">{s}</p>
              <p className={`my-2 font-display text-2xl font-bold ${tone === 'g' ? 'text-ok' : tone === 'r' ? 'text-accent' : 'text-warn'}`}>{v}</p>
              <ul className="mb-3 flex flex-col gap-1 text-[13.5px]">{why.map((w, i) => <li key={i}>· {w}</li>)}</ul>
              <div className="flex flex-wrap items-center gap-2">
                {d ? <Badge tone={d.st === 'Approved' ? 'g' : 'n'}>{d.st} by {d.by}{d.n != null ? ` · ${d.n} sent` : ''}</Badge> : !readOnly && <><Button small variant="yellow" disabled={!L.length} onClick={() => say(toast, intApprove(k, L, user))}>Approve</Button><Button small onClick={() => intDismiss(k, user)}>Dismiss</Button></>}
                <Link to={engPath(k)} className="text-sm font-semibold text-info">Review evidence →</Link>
              </div>
            </Card>
          )
        })}
      </div>
      <Card title="Safeguards">
        <ul className="flex flex-col gap-1 text-[14px]"><li>· No automatic penalties for crew</li><li>· No automatic rejection of deliveries</li><li>· High-risk actions always need a second person</li><li>· Every applied action is logged in the approval queue's audit log</li></ul>
      </Card>
      <Card title="Intelligence engines">
        <Table cols={['Engine', 'What you see', '']}>{ENGT.map(([k, w]) => <tr key={k}><Td><b>{k === 'sla' ? 'SLA risk prediction' : AIN[k]}</b></Td><Td className="text-[14px]">{w}</Td><Td><Link to={k === 'sla' ? `${P}sla-risk-prediction` : engPath(k)} className="font-semibold text-info">Open</Link></Td></tr>)}</Table>
      </Card>
    </>
  )
}
