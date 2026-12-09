import { STATIONS } from '@/config/scope.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { LIM, hrs, otDecide, otEntries, otExport } from './services/crew.js'
import { CrewLink, say, useCrew } from './components/parts.jsx'
import { dLabel } from './components/shared.jsx'

/* ---------- Overtime ---------- */
export default function Overtime({ readOnly }) {
  const { stations, user } = useCrew()
  const toast = useToast()
  const E = otEntries(stations)
  const tone = (s) => (/Approved/.test(s) ? 'g' : s === 'Rejected' ? 'r' : 'y')
  return (
    <>
      <PageHead title="Overtime" sub="Extra hours beyond the shift, who authorised them, and their export to the HRMS for payroll." actions={!readOnly && <Button variant="yellow" onClick={() => say(toast, otExport(E))}>Export approved to HRMS</Button>} />
      <Kpis items={[
        { v: hrs(E.reduce((a, e) => a + e.ot, 0)), l: 'Overtime, last 7 days' },
        { v: E.filter((e) => /Pending|Needs/.test(e.st)).length, l: 'To authorise' },
        { v: E.filter((e) => /Approved/.test(e.st) && !e.x).length, l: 'Approved, not exported' },
        { v: E.filter((e) => e.x).length, l: 'Exported' },
      ]} />
      <Card title="Overtime entries">
        {E.length ? (
          <Table cols={['Employee', 'Date', 'Extra hours#', 'Authorisation', 'Payroll export', '']}>
            {E.map((e) => (
              <tr key={e.k}>
                <Td><CrewLink c={e.c} /><br /><small className="text-muted">{STATIONS[e.c.stn].name}</small></Td><Td>{dLabel(e.d)}</Td>
                <Td num className={e.ot > LIM.ot ? 'font-semibold text-accent' : ''}>{hrs(e.ot)}</Td>
                <Td><Badge tone={tone(e.st)}>{e.st}</Badge>{e.by && <><br /><small className="text-muted">{e.by}</small></>}</Td>
                <Td className="font-mono text-[13px]">{e.x || '—'}</Td>
                <Td className="whitespace-nowrap">{/Pending|Needs/.test(e.st) && !readOnly && <><Button small variant="primary" onClick={() => say(toast, otDecide(e, true, user))}>Authorise</Button> <Button small onClick={() => say(toast, otDecide(e, false, user))}>Reject</Button></>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No overtime in the last 7 days</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Up to {LIM.ot} h a day can be authorised by the supervisor; more needs city operations. The DMS exports hours only, never pay amounts.</p>
      </Card>
    </>
  )
}
