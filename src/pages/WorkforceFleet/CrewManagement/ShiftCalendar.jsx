import { STATIONS } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { Card, PageHead, Table, Td } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { CR_UI, day0, rosGap, rosOf, wk0 } from './services/crew.js'
import { useCrew } from './components/parts.jsx'
import { DAY, SFT } from './components/shared.jsx'
import { USE_API } from '@/config/env.js'
import { LiveShiftCalendar } from './components/LiveCrewTime.jsx'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const dl = (d) => `${DAYS[(new Date(d).getDay() + 6) % 7]} ${new Date(d).getDate()}`
const LB = { M: 'Morning', E: 'Evening', N: 'Night', OFF: 'Off', LV: 'Leave' }

/* ---------- Shift calendar ---------- */
function SampleShiftCalendar() {
  const { C, stations } = useCrew()
  const v = CR_UI.cal
  if (!stations.includes(CR_UI.calh)) CR_UI.calh = stations[0] ?? ''
  const k = CR_UI.calh
  const hubSel = v !== 'Hubs' && k && (
    <select aria-label="Hub" className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" value={k} onChange={(e) => { CR_UI.calh = e.target.value; bump() }}>{stations.map((s) => <option key={s} value={s}>{STATIONS[s].name}</option>)}</select>
  )
  const days = v === 'Day' ? [day0()] : v === 'Month' ? Array.from({ length: 30 }, (_, i) => day0() + i * DAY) : Array.from({ length: 7 }, (_, i) => wk0() + i * DAY)
  const E = C.filter((c) => c.stn === k)
  return (
    <>
      <PageHead title="Shift calendar" sub={v === 'Hubs' ? 'Headcount on duty by hub for this week.' : 'Day, week, month and hub views of who works which shift.'} actions={hubSel} />
      <Segment value={v} onChange={(x) => { CR_UI.cal = x; bump() }} items={['Day', 'Week', 'Month', 'Hubs'].map((x) => [x, x])} />
      {v === 'Hubs' ? (
        <Card title="Riders on duty by hub">
          <Table empty cols={['Hub', ...Array.from({ length: 7 }, (_, i) => `${dl(wk0() + i * DAY)}#`)]}>
            {stations.map((s) => <tr key={s}><Td>{STATIONS[s].name}</Td>{Array.from({ length: 7 }, (_, i) => { const g = rosGap(s, wk0() + i * DAY); return <Td key={i} num className={g.rid < g.needR ? 'text-accent' : ''}>{g.rid}/{g.needR}</Td> })}</tr>)}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">Figures are riders on duty against the riders needed. Red means short.</p>
        </Card>
      ) : v === 'Month' ? (
        <Card title={`${STATIONS[k]?.name} · next 30 days`}>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-1.5">
            {days.map((d) => { const g = rosGap(k, d); const on = E.filter((c) => ['M', 'E', 'N'].includes(rosOf(c, d))).length; const lv = E.filter((c) => rosOf(c, d) === 'LV').length; return <div key={d} className={`rounded-lg border p-2 text-[12.5px] ${g.rid < g.needR ? 'border-accent bg-[#fde8ea]' : 'border-line'}`}><small className="block text-muted">{dl(d)}</small><b className="block text-[20px]">{on}</b><small className="text-muted">on duty{lv ? ` · ${lv} leave` : ''}</small></div> })}
          </div>
          <p className="mt-2 text-[13.5px] text-muted">Days shaded red are short of riders.</p>
        </Card>
      ) : (
        <Card title={`${STATIONS[k]?.name} · ${v === 'Day' ? fD(day0()) : 'this week'}`}>
          <Table empty cols={['Employee', ...days.map((d) => dl(d))]}>
            {E.map((c) => <tr key={c.id}><Td><b>{c.n}</b><br /><small className="text-muted">{c.r}</small></Td>{days.map((d) => { const r = rosOf(c, d); return <Td key={d} className={d === day0() ? 'bg-brand/10' : ''}><span className={`rounded-md px-1.5 py-0.5 text-[12px] font-semibold ${SFT[r]}`}>{LB[r] || r}</span></Td> })}</tr>)}
          </Table>
        </Card>
      )}
    </>
  )
}

// api mode: the live screen (components/LiveCrewTime.jsx); otherwise the reference sample
export default function ShiftCalendar(props) {
  return USE_API ? <LiveShiftCalendar {...props} /> : <SampleShiftCalendar {...props} />
}
