import { useSearchParams } from 'react-router-dom'
import { useScope } from '@/context/ScopeContext.jsx'
import { CITIES, STATIONS } from '@/config/scope.js'
import { HUBS, RIDERS, ST, fcCity, metrics, stationCity } from '@/data/network.js'
import { fo } from '@/data/hub.js'
import { Badge, Bars, Card, Empty, Grid, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fmtN, inr, pct } from '@/utils/format.js'
import CityMap from './components/CityMap.jsx'
import { CcTabs, HeadSelect, ScopeNote, SetInHeader, countBy, useNow, useTower } from './components/shared.jsx'
import { USE_API } from '@/config/env.js'
import { LiveCityDashboard } from './components/LiveDash.jsx'

const hash = (s) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return ((h >>> 0) % 10000) / 10000
}

function SampleCityDashboard() {
  const { scope } = useScope()
  const [params, setParams] = useSearchParams()
  const net = useTower()
  // Any gateway city can be picked; an unknown ?city= falls back to Bengaluru.
  const allowed = Object.keys(HUBS)
  const q = params.get('city')
  const h = scope.city || (allowed.includes(q) ? q : 'BLR')
  const L = net.orders.filter((o) => o.city === h || fcCity(o.fc) === h)
  const Ld = L.filter((o) => o.city === h)
  const m = metrics(Ld)
  const sts = Object.keys(STATIONS).filter((k) => stationCity(k) === h)
  const runs = net.drs.filter((d) => sts.includes(d.stn))
  const c = countBy(Ld)
  const feeders = net.T.filter((t) => t.kind === 'Feeder' && (t.to === h || sts.includes(t.to))).length
  useNow(20e3) // the live map refreshes every 20 seconds

  return (
    <>
      <CcTabs />
      <PageHead
        title={`${CITIES[h]}: ${m.ofd} out for delivery, ${m.late} late`}
        sub="Live city map, orders, local fleet and crew."
        actions={
          scope.city ? (
            <SetInHeader what="City" />
          ) : (
            <HeadSelect label="City" value={h} onChange={(v) => setParams({ city: v })} options={allowed.map((k) => [k, CITIES[k]])} />
          )
        }
      />
      <Kpis
        items={[
          { v: fmtN(Ld.length), l: 'Orders to this city' },
          { v: fmtN(L.filter((o) => fcCity(o.fc) === h).length), l: 'Orders from city FC' },
          { v: m.ofd, l: 'Out for delivery', tone: 'k' },
          { v: m.del, l: 'Delivered' },
          { v: pct(m.sla), l: 'On time' },
          { v: m.ndr, l: 'Undelivered', tone: m.ndr ? 'r' : '', to: '/exceptions-ndr/failed-deliveries' },
          { v: inr(m.cod), l: 'COD collected' },
        ]}
      />

      <Grid cols="g21">
        <Card title="Live city map">
          <CityMap city={h} orders={Ld} name={CITIES[h]} />
          <p className="mt-2 text-[13.5px] text-muted">
            Schematic. Station circles show shipments waiting; yellow dots are riders with shipments out; green delivered, red failed. Refreshes every 20 seconds.
          </p>
        </Card>
        <Card title="Orders by stage">
          {Ld.length ? <Bars rows={['NEW', 'RTD', 'MAN', 'LH', 'INB', 'DS', 'OFD', 'HOLD', 'NDR', 'DEL', 'RTO'].filter((s) => c[s]).map((s) => [ST[s][0], c[s]])} labelW={130} /> : <Empty>No orders</Empty>}
        </Card>
      </Grid>

      <Grid>
        <Card title="Local fleet">
          <Table cols={['Rider', 'Station', 'On run#', 'Delivered#', 'Failed#', 'COD held#', 'Status']}>
            {sts.flatMap((k) =>
              RIDERS[k].map((r) => {
                // every run sheet of this rider in scope, and the shipments on them
                const ds = runs.filter((d) => d.rider === r)
                const os = ds.flatMap((d) => d.ids.map(fo)).filter(Boolean)
                const del = os.filter((o) => o.pod && o.pod.rider === r)
                const open = ds.some((d) => d.st === 'Open')
                return (
                  <tr key={r}>
                    <Td><b>{r}</b></Td>
                    <Td>{STATIONS[k].name}</Td>
                    <Td num>{os.filter((o) => o.st === 'OFD').length}</Td>
                    <Td num>{del.length}</Td>
                    <Td num>{os.filter((o) => ['NDR', 'RTO'].includes(o.st)).length}</Td>
                    <Td num>{inr(open ? del.filter((o) => o.pod.pm === 'Cash').reduce((a, o) => a + o.cod, 0) : 0)}</Td>
                    <Td><Badge tone={open ? 'y' : 'n'}>{open ? 'On run' : 'At station'}</Badge></Td>
                  </tr>
                )
              }),
            )}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">Feeder vans today: {feeders}</p>
        </Card>
        <Card title="Crew on shift">
          <Table cols={['Station', 'Supervisors#', 'Sorters#', 'Riders#', 'Workload#']}>
            {sts.map((k) => (
              <tr key={k}>
                <Td><b>{STATIONS[k].name}</b></Td>
                <Td num>1</Td>
                <Td num>{2 + Math.round(hash(k) * 3)}</Td>
                <Td num>{RIDERS[k].length}</Td>
                <Td num>{Ld.filter((o) => o.stn === k && ['INB', 'DS', 'OFD', 'HOLD'].includes(o.st)).length} shipments</Td>
              </tr>
            ))}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">Crew sizes are the planned roster for the current shift (sample).</p>
        </Card>
      </Grid>
      <ScopeNote />
    </>
  )
}

// api mode: the same screen on live shipments (step I)
export default function CityDashboard(props) {
  return USE_API ? <LiveCityDashboard {...props} /> : <SampleCityDashboard {...props} />
}
