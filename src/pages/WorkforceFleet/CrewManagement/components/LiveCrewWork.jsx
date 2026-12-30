// Crew management on live data (api mode), Group C1: crew performance, workload and workforce demand. Same screens and
// wording as the reference; the numbers come from the server (Backend src/dms/services/crewWork.js): run sheets,
// attendance, the roster and shipments at the hub. Customer ratings and complaints have no source yet and read "—".
import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { crewApi } from '@/services/dmsApi.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { useLive, Waiting } from '@/pages/OrderToDelivery/TransportManagement/components/LiveTransport.jsx'
import { Badge, Card, Empty, PageHead, Table, Td } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { hrs } from '../services/crew.js'
import { Bar } from './parts.jsx'

const NA = '—'
const DAYS = { today: 1, yday: 2, '7d': 7, '30d': 30, all: 90 }
const Cap = ({ children }) => <p className="mt-2 text-[13.5px] text-muted">{children}</p>
const UBar = ({ u }) => (
  <div className="grid min-w-[110px] grid-cols-[1fr_44px] items-center gap-1.5">
    <div className="h-2.5 overflow-hidden rounded-[5px] bg-panel-2"><i className="block h-full" style={{ width: `${Math.min(100, u)}%`, background: u > 100 ? '#D40511' : u > 85 ? '#e06a00' : '#FFCC00' }} /></div>
    <b className="text-right text-[13px]">{u}%</b>
  </div>
)
const t3 = (v, a, b) => (v >= a ? 'g' : v >= b ? 'y' : 'r')
const day = (s) => new Date(`${s}T00:00:00`).getTime()

function useWork() {
  const { scope } = useNetwork()
  const days = DAYS[scope.rng] ?? 7
  const fn = useCallback(() => crewApi.work(days), [days])
  return useLive(fn)
}
const wait = (L, title, sub) => (!L.d ? <Waiting title={title} sub={sub} err={L.err} load={L.load} /> : null)
const hubName = (L, id, fb) => L.d.hubs.find((h) => h.id === id)?.name ?? fb?.name ?? NA

/* ---------- Crew performance ---------- */
export function LivePerformance() {
  const L = useWork()
  const w = wait(L, 'Crew performance', 'Productivity, SLA and customer ratings for the selected date range.')
  if (w) return w
  const R = L.d.riders
  const rows = [...R].sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
  return (
    <>
      <PageHead title="Crew performance" sub="Productivity, SLA and customer ratings for the selected date range." />
      <Card title="Quality and utilisation">
        <Table empty cols={['Rider', 'Station', 'POD compliance', 'Damage or complaints#', 'Quality score', 'On duty', 'Delivering', 'Utilisation']}>
          {R.map((x) => (
            <tr key={x.id}>
              <Td><b>{x.name}</b></Td><Td>{x.hub.name}</Td><Td>{x.pod == null ? NA : `${x.pod}%`}</Td><Td num>{x.complaints ?? NA}</Td>
              <Td>{x.quality == null ? NA : <Badge tone={t3(x.quality, 90, 75)}>{x.quality}</Badge>}</Td>
              <Td>{x.onDuty == null ? NA : hrs(x.onDuty)}</Td><Td>{x.active == null ? NA : hrs(x.active)}</Td><Td>{x.util == null ? NA : <UBar u={x.util} />}</Td>
            </tr>
          ))}
        </Table>
        <Cap>Quality counts POD done correctly and complaints or damage. Utilisation is time spent delivering against time on duty today.</Cap>
      </Card>
      <Card title="Leaderboard">
        <Table empty cols={['Rider', 'Station', 'Delivered#', 'Per hour on duty#', 'First attempt', 'On-time vs SLA', 'Customer rating', 'Score']}>
          {rows.map((x) => (
            <tr key={x.id}>
              <Td><b>{x.name}</b></Td><Td>{x.hub.name}</Td><Td num>{x.del}</Td><Td num>{x.perHour ?? NA}</Td>
              <Td>{x.fa == null ? NA : <Badge tone={t3(x.fa, 90, 75)}>{x.fa}%</Badge>}</Td>
              <Td>{x.onTime == null ? NA : <Badge tone={t3(x.onTime, 95, 85)}>{x.onTime}%</Badge>}</Td>
              <Td>{x.rating == null ? NA : `★ ${x.rating}`}</Td>
              <Td>{x.score == null ? NA : <b>{x.score}</b>}</Td>
            </tr>
          ))}
        </Table>
        <Cap>Score weighs first-attempt success, on-time delivery, customer rating and cash accuracy.</Cap>
      </Card>
    </>
  )
}

