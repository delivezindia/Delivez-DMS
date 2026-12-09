import { Link } from 'react-router-dom'
import { STATIONS } from '@/config/scope.js'
import { Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { RIDER_LIMIT, STATION_LIMIT, ageH, depPending, runCash, runsIn } from './services/finance.js'
import { Bar, useFin } from './components/parts.jsx'
import { P } from './components/shared.jsx'

/* ---------- Crew cash custody ---------- */
export default function CrewCash() {
  const { stations } = useFin()
  const toast = useToast()
  const D = runsIn(stations)
  const riders = [...new Set(D.map((d) => `${d.stn}|${d.rider}`))].map((k) => {
    const [stn, r] = k.split('|')
    const R = D.filter((d) => d.stn === stn && d.rider === r)
    const col = R.reduce((a, d) => a + runCash(d), 0)
    const handed = R.filter((d) => d.st === 'Closed').reduce((a, d) => a + (d.cash || 0), 0)
    const held = R.filter((d) => d.st === 'Open').reduce((a, d) => a + runCash(d), 0)
    const open = R.find((d) => d.st === 'Open')
    return { stn, r, col, handed, held, short: Math.max(0, col - handed - held), since: open?.t, n: R.filter((d) => d.st === 'Open').reduce((a, d) => a + d.ids.length, 0) }
  })
  const safe = (k) => depPending([k]).reduce((a, d) => a + d.cash, 0)
  const holding = riders.filter((x) => x.held > 0)
  return (
    <>
      <PageHead title="Cash custody" sub="Cash held right now by each rider and each station, against limits, and how long it has been held." />
      <Card title="Crew cash ledger">
        <Table cols={['Employee', 'Hub', 'Collected#', 'Handed over#', 'Outstanding#']}>
          {riders.map((x) => <tr key={x.stn + x.r}><Td>{x.r}</Td><Td>{STATIONS[x.stn].name}</Td><Td num>{inr(x.col)}</Td><Td num>{inr(x.handed)}</Td><Td num>{inr(x.held)}{x.short > 0 && <><br /><small className="font-semibold text-accent">short {inr(x.short)}</small></>}</Td></tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Cash is the employee’s custody until a hub cashier counts and acknowledges it.</p>
      </Card>
      <Kpis items={[
        { v: inr(holding.reduce((a, x) => a + x.held, 0)), l: 'With riders' }, { v: inr(stations.reduce((a, k) => a + safe(k), 0)), l: 'In station safes' },
        { v: holding.filter((x) => x.held > RIDER_LIMIT).length, l: 'Riders over limit', tone: 'r' }, { v: stations.filter((k) => depPending([k]).some((d) => ageH(d.ct || d.t) > 24)).length, l: 'Stations to bank today', tone: 'r' },
      ]} />
      <Card title="Riders">
        {holding.length ? (
          <Table cols={['Rider', 'Station', 'Cash held#', 'Collections#', 'Held since', 'Limit', '']}>
            {holding.map((x) => <tr key={x.stn + x.r}><Td>{x.r}</Td><Td>{STATIONS[x.stn].name}</Td><Td num>{inr(x.held)}</Td><Td num>{x.n}</Td><Td>{x.since ? fT(x.since) : '—'}</Td><Td><Bar p={(x.held / RIDER_LIMIT) * 100} warn={x.held > RIDER_LIMIT} /></Td><Td>{x.held > RIDER_LIMIT && <Button small variant="red" onClick={() => toast(`${x.r} asked to return and hand in cash`)}>Call back to hand in</Button>}</Td></tr>)}
          </Table>
        ) : <Empty>No rider is holding cash</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Rider limit {inr(RIDER_LIMIT)}. Above it, the rider is asked to return and hand in before more COD drops.</p>
      </Card>
      <Card title="Stations">
        <Table cols={['Station', 'Cash in safe#', 'Run sheets#', 'Oldest', 'Vault limit', '']}>
          {stations.map((k) => { const L = depPending([k]); const s = safe(k); const old = L.length ? Math.min(...L.map((d) => d.ct || d.t)) : 0; return <tr key={k}><Td>{STATIONS[k].name}</Td><Td num>{inr(s)}</Td><Td num>{L.length}</Td><Td className={old && ageH(old) > 24 ? 'font-semibold text-accent' : ''}>{old ? `${ageH(old)} h` : '—'}</Td><Td><Bar p={(s / STATION_LIMIT) * 100} warn={s > STATION_LIMIT} /></Td><Td>{s > 0 && <Link to={`${P}bank-deposits`} className="font-semibold text-info">Bank it</Link>}</Td></tr> })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Cash older than 24 hours must be banked.</p>
      </Card>
    </>
  )
}
