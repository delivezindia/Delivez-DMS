import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, LANES, NETWORK } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { FLEET_UI } from '@/data/fleet.js'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { tPos } from '@/pages/OrderToDelivery/TransportManagement/services/transport.js'
import { allV, fInfo, isEV } from '@/pages/WorkforceFleet/FleetManagement/services/fleet.js'
import { dest, tripOrders } from '@/data/hub.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Chip, Empty, Table, Td, PageHead } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { CITY, FP, LSC, LT_UI, NP, cityVeh, compass, gfOf, gpsOf, h01, levelOf, llOf, netVeh, stnPos, tAt, trafNear, vehAlerts } from './services/tracking.js'

const C = { rider: '#1f4fd1', truck: '#7a4bd1', parked: '#5a6475', off: '#9aa3b2', pend: '#e0a800', done: '#0b7a4b', bad: '#d64545' }
const LAYERS = [['route', 'Active route'], ['plan', 'Planned path'], ['stops', 'Delivery stops'], ['geo', 'Hub geofences'], ['traf', 'Traffic']]
const pl = (pts) => pts.map((p) => p.join(',')).join(' ')

function Marker({ v, sel, onPick }) {
  const g = v.f ? gpsOf(v.f) : { st: 'Online' }
  const fill = g.st !== 'Online' ? C.off : v.k === 't' || v.k === 'n' ? (v.k === 'n' && v.inc ? C.bad : C.truck) : v.k === 'p' ? C.parked : C.rider
  const n = v.k === 'n'
  const r = n ? (sel ? 13 : 10) : sel ? 15 : v.k === 'p' ? 8 : 12
  return (
    <g transform={`translate(${v.pos[0]} ${v.pos[1]}) rotate(${v.hd})`} onClick={() => onPick(v.id)} className="cursor-pointer">
      <title>{`${v.id} · ${n ? v.trip.id : v.who} · ${v.spd} km/h`}</title>
      <circle r={r} fill={fill} stroke={sel ? '#FFCC00' : '#fff'} strokeWidth={sel ? 4 : 2} />
      {v.k === 'p' ? <text y="4" textAnchor="middle" fontSize="10" fontWeight="800" fill="#fff" transform={`rotate(${-v.hd})`}>P</text> : <path d={n ? 'M0 -7 L5 4 L0 2 L-5 4 Z' : 'M0 -8 L6 5 L0 2 L-6 5 Z'} fill="#fff" />}
    </g>
  )
}