/* ---------- Workload balancing ---------- */
export function LiveWorkloadBalancing() {
  const L = useWork()
  const w = wait(L, 'Workload', 'Drops assigned to each rider against the daily cap, and shipments per station crew member.')
  if (w) return w
  const { riders: R, hubs, cap } = L.d
  return (
    <>
      <PageHead title="Workload" sub="Drops assigned to each rider against the daily cap, and shipments per station crew member." />
      <Card title="Workload balancing">
        <Table empty cols={['Rider', 'Hub', 'Available tasks#', 'Assigned tasks#', 'Working hours#', 'Balance']}>
          {R.map((x) => {
            const t = x.balance === 'Overloaded' ? 'r' : x.balance === 'Can take more' ? 'y' : 'g'
            return <tr key={x.id}><Td><b>{x.name}</b></Td><Td>{hubName(L, x.atHub, x.hub)}</Td><Td num>{x.avail}</Td><Td num>{x.assigned}</Td><Td num>{hrs(x.worked)}</Td><Td><Badge tone={t}>{x.balance}</Badge></Td></tr>
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Available tasks are shipments at the station not yet on a run. Move work from overloaded riders in <Link to="/lastmile-dispatch/reassignment" className="font-semibold text-info">Dispatch › Reassignment</Link>.</p>
      </Card>
      <Card title="Riders">
        <Table empty cols={['Rider', 'Station', 'Out now#', 'Delivered#', 'Failed#', 'Load']}>
          {R.map((x) => <tr key={x.id}><Td><b>{x.name}</b></Td><Td>{x.hub.name}</Td><Td num>{x.ofd}</Td><Td num>{x.del}</Td><Td num>{x.failed}</Td><Td><Bar p={x.load} warn={x.load > 90} /></Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Cap {cap} drops per rider per day (Administration › Rules)</p>
      </Card>
      <Card title="Stations">
        <Table empty cols={['Station', 'Crew present#', 'Shipments on hand#', 'Per person#']}>
          {hubs.map((h) => <tr key={h.id}><Td>{h.name}</Td><Td num>{h.present}</Td><Td num>{h.onHand}</Td><Td num>{h.present ? (h.onHand / h.present).toFixed(1) : NA}</Td></tr>)}
        </Table>
      </Card>
    </>
  )
}

/* ---------- Workforce demand ---------- */
export function LiveWorkforceDemand() {
  const L = useWork()
  const w = wait(L, 'Workforce demand', 'Forecast shipments for the next seven days against riders on the roster, by hub.')
  if (w) return w
  return (
    <>
      <PageHead title="Workforce demand" sub="Forecast shipments for the next seven days against riders on the roster, by hub." />
      {!L.d.hubs.length && <Card><Empty>No hubs in this scope</Empty></Card>}
      {L.d.hubs.map((h) => (
        <Card key={h.id} title={h.name}>
          <Table empty cols={['Day', 'Forecast shipments#', 'Riders needed#', 'Riders scheduled#', 'Gap#']}>
            {h.demand.map((x) => <tr key={x.day}><Td>{fD(day(x.day))}</Td><Td num>{x.f} <small>({x.lo}–{x.hi})</small></Td><Td num>{x.need}</Td><Td num>{x.sch}</Td><Td num className={x.gap < 0 ? 'text-accent' : ''}>{x.gap > 0 ? '+' : ''}{x.gap}</Td></tr>)}
          </Table>
        </Card>
      ))}
      <p className="mt-2 text-[13.5px] text-muted">Riders needed assumes 85% of the daily drop cap. Fill shortfalls in Roster creation or Shift replacement.</p>
    </>
  )
}
