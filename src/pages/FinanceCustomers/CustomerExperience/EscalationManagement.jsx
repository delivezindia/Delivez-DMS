import { fo } from '@/data/hub.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { ELV, PRI, tickets, tkEsc, tkLv, tkOpen } from './services/cx.js'

/* ---------- Escalation management ---------- */
export default function EscalationManagement({ readOnly }) {
  useNetwork()
  const toast = useToast()
  const T = tickets().filter((t) => tkOpen(t) && tkLv(t) > 0).sort((a, b) => tkLv(b) - tkLv(a))
  return (
    <>
      <PageHead title="Escalation management" sub="Open complaints move up a level automatically as they use up their deadline, and can be escalated by hand." />
      <Card title="Escalation matrix">
        <Table cols={['Level', 'When', ...Object.keys(PRI)]}>
          {ELV.map((l, i) => { const f = [0, 0.5, 1, 2][i]; return <tr key={l}><Td><b>{l}</b></Td><Td className="text-[13.5px]">{i === 0 ? 'On creation' : `After ${f * 100}% of the deadline`}</Td>{Object.entries(PRI).map(([p, h]) => <Td key={p}>{i === 0 ? 'Immediately' : `${h * f} h`}</Td>)}</tr> })}
        </Table>
      </Card>
      <Card title={`${T.length} escalated tickets`}>
        {T.length ? (
          <Table cols={['Ticket', 'Shipment', 'Category', 'Priority', 'Opened', 'Level', '']}>
            {T.map((t) => <tr key={t.id}><Td className="font-mono">{t.id}</Td><Td>{fo(t.o) && <AwbLink o={fo(t.o)} />}</Td><Td className="text-[13.5px]">{t.cat}</Td><Td><Badge tone={t.pri === 'P1' ? 'r' : 'y'}>{t.pri}</Badge></Td><Td>{fT(t.t)}</Td><Td><Badge tone={tkLv(t) >= 2 ? 'r' : 'y'}>{ELV[tkLv(t)]}</Badge></Td><Td>{!readOnly && tkLv(t) < 3 && <Button small onClick={() => toast(tkEsc(t))}>Escalate now</Button>}</Td></tr>)}
          </Table>
        ) : <Empty>No escalated tickets</Empty>}
      </Card>
    </>
  )
}
