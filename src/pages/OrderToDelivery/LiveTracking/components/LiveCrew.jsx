/* Live Crew location (api mode): the riders of the user's stations, their run, when the rider app last reported (the
   latest stop closed on the open run, else the run start), the last known place relative to the station and the next
   stop (Backend src/dms/services/crewLocation.js). Same screen and wording as the reference; there is no GPS feed from
   the rider app yet, so speed and battery show a dash. Refreshed every 20 seconds. */
import { useCallback, useEffect, useState } from 'react'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { trackingApi } from '@/services/dmsApi.js'
import { Badge, Card, Empty, PageHead, Table, Td } from '@/components/ui'
import { selCls } from '@/pages/OrderToDelivery/LastMileDispatch/components/parts.jsx'
import { useLoad, Waiting } from '@/pages/OrderToDelivery/HubOperations/components/LiveYard.jsx'
import { ago } from '@/pages/OrderToDelivery/LastMileDispatch/components/parts.jsx'

const SUB = 'Last known position of each rider from the rider app, relative to their station.'
const REFRESH = 20000
const W = 640
const H = 380

function StationMap({ hub, riders }) {
  const pts = riders.flatMap((r) => [r.xy, ...r.stops]).filter(Boolean)
  // the same scale on both axes, so the map shows the directions of the table; fits the widest east-west / north-south spread
  const k = Math.min(280 / Math.max(3, ...pts.map(([x]) => Math.abs(x))), 165 / Math.max(3, ...pts.map(([, y]) => Math.abs(y)))) // px per km
  const span = 150 / k
  const P = ([x, y]) => [W / 2 + x * k, H / 2 - y * k]
  const label = 'fill-ink text-[18px] font-semibold [paint-order:stroke] stroke-panel [stroke-width:4px]'
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full rounded-lg border border-line" role="img" aria-label={`Schematic live map of ${hub.name}`}>
      <rect width={W} height={H} fill="#f6f6f2" />
      {[1, 2, 3].map((f) => <circle key={f} cx={W / 2} cy={H / 2} r={50 * f} fill="none" stroke="#e2e1d9" strokeDasharray="3 5" />)}
      {riders.map((r) => r.stops.map((xy, i) => { const [x, y] = P(xy); return <circle key={`${r.code}-${i}`} cx={x} cy={y} r="4.5" fill="#e0a800" opacity=".85"><title>{`Pending stop · ${r.name}`}</title></circle> }))}
      {riders.filter((r) => r.xy).map((r) => {
        const [x, y] = P(r.xy)
        return (
          <g key={r.code}>
            <line x1={W / 2} y1={H / 2} x2={x} y2={y} stroke="#1f4fd1" strokeWidth="1.5" strokeDasharray="4 4" opacity=".45" />
            <circle cx={x} cy={y} r="9" fill="#1f4fd1" stroke="#fff" strokeWidth="2"><title>{`${r.name} · ${r.pos.km} km ${r.pos.dir}`}</title></circle>
            <text x={x + 12} y={y + 4} className={label}>{r.name.split(' ')[0]}</text>
          </g>
        )
      })}
      <rect x={W / 2 - 11} y={H / 2 - 11} width="22" height="22" rx="5" fill="#111" stroke="#FFCC00" strokeWidth="3" />
      <text x={W / 2 + 16} y={H / 2 - 12} className={label}>{hub.name}</text>
      <text x="12" y={H - 12} className="fill-muted text-[15px]">{`Ring ≈ ${Math.round(span / 3 * 10) / 10} km`}</text>
    </svg>
  )
}

export function LiveCrewLocation() {
  const fn = useCallback(() => trackingApi.crew(), [])
  const { data, err, load } = useLoad(fn)
  const [pick, setPick] = useState(() => sessionStorage.getItem('dms_crew_loc_hub') || '')
  useEffect(() => {
    const id = setInterval(() => { if (!document.hidden) load() }, REFRESH)
    return () => clearInterval(id)
  }, [load])
  if (!data) return <Waiting title="Crew location" err={err} load={load} />
  const R = data.riders
  const out = R.filter((r) => r.status === 'On run').length
  const hub = data.hubs.find((h) => String(h.id) === pick) || data.hubs[0]
  const onPick = (v) => { sessionStorage.setItem('dms_crew_loc_hub', v); setPick(v) }
  const mine = hub ? R.filter((r) => r.hub.id === hub.id) : []

  return (
    <>
      <PageHead title={`${out} of ${R.length} riders on the road`} sub={SUB} />
      <div className="mb-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] [&>section]:mb-0">
        <Card title="Riders">
          {R.length ? (
            <Table cols={['Rider', 'Station', 'Status', 'Last ping', 'Position', 'Speed', 'Battery', 'Next stop']}>
              {R.map((r) => {
                const on = r.status === 'On run'
                return (
                  <tr key={r.code}>
                    <Td><b>{r.name}</b>{r.runNo && <><br /><small className="font-mono text-muted">{r.runNo}</small></>}</Td>
                    <Td>{r.hub.name}</Td>
                    <Td>{on ? <Badge tone="y">On run</Badge> : <Badge>At station</Badge>}</Td>
                    <Td className="whitespace-nowrap">{on && r.lastAt ? <span title={r.lastWhat}>{ago(new Date(r.lastAt).getTime())} ago</span> : '—'}</Td>
                    <Td className="whitespace-nowrap">{on ? (r.pos ? `${r.pos.km} km ${r.pos.dir}` : '—') : 'Station'}</Td>
                    <Td className="whitespace-nowrap">{r.speed == null ? '—' : `${r.speed} km/h`}</Td>
                    <Td>{r.battery == null ? '—' : `${r.battery}%`}</Td>
                    <Td>{r.next ? <AwbLink o={{ id: r.next.orderId, awb: r.next.awb }} /> : '—'}</Td>
                  </tr>
                )
              })}
            </Table>
          ) : <Empty>No riders at these stations</Empty>}
        </Card>
        <Card title={`Live map · ${hub ? hub.city || hub.name : '—'}`}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13.5px] text-muted">Schematic map refreshed every 20 seconds.</p>
            {data.hubs.length > 1 && (
              <select aria-label="Station" className={selCls} value={hub ? String(hub.id) : ''} onChange={(e) => onPick(e.target.value)}>
                {data.hubs.map((h) => <option key={h.id} value={h.id}>{h.name}{h.city ? `, ${h.city}` : ''}</option>)}
              </select>
            )}
          </div>
          {!hub ? <Empty>No stations in this scope</Empty> : !hub.mapped ? <Empty>This station has no map location yet</Empty> : <StationMap hub={hub} riders={mine} />}
          {hub?.mapped && (
            <p className="mt-2 text-[12.5px] text-muted">
              <i className="mr-1 inline-block size-3 rounded-full bg-[#1f4fd1] align-middle" />Rider at last stop{' '}
              <i className="ml-3 mr-1 inline-block size-3 rounded-full bg-[#e0a800] align-middle" />Pending stop
            </p>
          )}
        </Card>
      </div>
    </>
  )
}
