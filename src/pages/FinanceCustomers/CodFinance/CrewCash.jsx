import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { NETWORK, RIDERS } from '@/data/network.js'
import { dest, fo } from '@/data/hub.js'
import { Button, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { inr } from '@/utils/format.js'
import { lcAgo } from '@/pages/OrderToDelivery/CourierBags/components/parts.jsx'
import { aiLog } from '@/pages/InsightsGovernance/AiAutomation/services/ai.js'
import { RIDER_LIMIT, STATION_LIMIT, depPending, now, runCash } from './services/finance.js'
import { Bar, RED, useFin } from './components/parts.jsx'
import { P } from './components/shared.jsx'
import { USE_API } from '@/config/env.js'
import { LiveCrewCash } from './components/LiveCash.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function CrewCash(props) {
  return USE_API ? <LiveCrewCash {...props} /> : <SampleCrewCash {...props} />
}

/* ---------- Crew cash custody ---------- */
function SampleCrewCash({ readOnly }) {
  const { stations, drs, user } = useFin()
  const toast = useToast()
  // Crew cash ledger: per rider and station over the run sheets in scope.
  const led = {}
  drs.forEach((d) => {
    const r = (led[`${d.rider}|${d.stn}`] ??= { c: 0, h: 0, o: 0 })
    const cash = runCash(d)
    r.c += cash
    if (d.st === 'Closed') r.h += d.cash || 0
    else r.o += cash
  })
  const ledger = Object.entries(led).filter(([, r]) => r.c)
  // Riders: cash collected on each rider's open run sheet.
  const riders = stations.flatMap((k) => RIDERS[k].map((r) => {
    const d = NETWORK.drs.find((x) => x.rider === r && x.stn === k && x.st === 'Open')
    const os = d ? d.ids.map(fo).filter((o) => o?.pod && o.pod.drs === d.id && o.pod.pm === 'Cash') : []
    return { r, k, amt: os.reduce((a, o) => a + o.cod, 0), n: os.length, old: os.length ? Math.min(...os.map((o) => o.pod.t)) : 0 }
  })).sort((a, b) => b.amt - a.amt)
  const safes = stations.map((k) => {
    const L = depPending(drs).filter((d) => d.stn === k)
    return { k, amt: L.reduce((a, d) => a + d.cash, 0), n: L.length, old: L.length ? Math.min(...L.map((d) => d.ct || d.t)) : 0 }
  })
  const callBack = (r) => {
    toast(`${r} asked to return and hand in cash`)
    aiLog('cost', `Cash call-back for ${r}`, user.roleLabel ?? user.name)
  }
  return (
    <>
      <PageHead title="Cash custody" sub="Cash held right now by each rider and each station, against limits, and how long it has been held." />
      <Card title="Crew cash ledger">
        <Table empty cols={['Employee', 'Hub', 'Collected#', 'Handed over#', 'Outstanding#']}>
          {ledger.map(([key, x]) => {
            const [n, s] = key.split('|')
            const short = x.c - x.h - x.o
            return <tr key={key}><Td><b>{n}</b></Td><Td>{STATIONS[s].name}</Td><Td num>{inr(x.c)}</Td><Td num>{inr(x.h)}</Td><Td num className={short > 0 ? 'text-accent' : ''}>{inr(x.o)}{short > 0 && <><br /><small>short {inr(short)}</small></>}</Td></tr>
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Cash is the employee’s custody until a hub cashier counts and acknowledges it.</p>
      </Card>
      <Kpis items={[
        { v: inr(riders.reduce((a, x) => a + x.amt, 0)), l: 'With riders' }, { v: inr(safes.reduce((a, x) => a + x.amt, 0)), l: 'In station safes' },
        { v: riders.filter((x) => x.amt > RIDER_LIMIT).length, l: 'Riders over limit', tone: 'r' }, { v: safes.filter((x) => x.amt > STATION_LIMIT || (x.old && now() - x.old > 24 * 3600e3)).length, l: 'Stations to bank today', tone: 'r' },
      ]} />
      <Card title="Riders">
        <Table empty cols={['Rider', 'Station', 'Cash held#', 'Collections#', 'Held since', 'Limit', '']}>
          {riders.filter((x) => x.amt).map((x) => (
            <tr key={x.k + x.r} className={x.amt > RIDER_LIMIT ? RED : ''}>
              <Td><b>{x.r}</b></Td><Td>{STATIONS[x.k].name}</Td><Td num>{inr(x.amt)}</Td><Td num>{x.n}</Td><Td>{x.old ? lcAgo(x.old) : '—'}</Td><Td><Bar p={(x.amt / RIDER_LIMIT) * 100} /></Td>
              <Td>{x.amt > RIDER_LIMIT && !readOnly && <Button small onClick={() => callBack(x.r)}>Call back to hand in</Button>}</Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Rider limit {inr(RIDER_LIMIT)}. Above it, the rider is asked to return and hand in before more COD drops.</p>
      </Card>
      <Card title="Stations">
        <Table empty cols={['Station', 'Cash in safe#', 'Run sheets#', 'Oldest', 'Vault limit', '']}>
          {safes.map((x) => (
            <tr key={x.k} className={x.amt > STATION_LIMIT ? RED : ''}>
              <Td>{dest(x.k)}</Td><Td num>{inr(x.amt)}</Td><Td num>{x.n}</Td><Td>{x.old ? lcAgo(x.old) : '—'}</Td><Td><Bar p={(x.amt / STATION_LIMIT) * 100} /></Td>
              <Td>{x.amt > 0 && <Link to={`${P}bank-deposits`} className="font-semibold text-info">Bank it</Link>}</Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Vault limit {inr(STATION_LIMIT)}. Cash older than 24 hours must be banked.</p>
      </Card>
    </>
  )
}
