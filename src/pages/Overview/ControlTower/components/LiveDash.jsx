// Control Tower dashboards on live data (api mode): National, Business, City and Regional. Same layout and wording as the
// reference; the numbers come from the server (Backend src/dms/services/towerDash.js). Delivery SLA = the service's hours
// after the order was created (Same day 10 h, Express 24 h, Standard 72 h …). Costs are the reference's estimates.
import { Link, useSearchParams } from 'react-router-dom'
import { useScope } from '@/context/ScopeContext.jsx'
import { ST } from '@/data/network.js'
import { towerApi } from '@/services/dmsApi.js'
import { Badge, Bars, Button, Card, Chip, Empty, Grid, Kpis, LinkBtn, Note, PageHead, SlaBadge, StatusBadge, Table, Td } from '@/components/ui'
import { fT, fmtN, inr, pct } from '@/utils/format.js'
import { CcTabs, HeadSelect } from './shared.jsx'
import { DAYS, useLive } from './LiveTower.jsx'

const useDays = () => DAYS[useScope().scope.rng] || 7
const LIVE_NOTE = 'Live Delivez-network shipments in your access scope. Delivered and returned count within the date range; refreshes every minute.'

function Shell({ title, err, load, children }) {
  if (err) return <><CcTabs /><PageHead title={title} /><Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card></>
  if (!children) return <><CcTabs /><PageHead title={title} /><Card><p className="text-[14.5px] text-muted">Loading…</p></Card></>
  return children
}
const cityLink = (c) => `/control-tower/city-dashboard?city=${encodeURIComponent(c)}`

/* ───────────── National command centre ───────────── */
export function LiveNationalDashboard() {
  const days = useDays()
  const { d, err, load } = useLive(() => towerApi.national({ days }), [days])
  const m = d?.m
  return (
    <Shell title="National command centre" err={err} load={load}>
      {d && (
        <>
          <CcTabs />
          <PageHead
            title={`National command centre: ${pct(m.sla)} on time, ${m.late} shipments past SLA`}
            sub="Business performance, state and city comparison, and network KPIs for the whole Delivez delivery network."
            actions={<Link to="/control-tower/operations-war-room" className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-brand px-3.5 font-semibold">Open war room</Link>}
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
              { v: inr(d.costPerShipment), l: 'Cost per shipment (est.)' },
            ]}
          />
          <Card title="Business performance">
            <Table cols={['Business', 'Shipments#', 'Delivered#', 'On time', 'NDR#', 'Past SLA#', 'COD collected#', 'Revenue (est.)#', '']}>
              {d.business.map((x) => (
                <tr key={x.key}>
                  <Td><b>{x.name}</b></Td>
                  <Td num>{x.n}</Td>
                  <Td num>{x.del}</Td>
                  <Td><SlaBadge v={x.sla} /></Td>
                  <Td num>{x.ndrRate}%</Td>
                  <Td num className={x.late ? 'font-semibold text-accent' : ''}>{x.late}</Td>
                  <Td num>{inr(x.cod)}</Td>
                  <Td num>{inr(x.revenue)}</Td>
                  <Td><Link className="font-semibold text-info" to={`/control-tower/business-dashboard?biz=${x.key}`}>Open</Link></Td>
                </tr>
              ))}
            </Table>
          </Card>
          <Grid>
            <Card title="State comparison">
              <p className="-mt-1 mb-2 text-[13.5px] text-muted">Delivered shipments, with on-time rate</p>
              {d.states.length ? <Bars rows={d.states.map((s) => [s.name, s.del, `${s.n} shipments · on time ${pct(s.sla)} · ${s.late} late`])} /> : <Empty>No shipments</Empty>}
            </Card>
            <Card title="City comparison">
              <Table empty cols={['City', 'Shipments#', 'On time', 'Out now#', 'NDR#', 'Late#', '']}>
                {d.cities.map((x) => (
                  <tr key={x.city}>
                    <Td><b>{x.city}</b></Td>
                    <Td num>{x.n}</Td>
                    <Td><SlaBadge v={x.sla} /></Td>
                    <Td num>{x.ofd}</Td>
                    <Td num>{x.ndr}</Td>
                    <Td num className={x.late ? 'font-semibold text-accent' : ''}>{x.late}</Td>
                    <Td><Link className="font-semibold text-info" to={cityLink(x.city)}>Open</Link></Td>
                  </tr>
                ))}
              </Table>
            </Card>
          </Grid>
          <Card title="Network KPIs">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-2.5">
              {[
                ['Average delivery time', d.kpis.tat == null ? '—' : `${d.kpis.tat.toFixed(1)} h`],
                ['In line-haul', `${d.kpis.transit} shipments`],
                ['Trucks on the road', d.kpis.trucks],
                ['Manifests open', d.kpis.manifests],
                ['Seal exceptions', d.kpis.seal],
                ['Station backlog', `${d.kpis.backlog} shipments`],
                ['Riders out', d.kpis.ridersOut],
                ['Line-haul km', '—'],
              ].map(([l, v]) => (
                <div key={l} className="rounded-lg border border-line bg-white px-3 py-2.5">
                  <small className="block text-[13px] text-muted">{l}</small>
                  <b className="font-display text-2xl font-extrabold leading-tight">{v}</b>
                </div>
              ))}
            </div>
          </Card>
          <Note>{LIVE_NOTE} Cost per shipment is ₹38 per delivery attempt and ₹22 first mile; line-haul is not costed yet.</Note>
        </>
      )}
    </Shell>
  )
}

