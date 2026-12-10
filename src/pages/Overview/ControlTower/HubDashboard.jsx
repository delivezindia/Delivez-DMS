import { useSearchParams } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { useScope } from '@/context/ScopeContext.jsx'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HOUR, HUBS, NOW, fcCity, stationCity } from '@/data/network.js'
import { Bars, Card, Empty, Grid, Kpis, PageHead, StatusBadge, Table, Td } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT } from '@/utils/format.js'
import DashboardTabs from './components/DashboardTabs.jsx'
import { HeadSelect, ScopeNote, SetInHeader } from './components/shared.jsx'


export default function HubDashboard() {
  const { scope } = useScope()
  const [params, setParams] = useSearchParams()
  const net = useNetwork()
  const L = net.orders

  const list = [
    ...Object.keys(FCS).filter((k) => net.cityOK(fcCity(k))).map((k) => [k, `${FCS[k].name} · FC`]),
    ...Object.keys(HUBS).filter((k) => net.cityOK(k)).map((k) => [`GW:${k}`, `${HUBS[k].name} · gateway`]),
    ...Object.keys(STATIONS).filter((k) => net.cityOK(stationCity(k))).map((k) => [k, `${STATIONS[k].name} · station`]),
  ]
  const wanted = scope.hub || params.get('hub')
  const h = list.some(([k]) => k === wanted) || scope.hub ? wanted : list[0]?.[0]

  if (!h)
    return (
      <>
        <DashboardTabs />
        <Empty>No hubs in the current scope</Empty>
      </>
    )

  let name, inbound, outbound, sort, pending
  if (FCS[h]) {
    const city = fcCity(h)
    name = FCS[h].name
    inbound = net.transfers.filter((x) => x.to === h && x.st === 'In transit').map((x) => [x.id, `${x.from} → ${x.to}`, x.eta, `${x.units} units`])
    outbound = net.trips.filter((t) => t.from === city && t.kind === 'Line-haul' && t.st !== 'Arrived').map((t) => [t.id, `${t.from} → ${t.to} · ${t.veh}`, t.st === 'Planned' ? t.etd : t.dep, `${t.shp} shp · ${t.st}`])
    sort = L.filter((o) => o.fc === h && ['NEW', 'RTD'].includes(o.st))
    pending = L.filter((o) => o.fc === h && ['NEW', 'RTD', 'MAN'].includes(o.st))
  } else if (h.startsWith('GW:')) {
    const g = h.slice(3)
    name = HUBS[g].name
    inbound = net.trips.filter((t) => t.to === g && t.st === 'Departed').map((t) => [t.id, `${t.from} → ${t.to} · ${t.veh}`, t.eta, `${t.shp} shp`])
    outbound = net.trips.filter((t) => t.from === g && t.kind === 'Line-haul' && t.st !== 'Arrived').map((t) => [t.id, `${t.from} → ${t.to}`, t.st === 'Planned' ? t.etd : t.dep, `${t.shp} shp · ${t.st}`])
    sort = L.filter((o) => o.city === g && o.st === 'INB')
    pending = L.filter((o) => o.city === g && ['INB', 'LH'].includes(o.st))
  } else {
    name = STATIONS[h].name
    inbound = L.filter((o) => o.stn === h && o.st === 'INB').map((o) => [o.awb, `${o.cust} · from ${o.fc}`, o.sla, 'awaiting inbound scan'])
    outbound = net.drs.filter((d) => d.stn === h && d.st === 'Open').map((d) => [d.id, d.rider, d.t, `${d.ids.length} on run`])
    sort = L.filter((o) => o.stn === h && o.st === 'DS')
    pending = L.filter((o) => o.stn === h && ['INB', 'DS', 'HOLD', 'NDR'].includes(o.st))
  }

  const ages = [0, 0, 0, 0]
  pending.forEach((o) => {
    const a = (NOW - o.ev[o.ev.length - 1].t) / HOUR
    ages[a < 2 ? 0 : a < 6 ? 1 : a < 12 ? 2 : 3]++
  })
  const scans = Array(12).fill(0)
  L.forEach((o) =>
    o.ev.forEach((e) => {
      const ago = (NOW - e.t) / HOUR
      if (ago < 24 && e.loc === name) scans[11 - Math.floor(ago / 2)]++
    }),
  )
  const maxScan = Math.max(...scans, 1)

  const MiniTable = ({ rows, empty }) =>
    rows.length ? (
      <Table cols={['Ref', 'Detail', 'Time', '']}>
        {rows.slice(0, 10).map((r) => (
          <tr key={r[0]}>
            <Td className="font-mono">{r[0]}</Td>
            <Td>{r[1]}</Td>
            <Td>{r[2] ? fT(r[2]) : ''}</Td>
            <Td><small className="text-muted">{r[3]}</small></Td>
          </tr>
        ))}
      </Table>
    ) : (
      <Empty>{empty}</Empty>
    )

  return (
    <>
      <DashboardTabs />
      <PageHead
        title={`${name}: ${pending.length} shipments pending`}
        sub="Inbound, outbound, sorting and pending workload for one hub."
        actions={scope.hub ? <SetInHeader what="Hub" /> : <HeadSelect label="Hub" value={h} onChange={(v) => setParams({ hub: v })} options={list} />}
      />
      <Kpis
        items={[
          { v: inbound.length, l: 'Inbound expected' },
          { v: outbound.length, l: 'Outbound open' },
          { v: sort.length, l: 'Waiting to sort', tone: 'k' },
          { v: pending.length, l: 'Pending workload', tone: pending.length > 8 ? 'r' : '' },
          { v: ages[3], l: 'Pending over 12 h', tone: ages[3] ? 'r' : '' },
        ]}
      />
      <Grid>
        <Card title="Inbound">
          <MiniTable rows={inbound} empty="Nothing inbound" />
        </Card>
        <Card title="Outbound">
          <MiniTable rows={outbound} empty="Nothing outbound" />
        </Card>
      </Grid>
      <Grid>
        <Card title="Pending workload by age">
          <Bars rows={[['Under 2 h', ages[0]], ['2–6 h', ages[1]], ['6–12 h', ages[2]], ['Over 12 h', ages[3], null, '#D40511']]} labelW={100} />
          <h2 className="mb-2 mt-4 font-display text-[19px] font-bold">Waiting to sort</h2>
          {sort.length ? (
            sort.slice(0, 8).map((o) => (
              <div key={o.id} className="flex justify-between gap-2.5 border-b border-line py-2 text-[14.5px]">
                <span>
                  <AwbLink o={o} /> {o.cust}
                </span>
                <StatusBadge st={o.st} />
              </div>
            ))
          ) : (
            <Empty>Sort queue is clear</Empty>
          )}
        </Card>
        <Card title="Scans at this hub, last 24 hours">
          <div className="grid h-[180px] grid-cols-12 items-end gap-1.5 pb-5">
            {scans.map((v, i) => (
              <div key={i} title={`${v} scans`} className="relative flex h-full items-end">
                <i className="block min-h-0.5 w-full rounded-t bg-brand" style={{ height: `${(v / maxScan) * 100}%` }} />
                <small className="absolute -bottom-[18px] left-0 whitespace-nowrap text-[11px] text-muted">{i % 3 === 0 ? `-${24 - i * 2}h` : ''}</small>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[13.5px] text-muted">Two-hour buckets, oldest on the left.</p>
        </Card>
      </Grid>
      <ScopeNote />
    </>
  )
}