function CityMapLive({ h, V, sel, onPick }) {
  const L = LT_UI.lay
  const sp = stnPos(h)
  return (
    <svg viewBox="0 0 660 480" className="w-full rounded-lg border border-line" role="img" aria-label={`Live map of ${CITY[h]}`}>
      <rect width="660" height="480" fill="#f6f6f2" />
      <g stroke="#e2e1d9" strokeWidth="12" fill="none" opacity=".7"><path d="M0 300 C200 250 420 380 660 270" /><path d="M290 0 C320 180 250 330 300 480" /><ellipse cx="330" cy="240" rx="250" ry="170" /></g>
      {L.traf && Object.entries(sp).map(([k, [x, y]]) => {
        const tf = trafNear(k)
        return <circle key={k} cx={x + 40} cy={y - 30} r={40 + tf * 40} fill={tf > 0.6 ? '#d64545' : tf > 0.4 ? '#e0a800' : '#0b7a4b'} opacity=".13"><title>{`Traffic near ${STATIONS[k].name}: ${tf > 0.6 ? 'heavy' : tf > 0.4 ? 'moderate' : 'light'}`}</title></circle>
      })}
      {L.geo && Object.entries(sp).map(([k, [x, y]]) => <circle key={k} cx={x} cy={y} r={gfOf(k) * LSC} fill="none" stroke="#1f4fd1" strokeWidth="1.5" strokeDasharray="3 5" opacity=".6"><title>{`${STATIONS[k].name} geofence ${gfOf(k)} km`}</title></circle>)}
      <circle cx={FP[0]} cy={FP[1]} r="34" fill="none" stroke="#1f4fd1" strokeWidth="1.5" strokeDasharray="3 5" opacity=".6" />
      <rect x={FP[0] - 13} y={FP[1] - 13} width="26" height="26" rx="5" fill="#111" stroke="#FFCC00" strokeWidth="3"><title>{Object.values(FCS).find((f) => f.city === h)?.name ?? 'Hub'}</title></rect>
      <text x={FP[0] + 20} y={FP[1] + 4} fontSize="12" fontWeight="700">Hub</text>
      {Object.entries(sp).map(([k, [x, y]]) => (
        <g key={k}>
          <rect x={x - 9} y={y - 9} width="18" height="18" rx="4" fill="#111" stroke="#FFCC00" strokeWidth="2.5" />
          <text x={x + 14} y={y - 10} fontSize="12" fontWeight="700">{STATIONS[k].name.replace(' DS', '')}</text>
        </g>
      ))}
      {V.filter((v) => v.k === 'r').map((v) => {
        const s = sel === v.id
        const sp0 = sp[v.stn]
        return (
          <g key={`r${v.id}`}>
            {L.plan && <polyline points={pl([sp0, ...v.tr.pts, sp0])} fill="none" stroke={C.parked} strokeDasharray="5 5" strokeWidth={s ? 2 : 1.2} opacity={s ? 0.9 : 0.45} />}
            {L.route && <polyline points={pl([v.pos, ...v.tr.pts.slice(v.tr.i), sp0])} fill="none" stroke={C.rider} strokeWidth={s ? 3.5 : 2} opacity={s ? 1 : 0.6} />}
            {L.stops && v.tr.os.map((o, i) => { const dn = i < v.tr.done; return <circle key={o.id} cx={v.tr.pts[i][0]} cy={v.tr.pts[i][1]} r="4.5" fill={dn ? (o.st === 'NDR' ? C.bad : C.done) : C.pend} stroke="#fff" strokeWidth="1.5"><title>{`${o.awb} · ${dn ? (o.st === 'NDR' ? 'failed' : 'delivered') : 'pending'}`}</title></circle> })}
          </g>
        )
      })}
      {L.route && V.filter((v) => v.k === 't').map((v) => <line key={`t${v.id}`} x1={v.path[0][0]} y1={v.path[0][1]} x2={v.path[1][0]} y2={v.path[1][1]} stroke={C.truck} strokeWidth="2" strokeDasharray="7 5" />)}
      {V.map((v) => <Marker key={v.k + v.id} v={v} sel={sel === v.id} onPick={onPick} />)}
    </svg>
  )
}

function NetMap({ V, sel, onPick }) {
  const L = LT_UI.lay
  return (
    <svg viewBox="0 0 420 480" className="w-full rounded-lg border border-line bg-[#f6f6f2]" role="img" aria-label="Line-haul network">
      {LANES.map(([a, b]) => <line key={a + b} x1={NP(a)[0]} y1={NP(a)[1]} x2={NP(b)[0]} y2={NP(b)[1]} stroke="#e2e1d9" strokeWidth="3" />)}
      {L.geo && Object.keys(HUBS).map((k) => <circle key={k} cx={NP(k)[0]} cy={NP(k)[1]} r="16" fill="none" stroke="#1f4fd1" strokeDasharray="3 4" opacity=".6" />)}
      {V.map((v) => (
        <g key={`l${v.trip.id}`}>
          {L.plan && <line x1={v.a[0]} y1={v.a[1]} x2={v.b[0]} y2={v.b[1]} stroke={C.parked} strokeDasharray="5 5" />}
          {L.route && <line x1={v.pos[0]} y1={v.pos[1]} x2={v.b[0]} y2={v.b[1]} stroke={C.truck} strokeWidth="3" />}
        </g>
      ))}
      {Object.keys(HUBS).map((k) => <g key={k}><rect x={NP(k)[0] - 6} y={NP(k)[1] - 6} width="12" height="12" fill="#111" stroke="#FFCC00" strokeWidth="2" /><text x={NP(k)[0] + 10} y={NP(k)[1] + 4} fontSize="11" fontWeight="700">{k}</text></g>)}
      {V.map((v) => <Marker key={v.trip.id} v={v} sel={sel === v.id} onPick={onPick} />)}
    </svg>
  )
}