/* ───────────── Business dashboard ───────────── */
const SPEC = {
  biz: (s) => [{ v: fmtN(s.pieces), l: 'Pieces (MPS)' }, { v: s.ewayBill ?? '—', l: 'With e-way bill' }, { v: pct(s.appointment), l: 'Appointment adherence' }, { v: inr(s.avgInvoice), l: 'Avg invoice value' }],
  exp: (s) => [{ v: pct(s.codShare), l: 'COD share' }, { v: s.sameDayExpress, l: 'Same-day & express' }, { v: s.returns, l: 'Returns & exchanges' }, { v: s.pickupPoint, l: 'Pickup-point orders' }],
  one: (s) => [{ v: s.openBox, l: 'Open-box orders' }, { v: s.doorstepQc ?? '—', l: 'Doorstep QC orders' }, { v: pct(s.otpVerified), l: 'OTP-verified deliveries' }, { v: s.qcFailedPickups, l: 'QC failed pickups' }],
}
export function LiveBusinessDashboard() {
  const days = useDays()
  const [params, setParams] = useSearchParams()
  const biz = ['biz', 'exp', 'one'].includes(params.get('biz')) ? params.get('biz') : 'exp'
  const { d, err, load } = useLive(() => towerApi.business({ days, biz }), [days, biz])
  const m = d?.m
  return (
    <Shell title="Business dashboard" err={err} load={load}>
      {d && (
        <>
          <CcTabs />
          <PageHead
            title={`${d.name}: ${pct(m.sla)} on time`}
            sub="Service-specific KPIs and SLA monitoring."
            actions={[['biz', 'Biz · B2B'], ['exp', 'Express · E-com'], ['one', 'One · D2C']].map(([k, l]) => (
              <Button key={k} small variant={k === d.biz ? 'primary' : 'default'} onClick={() => setParams({ biz: k })}>{l}</Button>
            ))}
          />
          <Kpis
            items={[
              { v: fmtN(m.n), l: 'Shipments' },
              { v: m.del, l: 'Delivered', tone: 'k' },
              { v: pct(m.sla), l: 'On time' },
              { v: m.risk, l: 'At risk (6 h)', tone: m.risk ? 'r' : '' },
              { v: m.late, l: 'Breached', tone: m.late ? 'r' : '' },
              ...SPEC[d.biz](d.spec),
            ]}
          />
          <Card title="SLA monitoring by service">
            <Table empty cols={['Service', 'SLA#', 'Shipments#', 'Delivered#', 'On time', 'At risk#', 'Breached#']}>
              {d.services.map((x) => (
                <tr key={x.service}>
                  <Td><b>{x.service}</b></Td>
                  <Td num>{x.hours} h</Td>
                  <Td num>{x.n}</Td>
                  <Td num>{x.del}</Td>
                  <Td><SlaBadge v={x.sla} /></Td>
                  <Td num className={x.risk ? 'font-semibold text-accent' : ''}>{x.risk}</Td>
                  <Td num className={x.late ? 'font-semibold text-accent' : ''}>{x.late}</Td>
                </tr>
              ))}
            </Table>
          </Card>
          <Card title="At risk and breached">
            {d.flagged.length ? (
              <Table cols={['Shipment', 'Service', 'Stage', 'Due', 'Where']}>
                {d.flagged.map((o) => (
                  <tr key={o.orderId}>
                    <Td><span className="font-mono">{o.awb || o.orderId}</span>{o.awb && <small className="ml-1 font-mono text-muted">{o.orderId}</small>}</Td>
                    <Td>{o.service}</Td>
                    <Td><StatusBadge st={o.st} /></Td>
                    <Td className={o.breached ? 'font-semibold text-accent' : ''}>{fT(o.due)}{o.breached && ' · breached'}</Td>
                    <Td>{o.where}</Td>
                  </tr>
                ))}
              </Table>
            ) : <Empty>Nothing at risk</Empty>}
          </Card>
          <Note>{LIVE_NOTE}</Note>
        </>
      )}
    </Shell>
  )
}

