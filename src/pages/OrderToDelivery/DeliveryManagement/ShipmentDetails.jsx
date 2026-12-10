// Shipment details: one delivery across 17 tabs (opened from All deliveries).
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { CITIES, FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS, NETWORK, ST, fcCity, hubDist } from '@/data/network.js'
import { Badge, Button, Card, Empty, Grid, PageHead, StatusBadge, Table, Td } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import * as L from './services/lifecycle.js'
import { cargoType, crewOf, deliveryId, lrOf, merchantOf, payState, riderVehicle, syncState, volWt } from './components/deliveryColumns.jsx'
import { ServiceChips, StageBar } from './components/parts.jsx'
import { actionsFor, useRecordActions } from './components/RecordActions.jsx'

const TABS = ['Overview', 'Packages', 'Addresses', 'Routing', 'Trip details', 'Crew', 'Vehicle', 'Scan history', 'Bag and manifest', 'Documents', 'Communication', 'Delivery attempts', 'Exceptions', 'Payments', 'POD', 'Integration events', 'Audit trail']
const VERTICAL = { B2B: 'Delivez Biz · B2B', 'E-commerce': 'Delivez Express · E-commerce', D2C: 'Delivez One · D2C' }

function KV({ rows }) {
  return (
    <dl className="mb-3.5 grid grid-cols-[150px_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 text-[14.5px] max-sm:grid-cols-[110px_minmax(0,1fr)]">
      {rows.filter(Boolean).map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="min-w-0 [overflow-wrap:anywhere]">{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}


function stageChecks(o) {
  const s = L.lcStage(o)
  if (s === 0) return L.valChecks(o).map(([l, ok, n]) => [l, o.vErr || ok ? ok : 'auto', n])
  if (s === 1) return L.RDS[o.rdm].map((x, k) => [x, k < o.rd ? true : 'auto', ''])
  if (s === 2) return [['Delivery tasks', 'auto', L.lcTasks(o).join(' · ')]]
  if (s === 3) return L.legs(o).map(([a, b, k]) => [k, 'auto', `${a} → ${b}`])
  if (s === 7) return [['POD required', 'auto', L.podReq(o).join(' · ')]]
  if (s === 8) return L.clChecks(o)
  return []
}

export default function ShipmentDetails({ readOnly }) {
  useNetwork() // re-render on store changes
  const { id } = useParams()
  const [tab, setTab] = useState('Overview')
  const [reveal, setReveal] = useState(false)
  const { run, modal } = useRecordActions({ readOnly })
  const o = NETWORK.orders.find((x) => x.id === id || x.awb === id)

  if (!o)
    return (
      <Empty>
        No shipment found for {id}. <Link to="/delivery-management/all-deliveries" className="font-semibold text-info">Back to All deliveries</Link>
      </Empty>
    )

  const trip = o.trip && NETWORK.trips.find((t) => t.id === o.trip)
  const run_ = NETWORK.drs.find((d) => d.ids.includes(o.id))
  const ph = reveal ? o.phone || '—' : L.maskPh(o.phone)
  const toggleReveal = () => {
    if (!reveal) L.log(o, 'Delivez DMS', 'Customer phone revealed on Shipment details') // audit trail for data access
    setReveal(!reveal)
  }
  const lhHours = fcCity(o.fc) === o.city ? 1.5 : +(2 + hubDist(fcCity(o.fc), o.city) * 0.045).toFixed(1)
  const slotOk = (t) => {
    if (!o.slot) return null
    const [a, b] = L.slotHours(o.slot)
    const h = new Date(t).getHours() + new Date(t).getMinutes() / 60
    return h >= a && h <= b
  }
  const outbound = o.ev.filter((e) => ['RTD', 'LH', 'OFD', 'DEL', 'NDR', 'RTO'].includes(e.s))

  const body = {
    Overview: (
      <>
        <StageBar o={o} checks={stageChecks(o)} />
        <div className="mt-4">
          <KV
            rows={[
              ['Delivery ID', <span className="font-mono">{deliveryId(o)}</span>],
              ['Shipment / order', `${o.id} · ${o.ref}`],
              ['Business', VERTICAL[o.ch]],
              ['Service', o.opt],
              ['Client', o.ch === 'B2B' ? o.cust : merchantOf(o)],
              ['Created', `${fT(o.created)} · ${o.via ? `Ops user (${o.via})` : `${o.src} integration`}`],
              ['Promised delivery', `${fT(o.sla)} · ${L.isTerminal(o) ? ST[o.st][0] : L.slaLeft(o).text}`],
              ['Notes', o.notes.length ? o.notes.map((n) => n.text).join(' · ') : 'None'],
            ]}
          />
        </div>
      </>
    ),
    Packages: (
      <>
        {o.pcs > 8 && <p className="mb-2 text-[13.5px] text-muted">Showing 8 of {o.pcs} packages; the rest share the same dimensions and weight.</p>}
        <Table cols={['Package barcode', 'Dimensions', 'Weight']}>
          {Array.from({ length: Math.min(o.pcs, 8) }, (_, i) => (
            <tr key={i}>
              <Td className="font-mono">{o.awb ? (o.pcs > 1 ? `${o.awb}-${String(i + 1).padStart(3, '0')}` : o.awb) : `PKG-${o.id}-${i + 1}`}</Td>
              <Td>{o.dims} cm</Td>
              <Td>{(o.wt / Math.max(1, o.pcs)).toFixed(1)} kg</Td>
            </tr>
          ))}
        </Table>
        <div className="mt-4">
          <KV rows={[['Declared weight', `${o.wt} kg`], ['Packed weight (WMS)', `${(o.wt * 1.03).toFixed(1)} kg`], ['Volumetric weight', `${volWt(o).toFixed(1)} kg`], ['Chargeable', `${Math.max(o.wt, volWt(o)).toFixed(1)} kg`], ['Cargo type', cargoType(o)]]} />
        </div>
        <Table cols={['Item', 'SKU', 'Serial', 'Qty#', 'Value#']}>
          {o.items.map((i) => (
            <tr key={i.sku}>
              <Td>{i.n}</Td>
              <Td className="font-mono">{i.sku}</Td>
              <Td className="font-mono">{i.sr || '—'}</Td>
              <Td num>{i.q}</Td>
              <Td num>{inr(i.q * i.p)}</Td>
            </tr>
          ))}
        </Table>
      </>
    ),
    Addresses: (
      <Grid>
        <Card title="Pickup">
          <KV rows={[['From', FCS[o.fc].name], ['Contact', 'Dock supervisor'], ['Ready', fT(o.created + 2 * 3600e3)]]} />
        </Card>
        <Card title="Delivery">
          <KV
            rows={[
              ['Recipient', o.cust],
              ['Address', `${o.addr}, ${CITIES[o.city]} ${o.pin}`],
              ['Phone', <>{ph} <button onClick={toggleReveal} className="ml-1 font-semibold text-info">{reveal ? 'Hide' : 'Reveal'}</button></>],
              ['Station', STATIONS[o.stn].name],
              ['Time window', o.slot || 'Any time'],
              ['Landmark', o.landmark || '—'],
              ['Instructions', o.instr || '—'],
            ]}
          />
        </Card>
      </Grid>
    ),
    Routing: (
      <>
        <Table cols={['#', 'Leg', 'From', 'To']}>
          {L.legs(o).map(([a, b, k], i) => (
            <tr key={k}>
              <Td>{i + 1}</Td>
              <Td><b>{k}</b></Td>
              <Td>{a}</Td>
              <Td>{b}</Td>
            </tr>
          ))}
        </Table>
        <div className="mt-4">
          <KV rows={[['Hub path', fcCity(o.fc) === o.city ? `${FCS[o.fc].name} → ${STATIONS[o.stn].name}` : `${HUBS[fcCity(o.fc)].name} → ${HUBS[o.city].name}`], ['Estimated hub transit', trip ? `${trip.hrs} h ${trip.kind.toLowerCase()} (${trip.id})` : fcCity(o.fc) === o.city ? `${lhHours} h feeder` : `${lhHours} h line-haul`], ['Sort code', <span className="font-mono">{`${o.city} · ${o.stn.split('-')[1]} · B${String((+o.pin.slice(-2) % 12) + 1).padStart(2, '0')}`}</span>]]} />
        </div>
      </>
    ),
    'Trip details': trip || run_ ? (
      <KV
        rows={[
          trip && ['Trip', `${trip.id} · ${trip.kind}`],
          trip && ['Lane', `${CITIES[trip.from] ?? trip.from} → ${STATIONS[trip.to]?.name ?? CITIES[trip.to] ?? trip.to}`],
          trip && ['Vehicle', `${trip.veh} · ${trip.vt}`],
          trip && ['Seal', <>{trip.seal} {trip.sealOk === false && <Badge tone="r">Seal mismatch</Badge>}</>],
          trip && ['Departed', trip.dep ? fT(trip.dep) : 'Not yet'],
          trip && ['ETA / arrived', trip.arr ? `Arrived ${fT(trip.arr)}` : fT(trip.eta)],
          run_ && ['Run sheet', `${run_.id} · ${run_.rider} · ${run_.st}`],
        ]}
      />
    ) : (
      <Empty>Not on a trip or run yet</Empty>
    ),
    Crew: crewOf(o) !== '—' ? (
      <KV rows={[['Rider', o.rider || '—'], ['Station', STATIONS[o.stn].name], ['Skills', [o.ob && 'Open box', o.qc && 'Doorstep QC', 'COD'].filter(Boolean).join(', ')], ['Licence', 'Two-wheeler · valid'], ['Contact', 'Masked · call through the Delivez IVR'], ['Driver', trip?.drv ?? '—']]} />
    ) : (
      <Empty>No crew assigned yet</Empty>
    ),
    Vehicle: o.rider || trip ? (
      <KV rows={[['Registration', riderVehicle(o) || trip?.veh || '—'], ['Type', o.rider ? 'Electric two-wheeler' : trip?.vt ?? '—'], ['GPS', 'Online · ping 2 min ago'], ['Fuel / battery', o.rider ? '78% battery' : '64% fuel'], ['Inspection today', 'Passed'], ['Insurance', 'Valid to Mar 2027']]} />
    ) : (
      <Empty>No vehicle linked yet</Empty>
    ),
    'Scan history': (
      <Table cols={['Time', 'Status', 'Location', 'Event']}>
        {o.ev.slice().reverse().map((e, i) => (
          <tr key={i}>
            <Td className="whitespace-nowrap">{fT(e.t)}</Td>
            <Td><StatusBadge st={e.s} /></Td>
            <Td>{e.loc}</Td>
            <Td>{e.note}</Td>
          </tr>
        ))}
      </Table>
    ),
    'Bag and manifest': o.mf || ['LH', 'INB', 'DS', 'OFD', 'DEL', 'NDR', 'RTO', 'HOLD'].includes(o.st) ? (
      <KV rows={[['Bag', o.mf ? `BG${o.mf.slice(2)}` : 'Bagged at origin · bag not linked'], ['Manifest', o.mf ?? '—'], ['Seal', `BS${400000 + (+o.id.replace(/\D/g, '') % 99999)}`], ['Route', `${fcCity(o.fc)} → ${o.city}`], ['Contents', `${o.pcs} pcs · ${o.wt} kg`]]} />
    ) : (
      <Empty>Not bagged yet</Empty>
    ),
    Documents: (
      <>
        <div className="mb-3 flex flex-wrap gap-2">
          {[['label', 'Shipping label'], ['awb', 'AWB'], ['pack', 'Packing list'], ['ewb', 'E-way bill'], ['lr', 'Lorry receipt'], ['pod', 'POD']].map(([d, l]) =>
            o.awb && (d !== 'pod' || (o.st === 'DEL' && o.pod)) && (d !== 'ewb' || o.ewb) && (d !== 'lr' || o.ch === 'B2B') ? (
              <Link key={d} to={`/delivery-management/labels-and-documents?doc=${d}&id=${o.id}`} className="font-semibold text-info">{l}</Link>
            ) : null,
          )}
          {!o.awb && <span className="text-muted">Documents are generated with the AWB.</span>}
        </div>
        <KV rows={[['Invoice', o.inv], ['E-way bill', o.ewb || (o.val > 50000 ? (o.awb ? 'Missing · raise it before dispatch' : 'Issued with the AWB') : 'Not required (value under ₹50,000)')], ['Lorry receipt', o.ch === 'B2B' ? lrOf(o) : '—']]} />
      </>
    ),
    Communication: outbound.length ? (
      <Table cols={['Time', 'Channel', 'Message']}>
        {outbound.map((e, i) => (
          <tr key={i}>
            <Td className="whitespace-nowrap">{fT(e.t + 60e3)}</Td>
            <Td>{e.s === 'OFD' || e.s === 'NDR' ? 'WhatsApp' : 'SMS'}</Td>
            <Td>{{ RTD: 'Your order is packed and ready to ship.', LH: 'Your order is on its way to your city.', OFD: 'Out for delivery today. Share the OTP sent to your phone with the rider.', DEL: 'Delivered. Rate your experience.', NDR: 'We missed you. Pick a new slot.', RTO: 'Your order is being returned to the seller.' }[e.s]}</Td>
          </tr>
        ))}
      </Table>
    ) : (
      <Empty>No customer messages yet · the first goes out when the AWB is created</Empty>
    ),
    'Delivery attempts': (
      <>
        <KV rows={[['Attempts', o.att], ['Max before return', L.MAX_ATT]]} />
        {o.ev.some((e) => ['DEL', 'NDR'].includes(e.s)) ? (
          <Table cols={['Time', 'Outcome', 'Detail']}>
            {o.ev.filter((e) => ['DEL', 'NDR'].includes(e.s)).map((e, i) => (
              <tr key={i}>
                <Td className="whitespace-nowrap">{fT(e.t)}</Td>
                <Td><StatusBadge st={e.s} /></Td>
                <Td>{e.note}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No delivery attempts yet</Empty>
        )}
      </>
    ),
    Exceptions: <KV rows={[['Current', L.blockOf(o) || (o.st === 'NDR' ? `Failed delivery · ${o.ndr?.r}` : o.icp ? 'Intercepted' : 'None')], ['Validation', o.vld || o.st !== 'NEW' ? 'Passed' : o.vErr ? `Failed: ${o.vErr.join(', ')}` : 'Not yet validated']]} />,
    Payments: (
      <>
        <KV rows={[['Mode', o.pay], ['COD to collect', o.cod ? inr(o.cod) : '—'], ['Collected', o.pod && o.pay === 'COD' ? `${inr(o.cod)} by ${o.pod.pm}` : '—'], ['Run sheet hand-in', run_ ? `${run_.id} · ${run_.st}` : '—'], ['Freight invoice', o.bill ?? 'Not yet'], ['Payment status', <Badge tone={payState(o)[1]}>{payState(o)[0]}</Badge>]]} />
      </>
    ),
    POD: o.pod ? (
      <>
        <KV rows={[['Received by', o.cust], ['Time', fT(o.pod.t)], ['Method', L.podReq(o).join(' + ') || 'OTP'], ['Location', `${STATIONS[o.stn].area} · within 60 m`], ['Open box', o.ob ? 'Verified by customer' : '—'], ['Doorstep QC', o.qc ? 'Serial matched' : '—']]} />
        <Table cols={['Check', 'Result']}>
          {[['Location', 'Within geofence'], ['Time', slotOk(o.pod.t) == null ? (o.pod.t <= o.sla ? 'Before the promised time' : 'After the promised time') : slotOk(o.pod.t) ? `Inside slot ${o.slot}` : `Outside slot ${o.slot}`], ['OTP', L.podReq(o).includes('OTP') ? 'Matched' : 'Not required'], ['Photo', L.podReq(o).includes('Photo') ? 'Captured' : 'Not required']].map(([a, b]) => (
            <tr key={a}><Td>{a}</Td><Td>{b}</Td></tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">
          Proof required for {VERTICAL[o.ch]}: {L.podReq(o).join(', ') || 'OTP'}. <Link to="/pod-compliance/pod-configuration" className="font-semibold text-info">Configure</Link>
        </p>
      </>
    ) : (
      <Empty>Not delivered yet</Empty>
    ),
    'Integration events': (
      <Table cols={['Time', 'Direction', 'Event', 'Detail']}>
        {o.ev.map((e, i) => (
          <tr key={i}>
            <Td className="whitespace-nowrap">{fT(e.t)}</Td>
            <Td>{i === 0 ? `${o.src} → DMS` : 'DMS → OMS'}</Td>
            <Td className="font-mono">{i === 0 ? 'order.confirmed' : 'shipment.status_changed'}</Td>
            <Td>{i === 0 ? e.note : ST[e.s][0]}</Td>
          </tr>
        ))}
        <tr>
          <Td colSpan={4}>Sync state: <Badge tone={syncState(o)[1]}>{syncState(o)[0]}</Badge></Td>
        </tr>
      </Table>
    ),
    'Audit trail': (
      <Table cols={['Time', 'Who', 'Action', 'Result']}>
        {o.ev.map((e, i) => (
          <tr key={i}>
            <Td className="whitespace-nowrap">{fT(e.t)}</Td>
            <Td>{/Edited by|Note|Rescheduled|manually/.test(e.note) ? 'Ops user' : e.loc.startsWith('Delivez') ? 'System' : e.loc}</Td>
            <Td>{e.note}</Td>
            <Td><Badge tone="g">Recorded</Badge></Td>
          </tr>
        ))}
      </Table>
    ),
  }

  return (
    <>
      <p className="mb-2 text-sm text-muted">
        <Link to="/delivery-management/all-deliveries" className="font-semibold text-info">All deliveries</Link> › <span className="font-mono">{o.awb || o.id}</span>
      </p>
      <PageHead
        title={<span className="font-mono">{o.awb || o.id}</span>}
        sub={`${o.cust} · ${CITIES[o.city]} ${o.pin} · ${VERTICAL[o.ch]}`}
        actions={actionsFor(o, readOnly)
          .filter(([k]) => k !== 'view')
          .map(([k, l]) => (
            <Button key={k} small onClick={() => run(k, o)}>
              {l}
            </Button>
          ))}
      />
      <p className="mb-3 flex flex-wrap items-center gap-1.5">
        <StatusBadge st={o.st} />
        <ServiceChips o={o} />
      </p>
      <div className="mb-4 flex flex-wrap gap-1 border-b-[1.5px] border-line">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`-mb-[1.5px] shrink-0 border-b-[3px] px-3 py-2 text-[14.5px] font-semibold ${tab === t ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink'}`}>
            {t}
          </button>
        ))}
      </div>
      <Card title={tab}>{body[tab]}</Card>
      {modal}
    </>
  )
}