function VehDrawer({ v, h, net, onClose, onPlay }) {
  const f = v.f || allV().find((x) => x.id === v.id)
  const g = f ? gpsOf(f) : { st: 'Online', ping: Math.round(1 + h01(v.id) * 3), sig: 4, sim: 'Jio IoT' }
  const T = tAt()
  const lvl = f ? fInfo(f).lvl : levelOf(v.id)
  const loc = v.k === 'p' ? `Parked at ${STATIONS[v.stn].name} · ${llOf(h, v.pos)}` : v.k === 'r' ? `${v.tr.st === 'At stop' && v.tr.next ? `At ${v.tr.next.pin}` : `Near ${v.tr.next?.pin ?? STATIONS[v.stn].area}`} · ${llOf(h, v.pos)}` : net ? tPos(v.trip).txt : `${CITY[h]} city transfer · ${llOf(h, v.pos)}`
  const rows = [
    ['Current driver', v.who],
    ['Registration', v.id],
    ['Active trip', v.k === 'p' ? 'None · available at station' : v.k === 'r' ? `${v.run.id} · ${STATIONS[v.stn].name}` : `${v.trip.id} · ${HUBS[v.trip.from]?.name ?? v.trip.from} → ${dest(v.trip.to)}`],
    ['Shipments', v.k === 'p' ? '0' : v.k === 'r' ? `${v.tr.os.length - v.tr.done} to deliver · ${v.tr.done} done` : `${tripOrders(v.trip).length} on board`],
    ['Last known location', loc],
    ['Last GPS', LT_UI.ago ? `Recorded ${fT(T)}` : `${g.ping} min ago · ${fT(Date.now() - g.ping * 6e4)}`],
    [f && isEV(f) ? 'Battery' : 'Fuel', <div key="l" className="grid grid-cols-[1fr_40px] items-center gap-1.5"><div className="h-2.5 overflow-hidden rounded-[5px] bg-panel-2"><i className="block h-full" style={{ width: `${Math.min(100, lvl)}%`, background: lvl > 100 ? '#D40511' : lvl > 85 ? '#e06a00' : '#FFCC00' }} /></div><b className="text-[13px]">{lvl}%</b></div>],
    ['Connectivity', `${g.st} · signal ${g.sig || 4}/5${g.sim ? ` · ${g.sim}` : ''}`],
  ]
  if (v.k === 'r' && v.tr.next) rows.push(['Next stop', <span key="n"><AwbLink o={v.tr.next} /> · {v.tr.next.pin}</span>])
  return (
    <div className="fixed inset-0 z-[85] flex justify-end bg-black/30" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside role="dialog" aria-modal="true" aria-label={`Vehicle ${v.id}`} className="h-full w-[min(440px,100%)] overflow-auto bg-white p-5 shadow-[-10px_0_30px_rgba(0,0,0,.2)]">
        <header className="mb-3 flex items-center justify-between border-b border-line pb-3">
          <div><b className="font-mono text-lg">{v.id}</b><br /><small className="text-muted">{f ? f.t : v.trip?.vt ?? ''}</small></div>
          <button onClick={onClose} aria-label="Close" className="grid size-11 place-items-center"><X className="size-5" /></button>
        </header>
        <div className="mb-3 flex flex-wrap gap-2">
          <Badge tone={g.st === 'Online' ? 'g' : g.st === 'Offline' ? 'r' : 'y'}>{g.st === 'Online' ? 'Connected' : g.st}</Badge>
          <Chip>{v.spd ? `${v.spd} km/h heading ${compass(v.hd)}` : 'Stationary'}</Chip>
        </div>
        <dl className="grid grid-cols-[140px_minmax(0,1fr)] gap-x-2.5 gap-y-2 text-[14.5px]">
          {rows.map(([k, x]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd>{x}</dd></div>)}
        </dl>
        <div className="mt-4 flex gap-2">
          {f && <Link to="/fleet-management/vehicle-details" onClick={() => (FLEET_UI.vd = f.id)} className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-line px-3.5 font-semibold hover:border-ink">Fleet record</Link>}
          <Button onClick={onPlay}>Play history</Button>
        </div>
      </aside>
    </div>
  )
}

export default function LiveMap() {
  const { scope, stations, drs } = useNetwork()
  const [play, setPlay] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const h = scope.city || STATIONS[stations[0]]?.city || 'BLR'
  const net = LT_UI.mode === 'net'
  const T = tAt()
  const V = net ? netVeh(NETWORK.trips, T) : cityVeh(h, T, drs)
  const sel = LT_UI.v
  const sv = V.find((v) => v.id === sel)

  useEffect(() => {
    if (!play) return undefined
    const id = setInterval(() => {
      LT_UI.ago = Math.max(0, LT_UI.ago - 5)
      if (!LT_UI.ago) setPlay(false)
      bump()
    }, 700)
    return () => clearInterval(id)
  }, [play])

  const pick = (id) => { LT_UI.v = id; setDrawer(true); bump() }
  const togglePlay = () => {
    if (play) return setPlay(false)
    setDrawer(false)
    if (!LT_UI.ago) LT_UI.ago = 240
    setPlay(true)
    bump()
  }
  const ago = LT_UI.ago
  const A = vehAlerts()

  return (
    <>
      <PageHead title="Live map" sub={<>Vehicles with direction, speed and last GPS time, active and planned routes, stops, geofences, traffic and alerts. {ago ? <b>Playback: {fT(T)}</b> : 'Live'}.</>} actions={<Segment value={LT_UI.mode} onChange={(k) => { LT_UI.mode = k; LT_UI.v = ''; bump() }} items={[['city', `City · ${CITY[h]}`], ['net', 'Line-haul network']]} />} />
      <div className="mb-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] [&>section]:mb-0">
        <Card title={net ? 'Line-haul network' : `${CITY[h]} · ${plural(V.length, 'vehicle')}`}>
          <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1">
            {LAYERS.map(([k, l]) => <label key={k} className="flex items-center gap-1.5 text-[14px]"><input type="checkbox" checked={!!LT_UI.lay[k]} onChange={(e) => { LT_UI.lay[k] = e.target.checked ? 1 : 0; bump() }} />{` ${l}`}</label>)}
          </div>
          {net ? <NetMap V={V} sel={sel} onPick={pick} /> : <CityMapLive h={h} V={V} sel={sel} onPick={pick} />}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button small onClick={togglePlay}>{play ? 'Pause' : 'Play history'}</Button>
            <input type="range" min="0" max="240" step="5" value={240 - ago} className="min-w-[160px] flex-1" aria-label="Playback time" onChange={(e) => { setPlay(false); LT_UI.ago = 240 - +e.target.value; bump() }} />
            <span className="min-w-[90px] text-[14px]">{ago ? `${Math.floor(ago / 60)}h ${ago % 60}m ago` : 'Live'}</span>
            {ago > 0 && <Button small onClick={() => { setPlay(false); LT_UI.ago = 0; bump() }}>Back to live</Button>}
          </div>
          <p className="mt-2 text-[13px] text-muted">
            {[['Rider', C.rider], ['Truck', C.truck], ['Parked', C.parked], ['GPS offline', C.off], ['Pending stop', C.pend], ['Delivered', C.done], ['Failed or alert', C.bad]].map(([l, c], i, all) => <i key={l} className="not-italic"><i className="mr-1 inline-block size-2.5 rounded-full align-middle" style={{ background: c }} />{l}{i < all.length - 1 ? ' ' : '. Arrows point in the direction of travel; tap a vehicle for details.'}</i>)}
          </p>
        </Card>
        <div className="flex flex-col gap-4 [&>section]:mb-0">
          <Card title="Alerts">
            {A.length ? (
              <ul className="flex flex-col gap-2 text-[14px]">
                {A.slice(0, 8).map((a, i) => <li key={i}><Badge tone={a[1]}>{a[0]}</Badge> <b>{a[2]}</b><br /><small className="text-muted">{a[3]} · {fT(a[4])}</small></li>)}
              </ul>
            ) : <Empty>No breakdown, temperature or GPS alerts</Empty>}
          </Card>
          <Card title="Vehicles">
            {V.length ? (
              <Table cols={['Vehicle', 'Speed', 'Last GPS', '']}>
                {V.map((v) => {
                  const g = v.f ? gpsOf(v.f) : { st: 'Online', ping: Math.round(1 + h01(v.id) * 3) }
                  return (
                    <tr key={v.k + v.id} className={sel === v.id ? '[&>td]:bg-brand/10' : ''}>
                      <Td className="font-mono"><small>{v.id}</small><br /><small className="font-sans text-muted">{v.who}</small></Td>
                      <Td num>{v.spd} km/h</Td>
                      <Td className="whitespace-nowrap"><small>{ago ? fT(T).split(', ').pop() : g.st === 'Online' ? `${g.ping} min ago` : <span className="font-semibold text-accent">{g.st}</span>}</small></Td>
                      <Td><Button small onClick={() => pick(v.id)}>Details</Button></Td>
                    </tr>
                  )
                })}
              </Table>
            ) : <Empty>{ago ? 'No vehicles moving at this time' : 'No vehicles on the road'}</Empty>}
          </Card>
        </div>
      </div>
      {drawer && sv && <VehDrawer v={sv} h={h} net={net} onClose={() => { setDrawer(false); LT_UI.v = ''; bump() }} onPlay={togglePlay} />}
    </>
  )
}