/* ───────────── City dashboard ───────────── */
export function LiveCityDashboard() {
  const days = useDays()
  const [params, setParams] = useSearchParams()
  const want = params.get('city') || ''
  const { d, err, load } = useLive(() => towerApi.city({ days, ...(want ? { city: want } : {}) }), [days, want])
  if (d && !d.city) return <><CcTabs /><Empty>No cities in the current scope</Empty></>
  const m = d?.m
  return (
    <Shell title="City dashboard" err={err} load={load}>
      {d && (
        <>
          <CcTabs />
          <PageHead
            title={`${d.city}: ${m.ofd} out for delivery, ${m.late} late`}
            sub="Live city map, orders, local fleet and crew."
            actions={<HeadSelect label="City" value={d.city} onChange={(v) => setParams({ city: v })} options={d.cities.map((c) => [c, c])} />}
          />
          <Kpis
            items={[
              { v: fmtN(d.ordersToCity), l: 'Orders to this city' },
              { v: fmtN(d.ordersFromFc), l: 'Orders from city FC' },
              { v: m.ofd, l: 'Out for delivery', tone: 'k' },
              { v: m.del, l: 'Delivered' },
              { v: pct(m.sla), l: 'On time' },
              { v: m.ndr, l: 'Undelivered', tone: m.ndr ? 'r' : '', to: '/exceptions-ndr/failed-deliveries' },
              { v: inr(m.cod), l: 'COD collected' },
            ]}
          />
          <Grid cols="g21">
            <Card title="Live city map">
              {d.stations.length ? <Bars rows={d.stations.map((s) => [s.hub.name, s.waiting + s.ofd, `${s.waiting} waiting · ${s.ofd} out`])} labelW={150} /> : <Empty>No stations</Empty>}
              <p className="mt-2 text-[13.5px] text-muted">Shipments waiting at each station and out with riders. Refreshes every minute.</p>
            </Card>
            <Card title="Orders by stage">
              {m.n ? <Bars rows={['NEW', 'RTD', 'MAN', 'LH', 'INB', 'DS', 'OFD', 'HOLD', 'NDR', 'DEL', 'RTO'].filter((s) => d.stages[s]).map((s) => [ST[s][0], d.stages[s]])} labelW={130} /> : <Empty>No orders</Empty>}
            </Card>
          </Grid>
          <Grid>
            <Card title="Local fleet">
              <Table empty cols={['Rider', 'Station', 'On run#', 'Delivered#', 'Failed#', 'COD held#', 'Status']}>
                {d.fleet.map((r) => (
                  <tr key={r.code}>
                    <Td><b>{r.name}</b></Td>
                    <Td>{r.station}</Td>
                    <Td num>{r.onRun}</Td>
                    <Td num>{r.delivered}</Td>
                    <Td num>{r.failed}</Td>
                    <Td num>{inr(r.codHeld)}</Td>
                    <Td><Badge tone={r.open ? 'y' : 'n'}>{r.open ? 'On run' : 'At station'}</Badge></Td>
                  </tr>
                ))}
              </Table>
            </Card>
            <Card title="Crew on shift">
              <Table empty cols={['Station', 'Supervisors#', 'Sorters#', 'Riders#', 'Workload#']}>
                {d.crew.map((c) => (
                  <tr key={c.hub.id}>
                    <Td><b>{c.hub.name}</b></Td>
                    <Td num>—</Td>
                    <Td num>—</Td>
                    <Td num>{c.riders}</Td>
                    <Td num>{c.workload} shipments</Td>
                  </tr>
                ))}
              </Table>
              <p className="mt-2 text-[13.5px] text-muted">Riders are the station's active riders; supervisor and sorter rosters are not in DMS yet.</p>
            </Card>
          </Grid>
          <Note>{LIVE_NOTE}</Note>
        </>
      )}
    </Shell>
  )
}

