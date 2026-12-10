import { useSearchParams } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { useScope } from '@/context/ScopeContext.jsx'
import { CITIES, STATIONS } from '@/config/scope.js'
import { RIDERS, ST, fcCity, metrics, stationCity } from '@/data/network.js'
import { Badge, Bars, Card, Empty, Grid, Kpis, PageHead, Table, Td } from '@/components/ui'
import { fmtN, inr, pct } from '@/utils/format.js'
import CityMap from './components/CityMap.jsx'
import { HeadSelect, ScopeNote, SetInHeader, countBy, useNow } from './components/shared.jsx'

export default function CityDashboard() {
  const { scope } = useScope()
  const [params, setParams] = useSearchParams()
  const net = useNetwork()
  // Only cities inside the header region can be picked; an unknown ?city= falls back to the first of them.
  const allowed = Object.keys(CITIES).filter((k) => net.cityOK(k))
  const q = params.get('city')
  const h = scope.city || (allowed.includes(q) ? q : allowed[0])
  const L = net.orders.filter((o) => o.city === h || fcCity(o.fc) === h)
  const Ld = L.filter((o) => o.city === h)
  const m = metrics(Ld)
  const sts = Object.keys(STATIONS).filter((k) => stationCity(k) === h)
  const runs = net.drs.filter((d) => sts.includes(d.stn))
  const c = countBy(Ld)
  const feeders = net.trips.filter((t) => t.kind === 'Feeder' && (t.to === h || sts.includes(t.to))).length
  useNow(20e3) // the live map refreshes every 20 seconds

  return (
    <>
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
                const mine = Ld.filter((o) => o.rider === r)
                const onRun = runs.filter((d) => d.rider === r && d.st === 'Open')
                const open = onRun.length > 0
                const runIds = new Set(onRun.flatMap((d) => d.ids))
                const del = mine.filter((o) => o.st === 'DEL')
                return (
                  <tr key={r}>
                    <Td><b>{r}</b></Td>
                    <Td>{STATIONS[k].name}</Td>
                    <Td num>{mine.filter((o) => o.st === 'OFD').length}</Td>
                    <Td num>{del.length}</Td>
                    <Td num>{mine.filter((o) => ['NDR', 'RTO'].includes(o.st)).length}</Td>
                    <Td num>{inr(del.filter((o) => runIds.has(o.id) && o.pod?.pm === 'Cash').reduce((a, o) => a + o.cod, 0))}</Td>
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
            {sts.map((k, i) => (
              <tr key={k}>
                <Td><b>{STATIONS[k].name}</b></Td>
                <Td num>1</Td>
                <Td num>{2 + ((i * 3 + k.length) % 4)}</Td>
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
