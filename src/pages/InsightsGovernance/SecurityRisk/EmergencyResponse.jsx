import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { ESC, sosAck, sosCrew, sosEsc, sosLv, sosOk, sosSim } from './services/security.js'
import { sosList } from '@/pages/WorkforceFleet/CrewManagement/services/crew.js'
import { ago, say, useBy } from './components/shared.jsx'

/* ---------- Emergency response ---------- */
export default function EmergencyResponse({ readOnly }) {
  const { stations } = useNetwork()
  const by = useBy()
  const toast = useToast()
  const L = sosList().slice().reverse()
  return (
    <>
      <PageHead title="Emergency response" sub="Crew SOS with automatic escalation: station supervisor first, city operations head after 10 minutes, national control tower and 112 after 20 minutes." actions={!readOnly && <Button variant="red" onClick={() => say(toast, sosSim(stations, by))}>Simulate SOS</Button>} />
      <Kpis items={[{ v: L.filter((s) => s.st !== 'Resolved').length, l: 'Active', tone: 'r' }, { v: L.filter((s) => s.st === 'Resolved').length, l: 'Resolved' }]} />
      <Card title="Alerts">
        <Table empty cols={['Alert', 'Employee', 'Where', 'Raised', 'Escalation', 'Status', '']}>
          {L.map((s) => {
            const lv = sosLv(s)
            return (
              <tr key={s.id} className={s.st === 'Active' ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td className="font-mono">{s.id}</Td>
                <Td><b>{sosCrew(s)?.n ?? '—'}</b></Td>
                <Td>{s.loc}</Td>
                <Td className="whitespace-nowrap">{ago(s.t)}</Td>
                <Td><div className="flex flex-wrap gap-1">{ESC.map((e, i) => <span key={i} className={`rounded-md border px-1.5 text-xs font-semibold ${i <= lv ? 'border-transparent bg-[#fde2e2] text-accent' : 'border-line'}`}>{i + 1}. {e[1]}{e[0] ? ` · +${e[0]} min` : ''}</span>)}</div></Td>
                <Td><Badge tone={s.st === 'Resolved' ? 'g' : s.st === 'Active' ? 'r' : 'y'}>{s.st}</Badge></Td>
                <Td>{!readOnly && s.st !== 'Resolved' && (
                  <div className="flex gap-1.5">
                    {s.st === 'Active' && <Button small variant="primary" onClick={() => say(toast, sosAck(s, by))}>Acknowledge</Button>}
                    {lv < 2 && <Button small variant="red" onClick={() => say(toast, sosEsc(s, by))}>Escalate now</Button>}
                    <Button small onClick={() => say(toast, sosOk(s, by))}>Resolve</Button>
                  </div>
                )}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}
