import { STATIONS } from '@/config/scope.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { LIM, hrs, otDecide, otEntries, otExport } from './services/crew.js'
import { fD } from '@/utils/format.js'
import { say, useCrew } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveOvertime } from './components/LiveCrewTime.jsx'

/* ---------- Overtime ---------- */
function SampleOvertime({ readOnly }) {
  const { stations, user } = useCrew()
  const toast = useToast()
  const E = otEntries(stations)
  const tone = (s) => (/Approved/.test(s) ? 'g' : /Rejected/.test(s) ? 'r' : 'y')
  return (
    <>
      <PageHead title="Overtime" sub="Extra hours beyond the shift, who authorised them, and their export to the HRMS for payroll." actions={!readOnly && <Button onClick={() => say(toast, otExport())}>Export approved to HRMS</Button>} />
      <Kpis items={[
        { v: hrs(E.reduce((a, e) => a + e.ot, 0)), l: 'Overtime, last 7 days' },
        { v: E.filter((e) => /Pending|Needs/.test(e.st)).length, l: 'To authorise', tone: 'y' },
        { v: E.filter((e) => /Approved/.test(e.st) && !e.x).length, l: 'Approved, not exported' },
        { v: E.filter((e) => e.x).length, l: 'Exported', tone: 'g' },
      ]} />
      <Card title="Overtime entries">
        {E.length ? (
          <Table cols={['Employee', 'Date', 'Extra hours#', 'Authorisation', 'Payroll export', '']}>
            {E.map((e) => (
              <tr key={e.k}>
                <Td><b>{e.c.n}</b><br /><small className="text-muted">{e.c.r} · {STATIONS[e.c.stn].name}</small></Td><Td>{fD(e.d)}</Td>
                <Td num className={e.ot > LIM.ot ? 'text-accent' : ''}>{hrs(e.ot)}</Td>
                <Td><Badge tone={tone(e.st)}>{e.st}</Badge></Td>
                <Td>{e.x ? <span className="font-mono">{e.x}</span> : '—'}</Td>
                <Td className="whitespace-nowrap">{/Pending|Needs/.test(e.st) && !readOnly && <><Button small variant="primary" onClick={() => say(toast, otDecide(e, true, user))}>Authorise</Button> <Button small onClick={() => say(toast, otDecide(e, false, user))}>Reject</Button></>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No overtime</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Up to {LIM.ot} h a day can be authorised by the supervisor; more needs city operations. The DMS exports hours only, never pay amounts.</p>
      </Card>
    </>
  )
}

// api mode: the live screen (components/LiveCrewTime.jsx); otherwise the reference sample
export default function Overtime(props) {
  return USE_API ? <LiveOvertime {...props} /> : <SampleOvertime {...props} />
}
