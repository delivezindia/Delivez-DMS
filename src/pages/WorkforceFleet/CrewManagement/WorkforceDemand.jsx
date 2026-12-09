import { STATIONS } from '@/config/scope.js'
import { Card, PageHead, Table, Td } from '@/components/ui'
import { day0, demand, rosGap } from './services/crew.js'
import { useCrew } from './components/parts.jsx'
import { DAY, dLabel } from './components/shared.jsx'

/* ---------- Workforce demand ---------- */
export default function WorkforceDemand() {
  const { stations, orders } = useCrew()
  return (
    <>
      <PageHead title="Workforce demand" sub="Forecast shipments for the next seven days against riders on the roster, by hub." />
      {stations.map((k) => (
        <Card key={k} title={STATIONS[k].name}>
          <Table cols={['Day', 'Forecast shipments#', 'Riders needed#', 'Riders scheduled#', 'Gap#']}>
            {Array.from({ length: 7 }, (_, i) => day0() + i * DAY).map((d, i) => {
              const f = demand(k, i, orders)
              const g = rosGap(k, d)
              const gap = g.rid - f.need
              return <tr key={d}><Td>{dLabel(d)}</Td><Td num>{f.f} ({f.lo}–{f.hi})</Td><Td num>{f.need}</Td><Td num>{g.rid}</Td><Td num className={gap < 0 ? 'font-semibold text-accent' : ''}>{gap > 0 ? `+${gap}` : gap}</Td></tr>
            })}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">Riders needed assumes 85% of the daily drop cap. Fill shortfalls in Roster creation or Shift replacement.</p>
        </Card>
      ))}
    </>
  )
}
