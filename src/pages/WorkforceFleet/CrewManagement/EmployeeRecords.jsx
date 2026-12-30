import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD, fT } from '@/utils/format.js'
import { EDOCS, day0, docOf, docVerify, empId, h01, now } from './services/crew.js'
import { useCrew } from './components/parts.jsx'
import { DAY } from './components/shared.jsx'
import { USE_API } from '@/config/env.js'
import { LiveEmployeeRecords } from './components/LiveCrew.jsx'

/* ---------- Employee records ---------- */
function SampleEmployeeRecords({ readOnly }) {
  const { C } = useCrew()
  const toast = useToast()
  const D = C.map((c) => ({ c, d: EDOCS.map(([k]) => docOf(c, k)) }))
  const bad = (x) => ['Expired', 'Rejected'].includes(x.st)
  return (
    <>
      <PageHead title="Employee records" sub="Document, licence and background verification status for every employee. The employee master and documents live in HRMS; DMS shows only verification status, never ID numbers." />
      <Kpis items={[
        { v: D.filter((x) => x.d.every((y) => ['Verified', 'Not required'].includes(y.st))).length, l: 'Fully verified', tone: 'g' },
        { v: D.filter((x) => x.d.some((y) => y.st === 'Pending')).length, l: 'Pending' },
        { v: D.filter((x) => x.d.some(bad)).length, l: 'Expired or rejected', tone: 'r' },
      ]} />
      <Card title="Verification">
        <Table empty cols={['Employee', ...EDOCS.map((e) => e[1]), '']}>
          {D.map(({ c, d }) => {
            const n = d.filter((x) => !['Verified', 'Not required'].includes(x.st)).length
            return (
              <tr key={c.id} className={d.some(bad) ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td><b>{c.n}</b><br /><small className="font-mono text-muted">{empId(c)} · {c.r} · joined {fD(day0() - Math.round(60 + h01(`${c.id}j`) * 900) * DAY)}</small></Td>
                {d.map((x, i) => <Td key={EDOCS[i][0]}><Badge tone={x.st === 'Verified' ? 'g' : x.st === 'Not required' ? 'n' : x.st === 'Pending' ? 'y' : 'r'}>{x.st}</Badge>{x.exp ? <><br /><small>till {fD(x.exp)}</small></> : null}</Td>)}
                <Td>{n > 0 && !readOnly && <Button small onClick={() => toast(docVerify(c))}>Re-verify ({n})</Button>}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Expired licence or failed police verification stops the employee from being assigned work.</p>
      </Card>
      <Card title="HRMS integration">
        <Table cols={['Direction', 'Data', 'Frequency', 'Last sync']}>
          {[['HRMS → DMS', 'Employee master, roles, stations, leave balances, payroll calendar', 'Hourly', fT(now() - 23 * 6e4)], ['DMS → HRMS', 'Verified attendance and identity check-ins', 'Every 15 min', fT(now() - 6 * 6e4)], ['DMS → HRMS', 'Hours, overtime, duty-limit breaches', 'Daily 23:30', fT(day0() - 30 * 6e4)], ['DMS → HRMS', 'Locked payroll inputs per cycle', 'Per cycle', fT(day0() - 2 * DAY)], ['DMS → HRMS', 'Training, incidents, asset issue and loss', 'Daily', fT(day0() - 25 * 6e4)]].map((r) => <tr key={r[1]}><Td><b>{r[0]}</b></Td><Td>{r[1]}</Td><Td>{r[2]}</Td><Td>{r[3]}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Payroll, statutory contributions and personal documents are managed only in HRMS.</p>
      </Card>
    </>
  )
}

// api mode: the live screen (components/LiveCrew.jsx); otherwise the reference sample
export default function EmployeeRecords(props) {
  return USE_API ? <LiveEmployeeRecords {...props} /> : <SampleEmployeeRecords {...props} />
}
