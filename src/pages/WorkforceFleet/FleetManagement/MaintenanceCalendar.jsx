import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { JOBS, WKS, clsOf, day0, h01, svcDate } from './services/fleet.js'
import { say, useFleet } from './components/parts.jsx'
import { DAY, JobModal } from './components/shared.jsx'
import { USE_API } from '@/config/env.js'
import { LiveMaintenanceCalendar } from './components/LiveFleetOps.jsx'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const dLabel = (d) => `${DAYS[(new Date(d).getDay() + 6) % 7]} ${new Date(d).getDate()}`

/* ---------- Maintenance calendar ---------- */
function SampleMaintenanceCalendar({ readOnly }) {
  const { V } = useFleet(false)
  const navigate = useNavigate()
  const toast = useToast()
  const [dlg, setDlg] = useState(null)
  const ev = V.map((f) => ({ f, d: Math.max(day0(), svcDate(f)), over: svcDate(f) < day0(), wk: WKS[Math.floor(h01(`${f.id}wk`) * 2)], dn: clsOf(f) === '2W' ? 4 : clsOf(f) === 'T32' ? 16 : 8 })).filter((x) => x.d < day0() + 28 * DAY).sort((a, b) => a.d - b.d)
  const days = Array.from({ length: 28 }, (_, i) => day0() + i * DAY)
  const open = JOBS.filter((j) => j.st !== 'Closed').length
  return (
    <>
      <PageHead title="Maintenance calendar" sub="Scheduled services over the next four weeks, with workshop and expected downtime." />
      <Kpis items={[{ v: ev.filter((x) => x.over).length, l: 'Overdue', tone: ev.some((x) => x.over) ? 'r' : undefined }, { v: ev.filter((x) => x.d < day0() + 7 * DAY).length, l: 'Due this week' }, { v: open, l: 'In workshop now', to: '/fleet-management/service-job-cards' }, { v: `${ev.reduce((a, x) => a + x.dn, 0)} h`, l: 'Planned downtime' }]} />
      <Card title="Next four weeks">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-1.5">
          {days.map((d) => {
            const E = ev.filter((x) => x.d >= d && x.d < d + DAY)
            return (
              <div key={d} className={`min-h-[70px] rounded-lg border p-2 text-[12px] ${E.some((x) => x.over) ? 'border-accent bg-[#fde8ea]' : 'border-line'}`}>
                <b>{dLabel(d)}</b>
                {E.slice(0, 3).map((x) => <div key={x.f.id} className="font-mono">{x.f.id.split(' ').at(-1)}</div>)}
                {E.length > 3 && <small className="text-muted">+{E.length - 3}</small>}
              </div>
            )
          })}
        </div>
      </Card>
      <Card title="Scheduled service">
          <Table empty cols={['Vehicle', 'Due', 'Workshop', 'Downtime#', '']}>
            {ev.map((x) => (
              <tr key={x.f.id} className={x.over ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td className="font-mono text-[13.5px]">{x.f.id}<br /><small className="font-sans text-muted">{x.f.t}</small></Td>
                <Td className={x.over ? 'font-semibold text-accent' : ''}>{x.over ? 'Overdue' : fD(x.d)}</Td><Td>{x.wk}</Td><Td num>{x.dn} h</Td>
                <Td>{!readOnly && <Button small onClick={() => setDlg({ v: x.f.id, fault: 'Periodic service', wk: WKS[0] })}>Open job card</Button>}</Td>
              </tr>
            ))}
          </Table>
      </Card>
      {dlg && <JobModal dlg={dlg} setDlg={setDlg} V={V} onDone={(r) => { say(toast, r); if (r.id) navigate('/fleet-management/service-job-cards') }} />}
    </>
  )
}

// api mode: the live screen (components/LiveFleetOps.jsx); otherwise the reference sample
export default function MaintenanceCalendar(props) {
  return USE_API ? <LiveMaintenanceCalendar {...props} /> : <SampleMaintenanceCalendar {...props} />
}
