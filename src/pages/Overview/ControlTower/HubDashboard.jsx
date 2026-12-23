import { useSearchParams } from 'react-router-dom'
import { useScope } from '@/context/ScopeContext.jsx'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HOUR, HUBS, fcCity, stationCity } from '@/data/network.js'
import { fo, tripOrders } from '@/data/hub.js'
import { Bars, Card, Empty, Grid, Kpis, PageHead, StatusBadge } from '@/components/ui'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { fT } from '@/utils/format.js'
import { CcTabs, HeadSelect, ScopeNote, SetInHeader, useNow, useTower } from './components/shared.jsx'
import { USE_API } from '@/config/env.js'
import { LiveHubDashboard } from './components/LiveTower.jsx'

// Inbound / outbound list: reference, detail, time, note (no header row).
const MiniTable = ({ rows, empty }) =>
  rows.length ? (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[14.5px]">
        <tbody>
          {rows.slice(0, 10).map((r) => (
            <tr key={r[0]} className="border-b border-line">
              <td className="px-2 py-2 align-top font-mono">{r[0]}</td>
              <td className="px-2 py-2 align-top">{r[1]}</td>
              <td className="whitespace-nowrap px-2 py-2 align-top">{r[2] ? fT(r[2]) : ''}</td>
              <td className="px-2 py-2 align-top"><small className="text-muted">{r[3]}</small></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty>{empty}</Empty>
  )

function SampleHubDashboard() {
  const { scope } = useScope()
  const [params, setParams] = useSearchParams()
  const net = useTower()
  const now = useNow(60e3)
  const L = net.orders

  const list = [
    ...Object.keys(FCS).filter((k) => net.cityOK(fcCity(k))).map((k) => [k, `${FCS[k].name} · FC`]),
    ...Object.keys(HUBS).filter((k) => net.cityOK(k)).map((k) => [`GW:${k}`, `${HUBS[k].name} · gateway`]),
    ...Object.keys(STATIONS).filter((k) => net.cityOK(stationCity(k))).map((k) => [k, `${STATIONS[k].name} · station`]),
  ]
  // Koramangala DS opens first when it is in scope, as in the command centre.
  const wanted = scope.hub || params.get('hub') || 'BLR-KRM'
  const h = list.some(([k]) => k === wanted) || (scope.hub && (FCS[wanted] || STATIONS[wanted])) ? wanted : list[0]?.[0]

  if (!h) return <Empty>No hubs in the current scope</Empty>

  let name, loc, inbound, outbound, sort, pending
  if (FCS[h]) {
    name = FCS[h].name
    loc = name
    inbound = net.STO.filter((x) => x.to === h && x.st === 'In transit').map((x) => [x.id, `${x.from} → ${x.to}`, x.eta, `${x.lines.reduce((a, l) => a + l.q, 0)} units`])
    outbound = net.T.filter((t) => t.fc === h && t.st !== 'Arrived').map((t) => [t.id, `${t.from} → ${t.to} · ${t.veh}`, t.st === 'Planned' ? t.etd : t.dep, `${tripOrders(t).length} shp · ${t.st}`])
    sort = L.filter((o) => o.fc === h && ['NEW', 'RTD'].includes(o.st))
    pending = L.filter((o) => o.fc === h && ['NEW', 'RTD', 'MAN'].includes(o.st))
  } else if (h.startsWith('GW:')) {
    const g = h.slice(3)
    name = HUBS[g].name
    loc = name
    inbound = net.T.filter((t) => t.to === g && t.st === 'Departed').map((t) => [t.id, `${t.from} → ${t.to} · ${t.veh}`, t.eta, `${tripOrders(t).length} shp`])
    outbound = net.T.filter((t) => t.from === g && t.kind === 'Line-haul' && t.st !== 'Arrived').map((t) => [t.id, `${t.from} → ${t.to}`, t.st === 'Planned' ? t.etd : t.dep, `${tripOrders(t).length} shp · ${t.st}`])
    sort = L.filter((o) => o.city === g && o.st === 'INB')
    pending = L.filter((o) => o.city === g && ['INB', 'LH'].includes(o.st))
  } else {
    name = STATIONS[h].name
    loc = `${name}, ${STATIONS[h].cn}`
    inbound = L.filter((o) => o.stn === h && o.st === 'INB').map((o) => [o.awb, `${o.cust} · from ${o.fc}`, o.sla, 'awaiting inbound scan'])
    outbound = net.drs
      .filter((d) => d.stn === h && d.st === 'Open')
      .map((d) => [d.id, d.rider, d.t, `${d.ids.map(fo).filter((o) => o?.st === 'OFD').length} still out`])
    sort = L.filter((o) => o.stn === h && o.st === 'DS')
    pending = L.filter((o) => o.stn === h && ['INB', 'DS', 'HOLD', 'NDR'].includes(o.st))
  }

  const ages = [0, 0, 0, 0]
  pending.forEach((o) => {
    const a = Math.max(0, (now - (o.ev.at(-1)?.t ?? o.created)) / HOUR)
    ages[a < 2 ? 0 : a < 6 ? 1 : a < 12 ? 2 : 3]++
  })
  const scans = Array(12).fill(0)
  L.forEach((o) =>
    o.ev.forEach((e) => {
      const ago = Math.max(0, (now - e.t) / HOUR) // events logged after the page loaded count in the latest bucket
      if (ago < 24 && (e.loc === loc || e.loc?.startsWith(name))) scans[11 - Math.floor(ago / 2)]++
    }),
  )
  const maxScan = Math.max(...scans, 1)

  return (
    <>
      <CcTabs />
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
          <Bars rows={[['Under 2 h', ages[0]], ['2–6 h', ages[1]], ['6–12 h', ages[2]], ['Over 12 h', ages[3]]]} labelW={100} />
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

// api mode: the same screen on live shipments (step E2)
export default function HubDashboard(props) {
  return USE_API ? <LiveHubDashboard {...props} /> : <SampleHubDashboard {...props} />
}
