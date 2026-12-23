// Control Tower on live data (api mode): Network overview and Hub dashboard. Same layout and wording as the reference;
// counts come from the server in the artifact's status codes (Backend src/dms/services/tower.js).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useScope } from '@/context/ScopeContext.jsx'
import { DATE_RANGES } from '@/config/scope.js'
import { PIPELINE, ST } from '@/data/network.js'
import { towerApi } from '@/services/dmsApi.js'
import { Bars, Card, Empty, Grid, Kpis, LinkBtn, Note, PageHead, StatusBadge, Table, Td } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { CcTabs, HeadSelect } from './shared.jsx'

export const DAYS = { today: 1, yday: 2, '7d': 7, '30d': 30, all: 365 }
const KPI = [
  ['NEW', 'New from WMS/OMS', '/delivery-management/all-deliveries'],
  ['RTD', 'Ready to dispatch', '/outbound-dispatch/dispatch-planning'],
  ['LH', 'On line-haul', '/transport-management/line-haul-and-feeder-trips'],
  ['INB', 'Inbound due', '/lastmile-dispatch/manual-dispatch'],
  ['DS', 'At stations', '/lastmile-dispatch/manual-dispatch'],
  ['OFD', 'Out for delivery', '/lastmile-dispatch/riders-on-run'],
  ['DEL', 'Delivered', '/lastmile-dispatch/riders-on-run', 'k'],
  ['NDR', 'Undelivered', '/exceptions-ndr/failed-deliveries', 'r'],
]

const Row = ({ label, children }) => (
  <div className="flex justify-between gap-2.5 border-b border-line py-2 text-[14.5px]">
    <span>{label}</span>
    {children}
  </div>
)

export const useLive = (fn, deps) => {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const seq = useRef(0)
  const shown = useRef(false) // this view's data is on screen: a failed auto-refresh keeps it instead of blanking the board
  const load = useCallback(async () => {
    const my = ++seq.current
    try {
      const x = await fn()
      if (my === seq.current) { setD(x); setErr(''); shown.current = true }
    } catch (e) { if (my === seq.current && !shown.current) setErr(e.message || 'Could not load') }
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    shown.current = false
    setErr('')
    load()
    const id = setInterval(load, 60e3) // a control tower refreshes on its own
    return () => clearInterval(id)
  }, [load])
  return { d, err, load }
}

