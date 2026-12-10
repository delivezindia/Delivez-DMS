import { useSearchParams } from 'react-router-dom'
import { useScope } from '@/context/ScopeContext.jsx'
import { CITIES, REGIONS, STATIONS } from '@/config/scope.js'
import { HUBS, RIDERS, VCAP, fcCity, metrics, opsCost, stationCity, tripAlloc, tripCost, tripKm } from '@/data/network.js'
import { Bars, Card, Chip, Empty, Grid, Kpis, LinkBtn, Meter, Note, PageHead, SlaBadge, Table, Td } from '@/components/ui'
import { fmtN, inr, pct, plural } from '@/utils/format.js'
import DashboardTabs from './components/DashboardTabs.jsx'
import { HeadSelect, SetInHeader, useNational, useOpenIn } from './components/shared.jsx'

export default function RegionalDashboard() {
  const { scope } = useScope()
  const [params, setParams] = useSearchParams()
  const openIn = useOpenIn()
  const net = useNational() // a region covers all its cities, so the header city / hub filter is not applied here
  const q = params.get('reg')
  const cityReg = Object.keys(REGIONS).find((k) => REGIONS[k].cities.includes(scope.city))
  const r = REGIONS[scope.reg] ? scope.reg : REGIONS[q] ? q : cityReg || 'S'
  const { name: rn, cities: hs } = REGIONS[r]
  const L = net.orders.filter((o) => hs.includes(o.city) || hs.includes(fcCity(o.fc)))
  const m = metrics(L)
  const T = net.trips.filter((t) => hs.includes(t.from) || hs.includes(STATIONS[t.to] ? stationCity(t.to) : t.to))

  const lanes = {}
  T.filter((t) => t.kind === 'Line-haul').forEach((t) => {
    const k = [t.from, t.to].sort().join('–')
    const x = (lanes[k] ??= { trips: 0, run: 0, shp: 0, km: 0, cost: 0, alloc: 0, wt: 0, cap: 0 })
    x.trips++
    x.shp += t.shp || 0
    x.km += tripKm(t)
    x.cost += tripCost(t)
    x.alloc += tripAlloc(t) || 0
    x.wt += t.wt || 0
    x.cap += VCAP[t.vt] || 5000
    if (t.st === 'Departed') x.run++
  })

  const { lh, lm, fm, hd, total, perShipment } = opsCost(L, T)

  return (
    <>
      <DashboardTabs />
      <PageHead
        title={`${rn} region: ${plural(Object.keys(lanes).length, 'corridor')}, ${inr(total)} operating cost`}
        sub={`Regional hubs, transport corridors, capacity and costs for ${hs.map((h) => CITIES[h]).join(', ')}.`}
        actions={
          scope.reg ? (
            <SetInHeader what="Region" />
          ) : (
            <HeadSelect label="Region" value={r} onChange={(v) => setParams({ reg: v })} options={Object.entries(REGIONS).map(([k, v]) => [k, `${v.name} region`])} />
          )
        }
      />
      <Kpis
        items={[
          { v: fmtN(m.n), l: 'Shipments in region' },
          { v: pct(m.sla), l: 'On time' },
          { v: T.length, l: 'Trips (line-haul and feeder)' },
          { v: T.filter((t) => t.st === 'Departed').length, l: 'On the road', tone: 'k' },
          { v: inr(total), l: 'Operating cost (est.)' },
          { v: inr(perShipment), l: 'Cost per shipment' },
        ]}
      />

      <Card title="Regional hubs">
        <Table cols={['Gateway', 'Stations', 'Inbound trips#', 'Outbound trips#', 'Shipments at stations#', 'On time', '']}>
          {hs.map((h) => {
            const sts = Object.keys(STATIONS).filter((k) => stationCity(k) === h)
            const x = metrics(L.filter((o) => o.city === h))
            return (
              <tr key={h}>
                <Td>
                  <b>{HUBS[h].name}</b>
                  <br />
                  <small className="font-mono">{h}</small>
                </Td>
                <Td>{sts.map((k) => <Chip key={k}>{STATIONS[k].name}</Chip>)}</Td>
                <Td num>{T.filter((t) => t.kind === 'Line-haul' && t.to === h).length}</Td>
                <Td num>{T.filter((t) => t.kind === 'Line-haul' && t.from === h).length}</Td>
                <Td num>{L.filter((o) => o.city === h && ['INB', 'DS', 'HOLD', 'NDR'].includes(o.st)).length}</Td>
                <Td><SlaBadge v={x.sla} /></Td>
                <Td><LinkBtn onClick={() => openIn.city(h)}>City view</LinkBtn></Td>
              </tr>
            )
          })}
        </Table>
      </Card>

      <Card title="Transport corridors">
        {Object.keys(lanes).length ? (
          <Table cols={['Corridor', 'Trips#', 'Running#', 'Shipments#', 'Km#', 'Vehicle fill', 'Trip cost#', 'Allocated / shipment#']}>
            {Object.entries(lanes)
              .sort((a, b) => b[1].cost - a[1].cost)
              .map(([k, x]) => {
                const fill = x.cap ? Math.round((x.wt / x.cap) * 100) : 0
                return (
                  <tr key={k}>
                    <Td><b className="font-mono">{k}</b></Td>
                    <Td num>{x.trips}</Td>
                    <Td num>{x.run}</Td>
                    <Td num>{x.shp}</Td>
                    <Td num>{fmtN(x.km)}</Td>
                    <Td className="min-w-[130px]">
                      <Meter value={fill} warn={fill < 40} />
                      {fill < 40 && <small className="text-accent">Consolidate loads</small>}
                    </Td>
                    <Td num>{inr(x.cost)}</Td>
                    <Td num>{inr(x.shp ? x.alloc / x.shp : 0)}</Td>
                  </tr>
                )
              })}
          </Table>
        ) : (
          <Empty>No line-haul trips in this region and date range</Empty>
        )}
      </Card>

      <Grid>
        <Card title="Capacity">
          <Bars
            fmt={(v) => `${v}%`}
            rows={hs.map((h) => {
              const sts = Object.keys(STATIONS).filter((k) => stationCity(k) === h)
              const cap = sts.reduce((a, k) => a + RIDERS[k].length, 0) * 20
              const load = L.filter((o) => o.city === h && ['DS', 'OFD', 'INB'].includes(o.st)).length
              return [`${CITIES[h]} last mile`, Math.round((load / Math.max(1, cap)) * 100)]
            })}
          />
          <p className="mt-2 text-[13.5px] text-muted">Last-mile load against rider capacity (20 drops per rider per day).</p>
        </Card>
        <Card title="Cost breakdown">
          <Bars fmt={inr} rows={[['Line-haul', lh], ['Last mile', lm], ['First mile', fm], ['Hub handling', hd]]} />
          <p className="mt-2 text-[13.5px] text-muted">
            Line-haul at ₹16–52/km by vehicle, allocated by share of vehicle capacity; last mile ₹38 per attempt; first mile ₹22; ₹9 per hub touch (3 touches).
          </p>
        </Card>
      </Grid>
      <Note>
        Covers every city in the region; the header business and date range filters apply, the city and hub filters do not. Costs use standard Delivez per-km and handling rates on sample data.
      </Note>
    </>
  )
}
