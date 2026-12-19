import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { INTD, intApprove, intDismiss, intKey, intelCards } from './services/ai.js'
import { P, engPath, useRn, useUn } from './components/shared.jsx'

/* ---------- Delivez Intelligence ---------- */
const SAFE = [
  ['No automatic penalties', 'Productivity, fraud or quality signals never change an employee’s pay, rating or status without a supervisor’s review.'],
  ['No automatic rejection of deliveries', 'Suspected fake or out-of-range deliveries go to the approval queue; the delivery stands until a person decides.'],
  ['High-risk cargo needs review', 'Cold chain, pharma, high-value and dangerous goods decisions are never auto-applied, whatever the engine mode.'],
  ['Every decision is logged', 'Approvals and dismissals record who decided and when.'],
]
const ENGT = [['Intelligent dispatch', 'Candidate ranking, match explanation, constraints', 'dispatch'], ['Demand forecasting', 'Forecast chart, confidence range, actual comparison', 'demand'], ['Predictive ETA', 'Estimated arrival, uncertainty, delay factors', 'eta'], ['SLA risk prediction', 'At-risk shipments, time remaining, recommended action', 'sla'], ['NDR prediction', 'Risk factors and proactive customer contact', 'ndr'], ['RTO prediction', 'Return-risk queue and prevention workflow', 'rto'], ['Address intelligence', 'Original address, suggested correction, confidence', 'addr'], ['Fleet intelligence', 'Maintenance risk, utilisation, operating cost', 'fleet'], ['Workforce intelligence', 'Demand versus available duty hours', 'work'], ['Fraud intelligence', 'Suspicious events, evidence, investigator', 'fraud'], ['Network intelligence', 'Hub demand, route capacity, proposed changes', 'net'], ['Cost intelligence', 'Expensive operations, contributing factors', 'cost']]
const to = (k) => (k === 'sla' ? `${P}sla-risk-prediction` : engPath(k))

export default function Intelligence({ readOnly }) {
  const x = useNetwork()
  const rn = useRn()
  const un = useUn()
  const toast = useToast()
  const C = intelCards(x)
  return (
    <>
      <PageHead title="Delivez Intelligence" sub="Operational recommendations with their supporting evidence. Nothing is applied until a person approves it." />
      <div className="mb-4 rounded-lg border-[1.5px] border-line bg-panel p-4">
        <div className="mb-1 flex items-center justify-between gap-2"><h2 className="font-display text-xl font-bold">Delivez Intelligence</h2><span className="text-xl" aria-hidden>🧠</span></div>
        <p className="mb-3 text-[13.5px] text-muted">Recommendations from live DMS data, refreshed on every view</p>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,210px),1fr))] gap-3">
          {C.map(([k, ic, t, s, v, tone, why, risk]) => {
            const d = INTD[intKey(k)]
            return (
              <div key={k} className="flex flex-col rounded-lg border border-line bg-white p-3">
                <div className="flex flex-wrap items-start justify-between gap-2"><b>{ic} {t}</b><Badge tone={risk === 'Low' ? 'g' : 'y'}>{risk} risk</Badge></div>
                <small className="mt-1 text-muted">{s}</small>
                <p className={`my-2 font-display text-2xl font-bold ${tone === 'g' ? 'text-ok' : tone === 'r' ? 'text-accent' : 'text-warn'}`}>{v}</p>
                {why.length > 0 && <ul className="mb-3 list-disc pl-5 text-[13.5px]">{why.map((w, i) => <li key={i}>{w}</li>)}</ul>}
                <div className="mt-auto flex flex-wrap items-center gap-2">
                  {d ? <><Badge tone={d.st === 'Approved' ? 'g' : 'n'}>{d.st} by {d.by}</Badge><Link to={to(k)} className="text-sm font-semibold text-info">Open engine</Link></> : <>{!readOnly && <><Button small variant="yellow" onClick={() => toast(intApprove(k, rn, un))}>Approve</Button><Button small onClick={() => intDismiss(k, rn)}>Dismiss</Button></>}<Link to={to(k)} className="text-sm font-semibold text-info">Review evidence</Link></>}
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <Card title="Safeguards">
        <ul className="flex flex-col gap-2 text-[14px]">{SAFE.map(([b, s]) => <li key={b}><b className="text-ok">✓ {b}</b> <small className="text-muted">{s}</small></li>)}</ul>
      </Card>
      <Card title="Intelligence engines">
        <Table cols={['Engine', 'What you see', 'Screen']}>{ENGT.map(([a, b, k]) => <tr key={k}><Td><b>{a}</b></Td><Td className="text-[13.5px]">{b}</Td><Td><Link to={to(k)} className="font-semibold text-info">Open</Link></Td></tr>)}</Table>
      </Card>
    </>
  )
}
