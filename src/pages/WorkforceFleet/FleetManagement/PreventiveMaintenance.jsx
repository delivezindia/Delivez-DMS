import { Badge, Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD, fT } from '@/utils/format.js'
import { SVCB, SVCKM, baseName, clsOf, daysTo, day0, mntDue, serviceDone, svBook, svcDate, toWorkshop } from './services/fleet.js'
import { ClassTabs, useFleet } from './components/parts.jsx'
import { DAY } from './components/shared.jsx'

/* ---------- Preventive maintenance ---------- */
export default function PreventiveMaintenance({ readOnly }) {
  const { V } = useFleet()
  const toast = useToast()
  const due = V.filter((f) => f.st === 'Active' && mntDue(f))
  const inm = V.filter((f) => f.st !== 'Active')
  return (
    <>
      <PageHead title={`${due.length} vehicles due, ${inm.length} in the workshop`} sub="Service due within 500 km, and insurance or fitness expiring within 30 days." />
      <ClassTabs />
      <Card title="Service schedule">
        <Table cols={['Vehicle', 'Plan', 'Next by km', 'Next by date', 'Alert', '']}>
          {V.map((f) => {
            const left = f.next - f.odo
            const dd = Math.round((svcDate(f) - day0()) / DAY)
            const isDue = left < 500 || dd < 7
            const b = SVCB[f.id]
            return (
              <tr key={f.id}>
                <Td className="font-mono text-[13.5px]">{f.id}</Td><Td>Every {SVCKM[clsOf(f)].toLocaleString('en-IN')} km or 90 days</Td>
                <Td className={left < 500 ? 'font-semibold text-accent' : ''}>{left < 0 ? `${(-left).toLocaleString('en-IN')} km overdue` : `in ${left.toLocaleString('en-IN')} km`}</Td>
                <Td className={dd < 7 ? 'font-semibold text-accent' : ''}>{fD(svcDate(f))}</Td>
                <Td>{b ? <Badge tone="g">Booked {fD(b.d)}</Badge> : isDue ? <Badge tone="r">Due</Badge> : <Badge>OK</Badge>}</Td>
                <Td>{isDue && !b && !readOnly && <Button small onClick={() => toast(svBook(f))}>Book service</Button>}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Alerts 500 km or 7 days before the service is due. Bookings go to the nearest authorised workshop.</p>
      </Card>
      <Card title="Due">
        {due.length ? (
          <Table cols={['Vehicle', 'Type', 'Reason', 'Base', '']}>
            {due.map((f) => (
              <tr key={f.id}>
                <Td className="font-mono text-[13.5px]">{f.id}</Td><Td>{f.t}</Td>
                <Td className="text-[13.5px]">{[f.next - f.odo < 500 && `Service in ${(f.next - f.odo).toLocaleString('en-IN')} km`, daysTo(f.ins) < 30 && `Insurance ${daysTo(f.ins) < 0 ? 'expired' : `in ${daysTo(f.ins)} d`}`, daysTo(f.fit) < 30 && `Fitness ${daysTo(f.fit) < 0 ? 'expired' : `in ${daysTo(f.fit)} d`}`].filter(Boolean).join(' · ')}</Td>
                <Td>{baseName(f.base)}</Td>
                <Td>{!readOnly && <Button small variant="red" onClick={() => toast(toWorkshop(f))}>Send to workshop</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>Nothing due</Empty>}
      </Card>
      <Card title="In workshop">
        {inm.length ? (
          <Table cols={['Vehicle', 'Type', 'Since', '']}>
            {inm.map((f) => <tr key={f.id}><Td className="font-mono text-[13.5px]">{f.id}</Td><Td>{f.t}</Td><Td>{f.ms ? fT(f.ms) : 'Before today'}</Td><Td>{!readOnly && <Button small variant="yellow" onClick={() => toast(serviceDone(f))}>Service done</Button>}</Td></tr>)}
          </Table>
        ) : <Empty>Workshop is empty</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Vehicles in the workshop are not offered to dispatch or resource assignment.</p>
      </Card>
    </>
  )
}
