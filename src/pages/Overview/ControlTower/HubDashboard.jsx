import { Link, useSearchParams } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { useScope } from '@/context/ScopeContext.jsx'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HOUR, HUBS, fcCity, stationCity } from '@/data/network.js'
import { Bars, Card, Empty, Grid, Kpis, PageHead, StatusBadge, Table, Td } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT, plural } from '@/utils/format.js'
import DashboardTabs from './components/DashboardTabs.jsx'
import { HeadSelect, ScopeNote, SetInHeader, useNow } from './components/shared.jsx'
import { hubLoad } from './hooks/useAlerts.js'

const MiniTable = ({ rows, empty, time }) =>
  rows.length ? (
    <>
      <Table cols={['Ref', 'Detail', time, '']}>
        {rows.slice(0, 10).map((r) => (
          <tr key={r[0]}>
            <Td className="font-mono">{r[0]}</Td>
            <Td>{r[1]}</Td>
            <Td className="whitespace-nowrap">{r[2] ? fT(r[2]) : '—'}</Td>
            <Td><small className="text-muted">{r[3]}</small></Td>
          </tr>
        ))}
      </Table>
      {rows.length > 10 && <p className="mt-2 text-[13.5px] text-muted">Showing 10 of {rows.length}.</p>}
    </>
  ) : (
    <Empty>{empty}</Empty>
  )

export default function HubDashboard() {
  const { scope } = useScope()
  const [params, setParams] = useSearchParams()
  const net = useNetwork()
  const now = useNow(60e3)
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
        <PageHead title="Hub dashboard" sub="Inbound, outbound, sorting and pending workload for one hub." />
        <Empty>No hubs in the current scope</Empty>
      </>
    )

  let name, inbound, outbound, sort, pending, inT, outT
  if (FCS[h]) {
    name = FCS[h].name
    inT = 'ETA'
    outT = 'Departs'
    inbound = net.transfers.filter((x) => x.to === h && x.st === 'In transit').map((x) => [x.id, `Stock transfer ${x.from} → ${x.to}`, x.eta, `${x.units} units`])
    // Everything leaving this FC: line-haul to other gateways and feeder vans to same-city stations.
    outbound = net.trips.filter((t) => t.fc === h && t.st !== 'Arrived').map((t) => [t.id, `${t.kind} ${t.from} → ${t.to} · ${t.veh}`, t.st === 'Planned' ? t.etd : t.dep, `${t.shp} shp · ${t.st}`])
    sort = L.filter((o) => o.fc === h && ['NEW', 'RTD'].includes(o.st))
    pending = L.filter((o) => o.fc === h && ['NEW', 'RTD', 'MAN'].includes(o.st))
  } else if (h.startsWith('GW:')) {
    const g = h.slice(3)
    name = HUBS[g].name
    inT = 'ETA'
    outT = 'Departs'
    inbound = net.trips.filter((t) => t.to === g && t.st === 'Departed').map((t) => [t.id, `${t.from} → ${t.to} · ${t.veh}`, t.eta, `${t.shp} shp`])
    // Gateway-to-gateway line-haul (trips that start at an FC are listed on that FC).
    outbound = net.trips.filter((t) => t.from === g && !t.fc && t.kind === 'Line-haul' && t.st !== 'Arrived').map((t) => [t.id, `${t.from} → ${t.to} · ${t.veh}`, t.st === 'Planned' ? t.etd : t.dep, `${t.shp} shp · ${t.st}`])
    sort = L.filter((o) => o.city === g && o.st === 'INB')
    pending = L.filter((o) => o.city === g && ['INB', 'LH'].includes(o.st))
  } else {
    name = STATIONS[h].name
    inT = 'SLA due'
    outT = 'Run started'
    inbound = L.filter((o) => o.stn === h && o.st === 'INB').map((o) => [o.awb, `${o.cust} · from ${o.fc}`, o.sla, 'awaiting inbound scan'])
    outbound = net.drs
      .filter((d) => d.stn === h && d.st === 'Open')
      .map((d) => [d.id, d.rider, d.t, `${ofdOf(L, d)} out of ${plural(d.ids.length, 'drop')}`])
    sort = L.filter((o) => o.stn === h && o.st === 'DS')
    pending = L.filter((o) => o.stn === h && ['INB', 'DS', 'HOLD', 'NDR'].includes(o.st))
  }
  const cap = FCS[h] || STATIONS[h] ? hubLoad(h) : null
  const util = cap ? Math.round((cap[0] / cap[1]) * 100) : null

  const ages = [0, 0, 0, 0]
  pending.forEach((o) => {
    const a = Math.max(0, (now - (o.ev.at(-1)?.t ?? o.created)) / HOUR)
    ages[a < 2 ? 0 : a < 6 ? 1 : a < 12 ? 2 : 3]++
  })
  const scans = Array(12).fill(0)
  L.forEach((o) =>
    o.ev.forEach((e) => {
      const ago = Math.max(0, (now - e.t) / HOUR) // events logged after the page loaded count in the latest bucket
      if (ago < 24 && e.loc === name) scans[11 - Math.floor(ago / 2)]++
    }),
  )
  const maxScan = Math.max(...scans, 1)

  return (
    <>
      <DashboardTabs />
      <PageHead
        title={`${name}: ${plural(pending.length, 'shipment')} pending`}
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
          ...(cap ? [{ v: `${util}%`, l: `Storage used (${cap[0]} of ${cap[1]})`, tone: util > 90 ? 'r' : '', to: '/hub-operations/hub-capacity' }] : []),
        ]}
      />
      {util > 90 && (
        <p className="mb-4 rounded-lg border border-accent bg-[#fde8ea] px-3.5 py-2.5 text-[14.5px] font-semibold text-accent">
          Over 90% of storage used: a High alert has gone to the hub manager.{' '}
          <Link to="/control-tower/alert-centre" className="underline">Alert centre</Link>
        </p>
      )}
      <Grid>
        <Card title="Inbound">
          <MiniTable rows={inbound} empty="Nothing inbound" time={inT} />
        </Card>
        <Card title="Outbound">
          <MiniTable rows={outbound} empty="Nothing outbound" time={outT} />
        </Card>
      </Grid>
      <Grid>
        <Card title="Pending workload by age">
          <Bars rows={[['Under 2 h', ages[0]], ['2–6 h', ages[1]], ['6–12 h', ages[2]], ['Over 12 h', ages[3], null, '#D40511']]} labelW={100} />
          <h2 className="mb-2 mt-4 font-display text-[19px] font-bold">Waiting to sort</h2>
          {sort.length ? (
            sort.slice(0, 8).map((o) => (
              <div key={o.id} className="flex justify-between gap-2.5 border-b border-line py-2 text-[14.5px]">
                <span className="min-w-0 truncate">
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

// Shipments of a run sheet still out with the rider.
function ofdOf(L, d) {
  const ids = new Set(d.ids)
  return L.filter((o) => ids.has(o.id) && o.st === 'OFD').length
}