/* ───────────── Regional dashboard ───────────── */
export function LiveRegionalDashboard() {
  const days = useDays()
  const [params, setParams] = useSearchParams()
  const want = params.get('reg') || ''
  const { d, err, load } = useLive(() => towerApi.region({ days, ...(want ? { reg: want } : {}) }), [days, want])
  const m = d?.m
  return (
    <Shell title="Regional dashboard" err={err} load={load}>
      {d && (
        <>
          <CcTabs />
          <PageHead
            title={`${d.name} region: ${d.corridors.length} corridors, ${inr(d.total)} operating cost`}
            sub="Regional hubs, transport corridors, capacity and costs."
            actions={<HeadSelect label="Region" value={d.reg} onChange={(v) => setParams({ reg: v })} options={Object.entries(d.regions).map(([k, v]) => [k, `${v}${d.perRegion[k] ? ` · ${d.perRegion[k]}` : ''}`])} />}
          />
          <Kpis
            items={[
              { v: fmtN(m.n), l: 'Shipments in region' },
              { v: pct(m.sla), l: 'On time' },
              { v: d.trips, l: 'Trips' },
              { v: d.onRoad, l: 'On the road', tone: 'k' },
              { v: inr(d.total), l: 'Operating cost (est.)' },
              { v: inr(d.costPerShipment), l: 'Cost per shipment' },
            ]}
          />
          <Card title="Regional hubs">
            <Table empty cols={['Gateway', 'Stations', 'Inbound trips#', 'Outbound trips#', 'Shipments at stations#', 'On time', '']}>
              {d.hubs.map((h) => (
                <tr key={h.hub.id}>
                  <Td><b>{h.hub.name}</b><br /><small className="font-mono">{h.hub.city}</small></Td>
                  <Td><Chip>{h.hub.name}</Chip></Td>
                  <Td num>{h.inboundTrips}</Td>
                  <Td num>—</Td>
                  <Td num>{h.atStations}</Td>
                  <Td><SlaBadge v={h.sla} /></Td>
                  <Td><Link className="font-semibold text-info" to={cityLink(h.hub.city)}>City view</Link></Td>
                </tr>
              ))}
            </Table>
          </Card>
          <Card title="Transport corridors">
            {d.corridors.length ? (
              <Table cols={['Corridor', 'Trips#', 'Running#', 'Shipments#', 'Km#', 'Vehicle fill', 'Trip cost#', 'Allocated / shipment#']}>
                {d.corridors.map((x) => (
                  <tr key={x.lane}>
                    <Td><b className="font-mono">{x.lane}</b></Td>
                    <Td num>{x.trips}</Td>
                    <Td num>{x.running}</Td>
                    <Td num>{x.shp}</Td>
                    <Td num>—</Td>
                    <Td>—</Td>
                    <Td num>—</Td>
                    <Td num>—</Td>
                  </tr>
                ))}
              </Table>
            ) : <Empty>No line-haul trips in this region and date range</Empty>}
          </Card>
          <Grid>
            <Card title="Capacity">
              {d.capacity.length ? <Bars fmt={(v) => (v == null ? '—' : `${v}%`)} rows={d.capacity.map((c) => [`${c.city} last mile`, c.pct])} /> : <Empty>No stations</Empty>}
              <p className="mt-2 text-[13.5px] text-muted">Last-mile load against rider capacity (20 drops per rider per day).</p>
            </Card>
            <Card title="Cost breakdown">
              <Bars fmt={inr} rows={[['Line-haul', 0], ['Last mile', d.cost.lastMile], ['First mile', d.cost.firstMile], ['Hub handling', d.cost.hubHandling]]} />
              <p className="mt-2 text-[13.5px] text-muted">Last mile ₹38 per attempt; first mile ₹22; ₹9 per hub touch. Line-haul is not costed yet (WMS trips carry no km or rate).</p>
            </Card>
          </Grid>
          <Note>{LIVE_NOTE}{d.unassigned ? ` ${d.unassigned} shipments have no region (set the hub's regional zone or state).` : ''}</Note>
        </>
      )}
    </Shell>
  )
}