export function LiveNetworkOverview() {
  const { scope } = useScope()
  const days = DAYS[scope.rng] || 7
  const range = (DATE_RANGES.find(([k]) => k === scope.rng)?.[1] ?? 'All time').toLowerCase()
  const { d, err, load } = useLive(() => towerApi.overview({ days }), [days])
  const c = d?.counts || {}
  const exc = (c.NDR || 0) + (c.RTO || 0)
  return (
    <>
      <PageHead
        title={`${c.DEL || 0} delivered, ${exc} exceptions on the network`}
        sub={`Live control tower across ${d?.warehouses ?? 0} fulfilment centres and ${d?.hubs ?? 0} delivery stations · ${d?.total ?? 0} shipments in your access scope, ${range}.`}
      />
      {err && <Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card>}
      <div className="lg:[&>div]:grid-cols-4 min-[1400px]:[&>div]:grid-cols-8">
        <Kpis items={KPI.map(([s, l, to, tone]) => ({ v: c[s] || 0, l, to, tone }))} />
      </div>
      <Grid>
        <Card title="Network now">
          {d?.cities?.length ? <Bars rows={d.cities} labelW={120} /> : <Empty>No shipments at stations</Empty>}
          <p className="mt-2 text-[13.5px] text-muted">Shipments sitting at each city's stations or out with riders.</p>
        </Card>
        <Card title="Shipment pipeline">
          <Bars rows={PIPELINE.map((s) => [ST[s][0], c[s] || 0, null, s === 'NDR' || s === 'RTO' ? '#D40511' : s === 'DEL' ? '#111' : undefined])} />
          <h2 className="mb-2 mt-[18px] font-display text-[19px] font-bold">Needs attention</h2>
          <Row label="Undelivered, waiting on customer or ops action">
            <Link to="/exceptions-ndr/failed-deliveries" className="font-semibold text-info">{d?.needs.ndr ?? 0}</Link>
          </Row>
          <Row label="SLA due within 6 hours and not delivered">
            <b className="text-accent">{d?.sla.risk ?? 0}</b>
          </Row>
          <Row label="Line-haul seal exceptions">
            <Link to="/hub-operations/inbound-receiving" className="font-semibold text-info">{d?.needs.sealExceptions ?? 0}</Link>
          </Row>
          <Row label="Open returns, exchanges and replacements">
            <Link to="/returns-rto/wms-handover" className="font-semibold text-info">{d?.needs.openRto ?? 0}</Link>
          </Row>
          <Row label="Transfers received with variance">
            <b className="text-muted" title="Stock transfers are not on the live network yet">—</b>
          </Row>
        </Card>
      </Grid>
      <Grid cols="g3">
        <Card title="Volume by business">
          {d?.byChannel?.some((x) => x[1] > 0) ? <Bars rows={d.byChannel} labelW={120} /> : <Empty>No shipments</Empty>}
        </Card>
        <Card title="SLA at risk">
          {d?.sla.list.length ? (
            <Table cols={['Shipment', 'Status', 'Due#']}>
              {d.sla.list.map((o) => (
                <tr key={o.orderId}>
                  <Td><span className="font-mono">{o.awb || o.orderId}</span></Td>
                  <Td><StatusBadge st={o.st} /></Td>
                  <Td className="text-right">{fT(o.due)}</Td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>No shipments at risk</Empty>
          )}
        </Card>
        <Card title="Station load">
          <Table empty cols={['Station', 'Inbound#', 'On hand#', 'OFD#']}>
            {(d?.stations || []).map((s) => (
              <tr key={s.hub.id}>
                <Td><Link to={`/control-tower/hub-dashboard?hub=${s.hub.id}`} className="text-info">{s.hub.name}</Link></Td>
                <Td num>{s.inbound}</Td><Td num>{s.onHand}</Td><Td num>{s.ofd}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      </Grid>
      <Note>Live Delivez-network shipments from WMS / OMS and DMS. Delivered and returned count within the date range; refreshes every minute.</Note>
    </>
  )
}

/* inbound / outbound list: reference, detail, time, note (no header row) */
const MiniTable = ({ rows, empty }) =>
  rows.length ? (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[14.5px]">
        <tbody>
          {rows.slice(0, 10).map((r) => (
            <tr key={r.ref} className="border-b border-line">
              <td className="px-2 py-2 align-top font-mono">{r.ref}</td>
              <td className="px-2 py-2 align-top">{r.detail}</td>
              <td className="whitespace-nowrap px-2 py-2 align-top">{r.at ? fT(r.at) : ''}</td>
              <td className="px-2 py-2 align-top"><small className="text-muted">{r.note}</small></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : <Empty>{empty}</Empty>

export function LiveHubDashboard() {
  const [params, setParams] = useSearchParams()
  const want = params.get('hub') || ''
  const [hubs, setHubs] = useState([])
  useEffect(() => { towerApi.hubs().then((x) => setHubs(x.rows), () => {}) }, [])
  const { d, err, load } = useLive(() => towerApi.hub(want ? { hubId: want } : {}), [want])
  // a ?hub= that is not one of the user's hubs (old link, scope narrowed): try again opens the default hub
  const retry = want && hubs.length && !hubs.some((h) => String(h.id) === want) ? () => setParams({}) : load
  if (err) return <><CcTabs /><PageHead title="Hub dashboard" /><Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={retry}>Try again</LinkBtn></p></Card></>
  if (!d) return <><CcTabs /><PageHead title="Hub dashboard" /><Card><p className="text-[14.5px] text-muted">Loading…</p></Card></>
  if (!d.hub) return <><CcTabs /><Empty>No hubs in the current scope</Empty></>
  const opts = hubs.length ? hubs.map((h) => [String(h.id), `${h.name} · station`]) : [[String(d.hub.id), `${d.hub.name} · station`]]
  const maxScan = Math.max(...d.scans, 1)
  return (
    <>
      <CcTabs />
      <PageHead
        title={`${d.hub.name}: ${d.pending} shipments pending`}
        sub="Inbound, outbound, sorting and pending workload for one hub."
        actions={<HeadSelect label="Hub" value={String(d.hub.id)} onChange={(v) => setParams({ hub: v })} options={opts} />}
      />
      <Kpis
        items={[
          { v: d.counts.inbound, l: 'Inbound expected' },
          { v: d.counts.outbound, l: 'Outbound open' },
          { v: d.sortCount, l: 'Waiting to sort', tone: 'k' },
          { v: d.pending, l: 'Pending workload', tone: d.pending > 8 ? 'r' : '' },
          { v: d.ages[3], l: 'Pending over 12 h', tone: d.ages[3] ? 'r' : '' },
        ]}
      />
      <Grid>
        <Card title="Inbound"><MiniTable rows={d.inbound} empty="Nothing inbound" /></Card>
        <Card title="Outbound"><MiniTable rows={d.outbound} empty="Nothing outbound" /></Card>
      </Grid>
      <Grid>
        <Card title="Pending workload by age">
          <Bars rows={[['Under 2 h', d.ages[0]], ['2–6 h', d.ages[1]], ['6–12 h', d.ages[2]], ['Over 12 h', d.ages[3]]]} labelW={100} />
          <h2 className="mb-2 mt-4 font-display text-[19px] font-bold">Waiting to sort</h2>
          {d.sort.length ? d.sort.slice(0, 8).map((o) => (
            <div key={o.orderId} className="flex justify-between gap-2.5 border-b border-line py-2 text-[14.5px]">
              <span><span className="font-mono">{o.awb || o.orderId}</span> {o.customer}</span>
              <StatusBadge st={o.st} />
            </div>
          )) : <Empty>Sort queue is clear</Empty>}
        </Card>
        <Card title="Scans at this hub, last 24 hours">
          <div className="grid h-[180px] grid-cols-12 items-end gap-1.5 pb-5">
            {d.scans.map((v, i) => (
              <div key={i} title={`${v} scans`} className="relative flex h-full items-end">
                <i className="block min-h-0.5 w-full rounded-t bg-brand" style={{ height: `${(v / maxScan) * 100}%` }} />
                <small className="absolute -bottom-[18px] left-0 whitespace-nowrap text-[11px] text-muted">{i % 3 === 0 ? `-${24 - i * 2}h` : ''}</small>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[13.5px] text-muted">Two-hour buckets, oldest on the left.</p>
        </Card>
      </Grid>
      <Note>Live shipments of this hub; refreshes every minute.</Note>
    </>
  )
}
