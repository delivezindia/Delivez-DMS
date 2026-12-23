import { useSearchParams } from 'react-router-dom'
import { useScope } from '@/context/ScopeContext.jsx'
import { CITIES, REGIONS, STATIONS } from '@/config/scope.js'
import { HUBS, RIDERS, VCAP, fcCity, metrics, stationCity, tripCost, tripKm } from '@/data/network.js'
import { hubCity, tripOrders } from '@/data/hub.js'
import { Bars, Card, Chip, Empty, Grid, Kpis, LinkBtn, Meter, PageHead, SlaBadge, Table, Td } from '@/components/ui'
import { fmtN, inr, pct } from '@/utils/format.js'
import { CcTabs, HeadSelect, ScopeNote, SetInHeader, allocOf, tripWtOf, useOpenIn, useTower } from './components/shared.jsx'
import { USE_API } from '@/config/env.js'
import { LiveRegionalDashboard } from './components/LiveDash.jsx'

function SampleRegionalDashboard() {
  const { scope } = useScope()
  const [params, setParams] = useSearchParams()
  const openIn = useOpenIn()
  const net = useTower()
  const q = params.get('reg')
  const r = REGIONS[scope.reg] ? scope.reg : REGIONS[q] ? q : 'S' // an unknown ?reg falls back instead of crashing
  const { name: rn, cities: hs } = REGIONS[r]
  const L = net.orders.filter((o) => hs.includes(o.city) || hs.includes(fcCity(o.fc)))
  const m = metrics(L)
  const T = net.T.filter((t) => hs.includes(t.from) || hs.includes(t.to) || hs.includes(hubCity(t.to)))

  const lanes = {}
  T.filter((t) => t.kind === 'Line-haul').forEach((t) => {
    const k = [t.from, t.to].sort().join('–')
    const x = (lanes[k] ??= { trips: 0, run: 0, shp: 0, km: 0, cost: 0, alloc: 0, wt: 0, cap: 0 })
    x.trips++
    x.shp += tripOrders(t).length
    x.km += tripKm(t)
    x.cost += tripCost(t)
    x.alloc += allocOf(t)
    x.wt += tripWtOf(t)
    x.cap += VCAP[t.vt] || 5000
    if (t.st === 'Departed') x.run++
  })

  const lh = T.reduce((a, t) => a + allocOf(t), 0)
  const lm = m.del * 38 + L.filter((o) => o.att).reduce((a, o) => a + o.att * 38, 0)
  const fm = L.length * 22
  const hd = L.length * 9 * 3
  const total = lh + lm + fm + hd

  return (
    <>
      <CcTabs />
      <PageHead
        title={`${rn} region: ${Object.keys(lanes).length} corridors, ${inr(total)} operating cost`}
        sub="Regional hubs, transport corridors, capacity and costs."
        actions={
          scope.reg ? (
            <SetInHeader what="Region" />
          ) : (
            <HeadSelect label="Region" value={r} onChange={(v) => setParams({ reg: v })} options={Object.entries(REGIONS).map(([k, v]) => [k, v.name])} />
          )
        }
      />
      <Kpis
        items={[
          { v: fmtN(m.n), l: 'Shipments in region' },
          { v: pct(m.sla), l: 'On time' },
          { v: T.length, l: 'Trips' },
          { v: T.filter((t) => t.st === 'Departed').length, l: 'On the road', tone: 'k' },
          { v: inr(total), l: 'Operating cost (est.)' },
          { v: inr(m.n ? total / m.n : 0), l: 'Cost per shipment' },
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
                <Td num>{T.filter((t) => t.to === h).length}</Td>
                <Td num>{T.filter((t) => t.from === h && t.kind === 'Line-haul').length}</Td>
                <Td num>{L.filter((o) => o.city === h && ['INB', 'DS', 'HOLD', 'OFD', 'NDR'].includes(o.st)).length}</Td>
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
              const cap = sts.length * (RIDERS[sts[0]]?.length ?? 0) * 20
              const load = L.filter((o) => o.city === h && ['DS', 'OFD', 'INB'].includes(o.st)).length
              return [`${CITIES[h]} last mile`, Math.round((load / Math.max(1, cap)) * 100)]
            })}
          />
          <p className="mt-2 text-[13.5px] text-muted">Last-mile load against rider capacity (20 drops per rider per day).</p>
        </Card>
        <Card title="Cost breakdown">
          <Bars fmt={inr} rows={[['Line-haul', lh], ['Last mile', lm], ['First mile', fm], ['Hub handling', hd]]} />
          <p className="mt-2 text-[13.5px] text-muted">
            Line-haul at ₹16–52/km by vehicle, allocated to these shipments by their share of vehicle weight capacity; last mile ₹38 per attempt; first mile ₹22; ₹9 per hub touch.
          </p>
        </Card>
      </Grid>
      <ScopeNote />
    </>
  )
}

// api mode: the same screen on live shipments (step I)
export default function RegionalDashboard(props) {
  return USE_API ? <LiveRegionalDashboard {...props} /> : <SampleRegionalDashboard {...props} />
}
