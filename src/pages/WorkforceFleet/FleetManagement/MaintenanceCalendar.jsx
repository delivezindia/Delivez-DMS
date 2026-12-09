import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { JOBS, WKS, clsOf, day0, svcDate } from './services/fleet.js'
import { say, useFleet } from './components/parts.jsx'
import { DAY, JobModal } from './components/shared.jsx'

const dLabel = (d) => new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })

/* ---------- Maintenance calendar ---------- */
export default function MaintenanceCalendar({ readOnly }) {
  const { V } = useFleet()
  const navigate = useNavigate()
  const toast = useToast()
  const [dlg, setDlg] = useState(null)
  const ev = V.map((f) => ({ f, d: Math.max(day0(), svcDate(f)), over: svcDate(f) < day0(), wk: WKS[f.id.length % 2], dn: clsOf(f) === '2W' ? 4 : clsOf(f) === 'T32' ? 16 : 8 })).filter((x) => x.d < day0() + 28 * DAY).sort((a, b) => a.d - b.d)
  const days = Array.from({ length: 28 }, (_, i) => day0() + i * DAY)
  const open = JOBS.filter((j) => j.st !== 'Closed').length
  return (
    <>
      <PageHead title="Maintenance calendar" sub="Scheduled services over the next four weeks, with workshop and expected downtime." />
      <Kpis items={[{ v: ev.filter((x) => x.over).length, l: 'Overdue', tone: 'r' }, { v: ev.filter((x) => x.d < day0() + 7 * DAY).length, l: 'Due this week' }, { v: open, l: 'In workshop now', to: '/fleet-management/service-job-cards' }, { v: `${ev.reduce((a, x) => a + x.dn, 0)} h`, l: 'Planned downtime' }]} />
      <Card title="Next four weeks">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-1.5">
          {days.map((d) => {
            const E = ev.filter((x) => x.d === d)
            return (
              <div key={d} className={`min-h-[70px] rounded-lg border p-2 text-[12px] ${E.some((x) => x.over) ? 'border-accent bg-[#fdeff0]' : 'border-line'}`}>
                <b>{dLabel(d)}</b>
                {E.slice(0, 3).map((x) => <div key={x.f.id} className="font-mono">{x.f.id.split(' ').at(-1)}</div>)}
                {E.length > 3 && <small className="text-muted">+{E.length - 3}</small>}
              </div>
            )
          })}
        </div>
      </Card>
      <Card title="Scheduled service">
        {ev.length ? (
          <Table cols={['Vehicle', 'Due', 'Workshop', 'Downtime#', '']}>
            {ev.map((x) => (
              <tr key={x.f.id}>
                <Td className="font-mono text-[13.5px]">{x.f.id}<br /><small className="font-sans text-muted">{x.f.t}</small></Td>
                <Td className={x.over ? 'font-semibold text-accent' : ''}>{x.over ? 'Overdue' : fD(x.d)}</Td><Td>{x.wk}</Td><Td num>{x.dn} h</Td>
                <Td>{!readOnly && x.f.st === 'Active' && <Button small onClick={() => setDlg({ v: x.f.id, fault: 'Periodic service', wk: x.wk })}>Open job card</Button>}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No services in the next four weeks</Empty>}
      </Card>
      {dlg && <JobModal dlg={dlg} setDlg={setDlg} V={V} onDone={(r) => { say(toast, r); if (r.id) navigate('/fleet-management/service-job-cards') }} />}
    </>
  )
}
