import { STATIONS } from '@/config/scope.js'
import { Card, PageHead, Table, Td } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { RULE_CAP, forecast, rosGap } from './services/crew.js'
import { useCrew } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveWorkforceDemand } from './components/LiveCrewWork.jsx'

/* ---------- Workforce demand ---------- */
function SampleWorkforceDemand() {
  const { stations } = useCrew()
  return (
    <>
      <PageHead title="Workforce demand" sub="Forecast shipments for the next seven days against riders on the roster, by hub." />
      {stations.map((k) => (
        <Card key={k} title={STATIONS[k].name}>
          <Table empty cols={['Day', 'Forecast shipments#', 'Riders needed#', 'Riders scheduled#', 'Gap#']}>
            {forecast(k).map((x) => {
              const need = Math.ceil(x.f / (RULE_CAP() * 0.85))
              const sch = rosGap(k, x.d).rid
              const gap = sch - need
              return <tr key={x.d}><Td>{fD(x.d)}</Td><Td num>{x.f} <small>({x.lo}–{x.hi})</small></Td><Td num>{need}</Td><Td num>{sch}</Td><Td num className={gap < 0 ? 'text-accent' : ''}>{gap > 0 ? '+' : ''}{gap}</Td></tr>
            })}
          </Table>
        </Card>
      ))}
      <p className="mt-2 text-[13.5px] text-muted">Riders needed assumes 85% of the daily drop cap. Fill shortfalls in Roster creation or Shift replacement.</p>
    </>
  )
}

export default function WorkforceDemand(props) {
  return USE_API ? <LiveWorkforceDemand {...props} /> : <SampleWorkforceDemand {...props} />
}
