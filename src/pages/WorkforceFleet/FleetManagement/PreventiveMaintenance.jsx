import { STATIONS } from '@/config/scope.js'
import { Badge, Button, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD, fT, fmtN } from '@/utils/format.js'
import { SVCB, SVCKM, clsOf, daysTo, day0, mntDue, serviceDone, svBook, svcDate, toWorkshop } from './services/fleet.js'
import { ClassTabs, useFleet } from './components/parts.jsx'
import { DAY } from './components/shared.jsx'
import { USE_API } from '@/config/env.js'
import { LivePreventiveMaintenance } from './components/LiveFleetOps.jsx'

/* ---------- Preventive maintenance ---------- */
function SamplePreventiveMaintenance({ readOnly }) {
  const { V } = useFleet()
  const { V: ALL } = useFleet(false)
  const toast = useToast()
  const due = ALL.filter((f) => f.st !== 'Maintenance' && mntDue(f))
  const inm = ALL.filter((f) => f.st === 'Maintenance')
  const R = V.map((f) => ({ f, km: f.next - f.odo, dd: Math.round((svcDate(f) - day0()) / DAY) })).sort((a, b) => Math.min(a.km / 50, a.dd) - Math.min(b.km / 50, b.dd))
  return (
    <>
      <PageHead title={`${due.length} vehicles due, ${inm.length} in the workshop`} sub="Service due within 500 km, and insurance or fitness expiring within 30 days." />
      <ClassTabs />
      <Card title="Service schedule">
        <Table cols={['Vehicle', 'Plan', 'Next by km', 'Next by date', 'Alert', '']} empty>
          {R.map(({ f, km: left, dd }) => {
            const isDue = left < 500 || dd < 7
            const b = SVCB[f.id]
            return (
              <tr key={f.id} className={left < 0 || dd < 0 ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td className="font-mono text-[13.5px]">{f.id}<br /><small className="font-sans text-muted">{f.t}</small></Td><Td><small>Every {fmtN(SVCKM[clsOf(f)])} km or 90 days</small></Td>
                <Td className={left < 500 ? 'font-semibold text-accent' : ''}>{left < 0 ? `${fmtN(-left)} km overdue` : `in ${fmtN(left)} km`}</Td>
                <Td className={dd < 7 ? 'font-semibold text-accent' : ''}>{fD(svcDate(f))}{dd < 0 ? ' · overdue' : ''}</Td>
                <Td>{b ? <Badge tone="g">Booked {fD(b.d)}</Badge> : isDue ? <Badge tone="r">Due</Badge> : <Badge>OK</Badge>}</Td>
                <Td>{isDue && !b && !readOnly && <Button small onClick={() => toast(svBook(f))}>Book service</Button>}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Alerts 500 km or 7 days before the service is due. Bookings go to the nearest authorised workshop.</p>
      </Card>
      <Card title="Due">
          <Table empty cols={['Vehicle', 'Type', 'Reason', 'Base', '']}>
            {due.map((f) => (
              <tr key={f.id}>
                <Td className="font-mono text-[13.5px]">{f.id}</Td><Td>{f.t}</Td>
                <Td className="text-[13.5px]">{[f.next - f.odo < 500 && `Service in ${Math.max(0, f.next - f.odo)} km`, daysTo(f.ins) < 30 && `Insurance ${daysTo(f.ins) < 0 ? 'expired' : `in ${daysTo(f.ins)} d`}`, daysTo(f.fit) < 30 && `Fitness ${daysTo(f.fit) < 0 ? 'expired' : `in ${daysTo(f.fit)} d`}`].filter(Boolean).join(' · ')}</Td>
                <Td>{STATIONS[f.base]?.name ?? f.base}</Td>
                <Td>{!readOnly && <Button small variant="primary" onClick={() => toast(toWorkshop(f))}>Send to workshop</Button>}</Td>
              </tr>
            ))}
          </Table>
      </Card>
      <Card title="In workshop">
          <Table empty cols={['Vehicle', 'Type', 'Since', '']}>
            {inm.map((f) => <tr key={f.id}><Td className="font-mono text-[13.5px]">{f.id}</Td><Td>{f.t}</Td><Td>{f.ms ? fT(f.ms) : '—'}</Td><Td>{!readOnly && <Button small variant="yellow" onClick={() => toast(serviceDone(f))}>Service done</Button>}</Td></tr>)}
          </Table>
      </Card>
    </>
  )
}

// api mode: the live screen (components/LiveFleetOps.jsx); otherwise the reference sample
export default function PreventiveMaintenance(props) {
  return USE_API ? <LivePreventiveMaintenance {...props} /> : <SamplePreventiveMaintenance {...props} />
}
