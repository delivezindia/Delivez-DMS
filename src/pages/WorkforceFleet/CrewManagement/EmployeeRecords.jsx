import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { EDOCS, docOf, docVerify, empId, joinOf } from './services/crew.js'
import { CrewLink, useCrew } from './components/parts.jsx'

/* ---------- Employee records ---------- */
export default function EmployeeRecords({ readOnly }) {
  const { C } = useCrew()
  const toast = useToast()
  const D = C.map((c) => ({ c, d: EDOCS.map(([k]) => docOf(c, k)) }))
  const bad = (x) => ['Expired', 'Rejected'].includes(x.st)
  return (
    <>
      <PageHead title="Employee records" sub="Document, licence and background verification status for every employee. The employee master and documents live in HRMS; DMS shows only verification status, never ID numbers." />
      <Kpis items={[
        { v: D.filter((x) => x.d.every((y) => ['Verified', 'Not required'].includes(y.st))).length, l: 'Fully verified' },
        { v: D.filter((x) => x.d.some((y) => y.st === 'Pending')).length, l: 'Pending' },
        { v: D.filter((x) => x.d.some(bad)).length, l: 'Expired or rejected', tone: 'r' },
      ]} />
      <Card title="Verification">
        <Table cols={['Employee', ...EDOCS.map((e) => e[1]), '']}>
          {D.map(({ c, d }) => {
            const n = d.filter((x) => !['Verified', 'Not required'].includes(x.st)).length
            return (
              <tr key={c.id}>
                <Td><CrewLink c={c} /><br /><small className="text-muted"><span className="font-mono">{empId(c)}</span> · {c.r} · joined {fD(joinOf(c))}</small></Td>
                {d.map((x, i) => <Td key={EDOCS[i][0]}><Badge tone={x.st === 'Verified' ? 'g' : x.st === 'Not required' ? 'n' : x.st === 'Pending' ? 'y' : 'r'}>{x.st}</Badge>{x.exp && <><br /><small className="text-muted">till {fD(x.exp)}</small></>}</Td>)}
                <Td>{n > 0 && !readOnly && <Button small onClick={() => toast(docVerify(c))}>Re-verify ({n})</Button>}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">An expired driving licence stops the rider from being assigned work in dispatch.</p>
      </Card>
      <Card title="HRMS integration">
        <Table cols={['Direction', 'Data', 'Frequency', 'Last sync']}>
          {[['HRMS → DMS', 'Employee master, designation, hub, reporting line', 'Every 15 min', '10 min ago'], ['HRMS → DMS', 'Document verification status', 'Hourly', '42 min ago'], ['DMS → HRMS', 'Verified attendance, overtime hours', 'Daily 23:30', 'Yesterday 23:30'], ['DMS → HRMS', 'Incentive bands, allowance eligibility', 'Per payroll cycle', 'Last cycle']].map((r) => <tr key={r[1]}>{r.map((x) => <Td key={x}>{x}</Td>)}</tr>)}
        </Table>
      </Card>
    </>
  )
}
