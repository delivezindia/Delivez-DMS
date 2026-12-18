import { useNetwork } from '@/hooks/useNetwork.js'
import { lcAgo } from '@/pages/OrderToDelivery/CourierBags/components/parts.jsx'
import { Badge, Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { ELV, PRI, tickets, tkEsc, tkLv, tkOpen } from './services/cx.js'
import { RED, usePriv } from './components/shared.jsx'

const WHEN = ['On creation', '50% of SLA used', 'SLA breached', 'Twice the SLA']

/* ---------- Escalation management ---------- */
export default function EscalationManagement({ readOnly }) {
  useNetwork()
  const { by } = usePriv()
  const toast = useToast()
  const T = tickets().filter((t) => tkLv(t) > 0).sort((a, b) => tkLv(b) - tkLv(a))
  return (
    <>
      <PageHead title="Escalation management" sub="Tickets climb automatically as their SLA runs out: supervisor at 50%, city head at 100%, head of customer experience at 200%." />
      <Card title="Escalation matrix">
        <Table cols={['Level', 'Who', 'When', ...Object.keys(PRI)]}>
          {ELV.map((l, i) => <tr key={l}><Td><b>{l.split(' · ')[0]}</b></Td><Td>{l.split(' · ')[1]}</Td><Td>{WHEN[i]}</Td>{Object.entries(PRI).map(([p, h]) => <Td key={p}>{[0, 0.5, 1, 2][i] * h} h</Td>)}</tr>)}
        </Table>
      </Card>
      <Card title={`Escalated tickets · ${T.length}`}>
        <Table empty cols={['Ticket', 'Category', 'Priority', 'Age', 'Level', '']}>
          {T.map((t) => (
            <tr key={t.id} className={tkLv(t) >= 2 ? RED : ''}>
              <Td className="font-mono">{t.id}</Td><Td>{t.cat}</Td><Td>{t.pri}</Td><Td>{lcAgo(t.t)}</Td><Td><Badge tone={tkLv(t) >= 2 ? 'r' : 'y'}>{ELV[tkLv(t)]}</Badge></Td>
              <Td>{!readOnly && tkLv(t) < 3 && tkOpen(t) && <Button small onClick={() => toast(tkEsc(t, by))}>Escalate now</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
