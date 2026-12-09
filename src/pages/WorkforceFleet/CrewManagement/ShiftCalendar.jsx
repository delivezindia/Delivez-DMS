import { STATIONS } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { Card, PageHead, Table, Td } from '@/components/ui'
import { CR_UI, SHC, day0, lvOn, rosGap, rosOf, wk0 } from './services/crew.js'
import { useCrew } from './components/parts.jsx'
import { DAY, SFT, dLabel } from './components/shared.jsx'

/* ---------- Shift calendar ---------- */
export default function ShiftCalendar() {
  const { C, stations } = useCrew()
  const v = CR_UI.cal
  if (!stations.includes(CR_UI.calh)) CR_UI.calh = stations[0] ?? ''
  const k = CR_UI.calh
  const hubSel = v !== 'Hubs' && k && (
    <label className="flex flex-col gap-1 text-[13.5px] text-muted">Hub<select className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" value={k} onChange={(e) => { CR_UI.calh = e.target.value; bump() }}>{stations.map((s) => <option key={s} value={s}>{STATIONS[s].name}</option>)}</select></label>
  )
  const days = v === 'Day' ? [day0()] : v === 'Month' ? Array.from({ length: 30 }, (_, i) => day0() + i * DAY) : Array.from({ length: 7 }, (_, i) => wk0() + i * DAY)
  const E = C.filter((c) => c.stn === k)
  return (
    <>
      <PageHead title="Shift calendar" sub={v === 'Hubs' ? 'Headcount on duty by hub for this week.' : 'Day, week, month and hub views of who works which shift.'} actions={hubSel} />
      <Segment value={v} onChange={(x) => { CR_UI.cal = x; bump() }} items={['Day', 'Week', 'Month', 'Hubs'].map((x) => [x, x])} />
      {v === 'Hubs' ? (
        <Card title="Riders on duty by hub">
          <Table cols={['Hub', ...Array.from({ length: 7 }, (_, i) => dLabel(wk0() + i * DAY))]}>
            {stations.map((s) => <tr key={s}><Td>{STATIONS[s].name}</Td>{Array.from({ length: 7 }, (_, i) => { const g = rosGap(s, wk0() + i * DAY); return <Td key={i} className={g.rid < g.needR ? 'font-semibold text-accent' : ''}>{g.rid}/{g.needR}</Td> })}</tr>)}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">Figures are riders on duty against the riders needed. Red means short.</p>
        </Card>
      ) : v === 'Month' ? (
        <Card title={`${STATIONS[k]?.name} · next 30 days`}>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-1.5">
            {days.map((d) => { const g = rosGap(k, d); const lv = E.filter((c) => lvOn(c, d)).length; return <div key={d} className={`rounded-lg border p-2 text-[12.5px] ${g.rid < g.needR ? 'border-accent bg-[#fdeff0]' : 'border-line'}`}><b>{dLabel(d)}</b><br />{g.rid + g.sup} on duty{lv ? ` · ${lv} leave` : ''}</div> })}
          </div>
          <p className="mt-2 text-[13.5px] text-muted">Days shaded red are short of riders.</p>
        </Card>
      ) : (
        <Card title={STATIONS[k]?.name}>
          <Table cols={['Employee', ...days.map((d) => dLabel(d))]}>
            {E.map((c) => <tr key={c.id}><Td>{c.n}<br /><small className="text-muted">{c.r}</small></Td>{days.map((d) => { const r = rosOf(c, d); return <Td key={d} className={d === day0() ? 'bg-brand/10' : ''}><span className={`rounded-md px-1.5 py-0.5 text-[12px] font-semibold ${SFT[r]}`}>{SHC[r]}</span></Td> })}</tr>)}
          </Table>
        </Card>
      )}
    </>
  )
}
