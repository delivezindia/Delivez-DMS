import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { ESC, sosAck, sosCrew, sosEsc, sosLv, sosOk, sosSim } from './services/security.js'
import { sosList } from '@/pages/WorkforceFleet/CrewManagement/services/crew.js'
import { ago, say, useMe } from './components/shared.jsx'

/* ---------- Emergency response ---------- */
export default function EmergencyResponse({ readOnly }) {
  const { stations } = useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const L = sosList().filter((s) => stations.includes(sosCrew(s)?.stn)).slice().reverse()
  return (
    <>
      <PageHead title="Emergency response" sub="Crew SOS with automatic escalation: station supervisor first, city operations head after 10 minutes, national control tower and 112 after 20 minutes." actions={!readOnly && <Button variant="red" onClick={() => say(toast, sosSim(stations, by))}>Simulate SOS</Button>} />
      <Kpis items={[{ v: L.filter((s) => s.st === 'Active').length, l: 'Waiting for response', tone: 'r' }, { v: L.filter((s) => s.st === 'Help on the way').length, l: 'Help on the way', tone: 'y' }, { v: L.filter((s) => s.st === 'Resolved').length, l: 'Resolved', tone: 'g' }]} />
      <Card title="Alerts">
        {L.length ? (
          <Table cols={['Alert', 'Employee', 'Where', 'Raised', 'Escalation', 'Status', '']}>
            {L.map((s) => {
              const lv = sosLv(s)
              return (
                <tr key={s.id} className={s.st === 'Active' ? 'bg-accent/5' : ''}>
                  <Td className="font-mono">{s.id}</Td>
                  <Td><b>{sosCrew(s)?.n ?? s.c}</b><br /><small className="text-muted">{s.why}</small></Td>
                  <Td>{s.loc}</Td>
                  <Td className="whitespace-nowrap">{ago(s.t)}</Td>
                  <Td><div className="flex flex-wrap gap-1">{ESC.map((e, i) => <span key={i} className={`rounded-md border px-1.5 text-xs ${i <= lv ? 'border-accent font-semibold text-accent' : 'border-line text-muted'}`}>{i + 1}. {e[1]} · +{e[0]} min</span>)}</div></Td>
                  <Td><Badge tone={s.st === 'Resolved' ? 'g' : s.st === 'Active' ? 'r' : 'y'}>{s.st}</Badge></Td>
                  <Td>{!readOnly && s.st !== 'Resolved' && (
                    <div className="flex flex-col items-start gap-1">
                      {s.st === 'Active' && <Button small variant="red" onClick={() => say(toast, sosAck(s, by))}>Acknowledge</Button>}
                      {lv < 2 && <Button small onClick={() => say(toast, sosEsc(s, by))}>Escalate now</Button>}
                      <Button small onClick={() => say(toast, sosOk(s, by))}>Resolve</Button>
                    </div>
                  )}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No SOS alerts in this scope</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Escalation stops climbing once someone acknowledges. The same alerts appear in <Link className="font-semibold underline" to="/crew-management/safety-management">Crew › Safety management</Link>.</p>
      </Card>
    </>
  )
}
