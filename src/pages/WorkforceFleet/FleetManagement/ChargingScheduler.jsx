import { SHH, crew, rLoad, shiftOf } from '@/pages/WorkforceFleet/CrewManagement/services/crew.js'
import { Badge, Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { CHS, chsBook, clsOf, day0, fInfo, isEV, now } from './services/fleet.js'
import { Bar, useFleet } from './components/parts.jsx'
import { hm } from './components/shared.jsx'

const ORD = ['Not ready', 'Will be ready', 'Ready']
const TONE = { Ready: 'g', 'Will be ready': 'b', 'Not ready': 'r' }

/* ---------- Charging scheduler (artifact fl-chs) ---------- */
export default function ChargingScheduler({ readOnly }) {
  const { V } = useFleet()
  const toast = useToast()
  const R = V.filter(isEV).slice(0, 30).map((f) => {
    const i = fInfo(f)
    const two = clsOf(f) === '2W'
    const km = two ? (f.who ? rLoad(f.who, f.base) * 3 + 20 : 30) : 120
    const needPct = Math.min(100, Math.round((km / (two ? 110 : 140)) * 100) + 15)
    const soc = i.lvl
    const gap = Math.max(0, needPct - soc)
    const dur = Math.round(gap / (two ? 1.2 : 0.8))
    let nextShift = now() + 3 * 36e5
    if (f.who) {
      const c = crew().find((x) => x.n === f.who)
      nextShift = day0() + (c ? SHH[shiftOf(c)] : 6) * 36e5
      if (nextShift < now()) nextShift += 864e5
    }
    const sc = CHS[f.id]
    const ready = !gap ? 'Ready' : sc && sc.end <= nextShift ? 'Will be ready' : 'Not ready'
    return { f, soc, needPct, dur, nextShift, sc, ready, inUse: i.av[0] === 'In use' }
  }).sort((a, b) => ORD.indexOf(a.ready) - ORD.indexOf(b.ready))
  const nr = R.filter((r) => r.ready === 'Not ready').length
  return (
    <>
      <PageHead title="Charging scheduler" sub="Plan charging around vehicle availability so every EV has enough charge for its next route." />
      <Kpis items={[{ v: R.filter((r) => r.ready === 'Ready').length, l: 'Route ready' }, { v: R.filter((r) => r.ready === 'Will be ready').length, l: 'Charging scheduled' }, { v: nr, l: 'Need a charge slot', tone: nr ? 'r' : undefined }]} />
      <Card title="Electric vehicles">
        <Table empty cols={['Vehicle', 'Battery', 'Needed for next route', 'Available from', 'Charge time#', 'Slot', 'Route readiness', '']}>
          {R.map((r) => (
            <tr key={r.f.id}>
              <Td className="font-mono text-[13.5px]">{r.f.id}<br /><small className="font-sans text-muted">{r.f.t}{r.f.who ? ` · ${r.f.who}` : ''}</small></Td>
              <Td><Bar p={r.soc} /></Td><Td>{r.needPct}%</Td>
              <Td>{r.inUse ? 'After current run' : 'Now'}<br /><small className="text-muted">next shift {hm(r.nextShift)}</small></Td>
              <Td num>{r.dur ? `${r.dur} min` : '—'}</Td>
              <Td>{r.sc ? <><span className="font-mono">{r.sc.ch}</span><br /><small className="text-muted">{hm(r.sc.st)}–{hm(r.sc.end)}</small></> : '—'}</Td>
              <Td><Badge tone={TONE[r.ready]}>{r.ready}</Badge></Td>
              <Td>{!readOnly && r.ready === 'Not ready' && <Button small variant="primary" onClick={() => toast(chsBook(r.f, r.dur))}>Book slot</Button>}</Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Needed charge = route distance against usable range plus a 15% reserve. Slots are booked on the station’s chargers without overlaps.</p>
      </Card>
    </>
  )
}
