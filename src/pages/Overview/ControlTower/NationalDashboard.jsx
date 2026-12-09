import { Link, useNavigate } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { BUSINESSES, CITIES } from '@/config/scope.js'
import { HUBS, metrics, tripAlloc, tripKm } from '@/data/network.js'
import { Bars, Card, Grid, Kpis, LinkBtn, PageHead, SlaBadge, Table, Td } from '@/components/ui'
import { fmtN, inr, pct } from '@/utils/format.js'
import DashboardTabs from './components/DashboardTabs.jsx'
import { ScopeNote } from './components/shared.jsx'

const BIZ_CH = [['biz', 'B2B'], ['exp', 'E-commerce'], ['one', 'D2C']]

export default function NationalDashboard() {
  const { orders: L, trips: T, drs } = useNetwork()
  const navigate = useNavigate()
  const m = metrics(L)
  const cost = T.reduce((a, t) => a + tripAlloc(t), 0) + m.del * 38 + L.length * 22
  const cities = Object.keys(HUBS).map((h) => [h, metrics(L.filter((o) => o.city === h))]).filter(([, x]) => x.n)
  const states = {}
  cities.forEach(([h]) => {
    const [code, name] = HUBS[h].state
    states[code] = states[code] || { name, L: [] }
    states[code].L.push(...L.filter((o) => o.city === h))
  })

  return (
    <>
      <DashboardTabs />
      <PageHead
        title={`National command centre: ${pct(m.sla)} on time, ${m.late} shipments past SLA`}
        sub="Business performance, state and city comparison, and network KPIs for the whole Delivez delivery network."
        actions={
          <Link to="/control-tower/operations-war-room" className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-brand px-3.5 font-semibold">
            Open war room
          </Link>
        }
      />
      <Kpis
        items={[
          { v: fmtN(m.n), l: 'Shipments', to: '/delivery-management/all-deliveries' },
          { v: fmtN(m.del), l: 'Delivered', tone: 'k' },
          { v: pct(m.sla), l: 'On-time delivery', to: '/control-tower/business-dashboard' },
          { v: pct(m.fad), l: 'First-attempt delivery' },
          { v: `${m.ndrRate}%`, l: 'NDR rate', tone: m.ndrRate > 15 ? 'r' : '', to: '/exceptions-ndr/failed-deliveries' },
          { v: m.rto, l: 'Return to origin', tone: m.rto ? 'r' : '' },
          { v: m.late, l: 'Past SLA', tone: m.late ? 'r' : '', to: '/control-tower/alert-centre' },
          { v: inr(m.cod), l: 'COD collected' },
          { v: inr(m.revenue), l: 'Freight revenue (est.)' },
          { v: inr(m.n ? cost / m.n : 0), l: 'Cost per shipment (est.)' },
        ]}
      />

      <Card title="Business performance">
        <Table cols={['Business', 'Shipments#', 'Delivered#', 'On time', 'NDR#', 'Past SLA#', 'COD collected#', 'Revenue (est.)#', '']}>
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
                <Td><LinkBtn onClick={() => navigate(`/control-tower/business-dashboard?biz=${k}`)}>Open</LinkBtn></Td>
              </tr>
            )
          })}
        </Table>
      </Card>

      <Grid>
        <Card title="State comparison">
          <p className="-mt-1 mb-2 text-[13.5px] text-muted">Delivered shipments, with on-time rate</p>
          <Bars
            rows={Object.values(states)
              .map((s) => {
                const x = metrics(s.L)
                return [s.name, x.del, `${x.n} shipments · on time ${pct(x.sla)} · ${x.late} late`]
              })
              .sort((a, b) => b[1] - a[1])}
          />
        </Card>
        <Card title="City comparison">
          <Table cols={['City', 'Shipments#', 'On time', 'Out now#', 'NDR#', 'Late#', '']}>
            {cities
              .sort((a, b) => b[1].n - a[1].n)
              .map(([h, x]) => (
                <tr key={h}>
                  <Td><b>{CITIES[h]}</b></Td>
                  <Td num>{x.n}</Td>
                  <Td><SlaBadge v={x.sla} /></Td>
                  <Td num>{x.ofd}</Td>
                  <Td num>{x.ndr}</Td>
                  <Td num className={x.late ? 'font-semibold text-accent' : ''}>{x.late}</Td>
                  <Td><LinkBtn onClick={() => navigate(`/control-tower/city-dashboard?city=${h}`)}>Open</LinkBtn></Td>
                </tr>
              ))}
          </Table>
        </Card>
      </Grid>

      <Card title="Network KPIs">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-2.5">
          {[
            ['Average delivery time', m.tat == null ? '—' : `${m.tat.toFixed(1)} h`],
            ['In line-haul', `${m.transit} shipments`],
            ['Trucks on the road', T.filter((t) => t.st === 'Departed').length],
            ['Planned trips', T.filter((t) => t.st === 'Planned').length],
            ['Seal exceptions', T.filter((t) => t.sealOk === false).length],
            ['Station backlog', `${L.filter((o) => ['INB', 'DS'].includes(o.st)).length} shipments`],
            ['Riders out', drs.filter((d) => d.st === 'Open').length],
            ['Line-haul km', fmtN(T.reduce((a, t) => a + tripKm(t), 0))],
          ].map(([l, v]) => (
            <div key={l} className="rounded-[10px] border border-line bg-white px-3 py-2.5">
              <small className="block text-[13px] text-muted">{l}</small>
              <b className="font-display text-2xl font-extrabold leading-tight">{v}</b>
            </div>
          ))}
        </div>
      </Card>
      <ScopeNote />
    </>
  )
}
