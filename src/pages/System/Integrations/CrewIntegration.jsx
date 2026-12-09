import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Card, Kpis, Table, Td, useToast } from '@/components/ui'
import { attOf, crew } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { HRSYNC, hrPush } from './services/integrations.js'
import { Adapter, FailNote, ago, say, useMe } from './components/shared.jsx'

/* ---------- Crew (HRMS) ---------- */
export default function CrewIntegration({ readOnly }) {
  const { stations } = useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const C = crew().filter((c) => stations.includes(c.stn))
  const A = C.reduce((g, c) => ((g[attOf(c)] = (g[attOf(c)] || 0) + 1), g), {})
  return (
    <Adapter k="hrms" title="Crew and HR system" sub="Crew master comes from HRMS; DMS sends back daily attendance and shifts for payroll." readOnly={readOnly} actions={!readOnly && <Button small variant="yellow" onClick={() => say(toast, hrPush(C, by))}>Push today's attendance</Button>}>
      <Kpis items={[{ v: C.length, l: 'Crew in scope', to: '/crew-management/crew-directory' }, { v: A.Present ?? 0, l: 'Present today', tone: 'g' }, { v: (A.Absent ?? 0) + (A['On leave'] ?? 0), l: 'Absent or on leave', tone: 'y' }, { v: ago(HRSYNC.t), l: `Last attendance push · ${HRSYNC.n} rows` }]} />
      <FailNote k="hrms" />
      <Card title="Attendance sent today">
        <Table cols={['Status', 'Crew#']}>
          {Object.entries(A).map(([s, n]) => <tr key={s}><Td>{s}</Td><Td num>{n}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Attendance comes from <Link className="font-semibold underline" to="/crew-management/attendance-monitor">Crew › Attendance monitor</Link>; payroll checks are in <Link className="font-semibold underline" to="/crew-management/payroll-reconciliation">Payroll reconciliation</Link>. Last push by {HRSYNC.by}.</p>
      </Card>
    </Adapter>
  )
}
