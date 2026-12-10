import { Link } from 'react-router-dom'
import { useScope } from '@/context/ScopeContext.jsx'
import { BUSINESSES, CITIES, DATE_RANGES } from '@/config/scope.js'
import { HUBS, metrics, opsCost, tripKm } from '@/data/network.js'
import { Bars, Card, Empty, Grid, Kpis, LinkBtn, Note, PageHead, SlaBadge, Table, Td } from '@/components/ui'
import { fmtN, inr, pct, plural } from '@/utils/format.js'
import DashboardTabs from './components/DashboardTabs.jsx'
import { useNational, useOpenIn } from './components/shared.jsx'

const BIZ_CH = [['biz', 'B2B'], ['exp', 'E-commerce'], ['one', 'D2C']]

export default function NationalDashboard() {
  const { orders: L, trips: T, drs } = useNational()
  const { scope } = useScope()
  const openIn = useOpenIn()
  const m = metrics(L)
  const cost = opsCost(L, T)
  const LHT = T.filter((t) => t.kind === 'Line-haul')
  const cities = Object.keys(HUBS)
    .map((h) => [h, metrics(L.filter((o) => o.city === h))])
    .filter(([, x]) => x.n)
    .sort((a, b) => b[1].n - a[1].n)
  const states = {}
  cities.forEach(([h]) => {
    const [code, name] = HUBS[h].state
    states[code] = states[code] || { name, L: [] }
    states[code].L.push(...L.filter((o) => o.city === h))
  })
  const stateRows = Object.values(states)
    .map((s) => {
      const x = metrics(s.L)
      return [s.name, x.del, `${plural(x.n, 'shipment')} · on time ${pct(x.sla)} · ${x.late} late`]
    })
    .sort((a, b) => b[1] - a[1])
  const filters = [DATE_RANGES.find(([k]) => k === scope.rng)?.[1], scope.biz ? BUSINESSES.find(([k]) => k === scope.biz)?.[1] : ''].filter(Boolean).join(' · ')

  return (
    <>
      <DashboardTabs />
      <PageHead
        title={`National command centre: ${pct(m.sla)} on time, ${plural(m.late, 'shipment')} past SLA`}
        sub={`Business performance, state and city comparison, and network KPIs for every city in the Delivez network · ${filters}.`}
        actions={
          <>
            {(scope.city || scope.reg || scope.hub) && (
              <span className="rounded-full bg-[#e7edff] px-2.5 py-1 text-[12.5px] font-bold text-info">All cities · header place filter not applied</span>
            )}
            <Link to="/control-tower/operations-war-room" className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-brand px-3.5 font-semibold">
              Open war room
            </Link>
          </>
        }
      />
      {scope.biz === 'ful' && (
        <p className="mb-4 rounded-lg border border-line bg-panel px-3.5 py-2.5 text-[14.5px]">
          Delivez Fulfilment moves stock transfers between fulfilment centres, not customer shipments.{' '}
          <Link to="/hub-operations/stock-transfers" className="font-semibold text-info">Open stock transfers</Link>
        </p>
      )}
      <Kpis
        items={[
          { v: fmtN(m.n), l: 'Shipments', to: '/delivery-management/all-deliveries' },
          { v: fmtN(m.del), l: 'Delivered', tone: 'k' },
          { v: pct(m.sla), l: 'On-time delivery', to: '/reports-analytics/sla' },
          { v: pct(m.fad), l: 'First-attempt delivery' },
          { v: `${m.ndrRate}%`, l: 'NDR rate', tone: m.ndrRate > 15 ? 'r' : '', to: '/exceptions-ndr/failed-deliveries' },
          { v: m.rto, l: 'Return to origin', tone: m.rto ? 'r' : '' },
          { v: m.late, l: 'Past SLA', tone: m.late ? 'r' : '', to: '/control-tower/alert-centre' },
          { v: inr(m.cod), l: 'COD collected' },
          { v: inr(m.revenue), l: 'Freight revenue (est.)' },
          { v: inr(cost.perShipment), l: 'Cost per shipment (est.)' },
        ]}
      />

      <Card title="Business performance">
        <Table cols={['Business', 'Shipments#', 'Delivered#', 'On time', 'NDR rate#', 'Past SLA#', 'COD collected#', 'Revenue (est.)#', '']}>
          {BIZ_CH.map(([k, ch]) => {
            const x = metrics(L.filter((o) => o.ch === ch))
            return (
              <tr key={k}>
                <Td><b>{BUSINESSES.find((b) => b[0] === k)[1]}</b></Td>
                <Td num>{x.n}</Td>
                <Td num>{x.del}</Td>
                <Td><SlaBadge v={x.sla} /></Td>
                <Td num>{x.ndrRate}%</Td>
                <Td num className={x.late ? 'font-semibold text-accent' : ''}>{x.late}</Td>
                <Td num>{inr(x.cod)}</Td>
                <Td num>{inr(x.revenue)}</Td>
                <Td><LinkBtn onClick={() => openIn.biz(k)}>Open</LinkBtn></Td>
              </tr>
            )
          })}
        </Table>
      </Card>

      <Grid>
        <Card title="State comparison">
          <p className="-mt-1 mb-2 text-[13.5px] text-muted">Delivered shipments, with on-time rate</p>
          {stateRows.length ? <Bars rows={stateRows} /> : <Empty>No shipments in this date range</Empty>}
        </Card>
        <Card title="City comparison">
          {cities.length ? (
            <Table cols={['City', 'Shipments#', 'On time', 'Out now#', 'Undelivered#', 'Late#', '']}>
              {cities.map(([h, x]) => (
                <tr key={h}>
                  <Td><b>{CITIES[h]}</b></Td>
                  <Td num>{x.n}</Td>
                  <Td><SlaBadge v={x.sla} /></Td>
                  <Td num>{x.ofd}</Td>
                  <Td num>{x.ndr}</Td>
                  <Td num className={x.late ? 'font-semibold text-accent' : ''}>{x.late}</Td>
                  <Td><LinkBtn onClick={() => openIn.city(h)}>Open</LinkBtn></Td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>No shipments in this date range</Empty>
          )}
        </Card>
      </Grid>

      <Card title="Network KPIs">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-2.5">
          {[
            ['Average delivery time', m.tat == null ? '—' : `${m.tat.toFixed(1)} h`],
            ['In line-haul', plural(m.lh, 'shipment')],
            ['Line-haul trucks on the road', LHT.filter((t) => t.st === 'Departed').length],
            ['Planned line-haul trips', LHT.filter((t) => t.st === 'Planned').length],
            ['Seal exceptions', T.filter((t) => t.sealOk === false && t.sealRev?.d !== 'Load accepted').length],
            ['Station backlog', plural(L.filter((o) => ['INB', 'DS'].includes(o.st)).length, 'shipment')],
            ['Riders out', drs.filter((d) => d.st === 'Open').length],
            ['Line-haul km (run or running)', fmtN(LHT.filter((t) => t.st !== 'Planned').reduce((a, t) => a + tripKm(t), 0))],
          ].map(([l, v]) => (
            <div key={l} className="rounded-lg border border-line bg-white px-3 py-2.5">
              <small className="block text-[13px] text-muted">{l}</small>
              <b className="font-display text-2xl font-extrabold leading-tight">{v}</b>
            </div>
          ))}
        </div>
      </Card>
      <Note>
        Covers every city; the header business and date range filters apply. Revenue and cost use standard Delivez rate and per-km cost tables on sample data.
      </Note>
    </>
  )
}
