// Shipment details on live data (api mode, read-only): the same 17 tabs and wording as the reference; the data comes
// from one server answer (Backend src/dms/services/shipmentDetail.js). Phones arrive masked.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { deliveryApi, trackingApi } from '@/services/dmsApi.js'
import { Card, Chip, Empty, Grid, LinkBtn, PageHead, StatusBadge, Table, Td } from '@/components/ui'
import { fD, fT, inr } from '@/utils/format.js'
import { BUS6 } from '@/data/hub.js'
import { PODG, podOn } from '@/pages/OrderToDelivery/PodCompliance/services/pod.js'
import { LC } from '../services/lifecycle.js'
import { CheckList } from './parts.jsx'

const TABS = ['Overview', 'Packages', 'Addresses', 'Routing', 'Trip details', 'Crew', 'Vehicle', 'Scan history', 'Bag and manifest', 'Documents', 'Communication', 'Delivery attempts', 'Exceptions', 'Payments', 'POD', 'Integration events', 'Audit trail']
const SVC = { 'Same day': 'SAME DAY', Express: 'EXPRESS', Standard: 'STANDARD', 'Scheduled slot': 'SLOT', Appointment: 'B2B APPT' }
const t2 = (v) => (v ? fT(new Date(v).getTime()) : '—')
const kg = (v) => `${(Math.round(Number(v || 0) * 10) / 10).toFixed(1)} kg`

const T2 = ({ cols, children }) => {
  const rows = [children].flat(2).filter(Boolean)
  return <Table cols={cols}>{rows.length ? rows : <tr><td colSpan={cols.length}><Empty>Nothing to show in this scope</Empty></td></tr>}</Table>
}
function KV({ rows }) {
  return (
    <dl className="mb-3.5 grid grid-cols-[150px_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 text-[14.5px] max-sm:grid-cols-[110px_minmax(0,1fr)]">
      {rows.filter(Boolean).map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="min-w-0 [overflow-wrap:anywhere]">{v === '' || v == null ? '—' : v}</dd>
        </div>
      ))}
    </dl>
  )
}
/* the reference stage bar, from the server's stage (0–8; 9 = closed) */
function StageBar({ s, checks }) {
  return (
    <div className="mt-3 rounded-lg border-[1.5px] border-line bg-panel p-3">
      <div className="grid grid-cols-9 gap-[3px]">
        {LC.map((x, i) => (
          <i key={i} title={`${i + 1}. ${x[0]}`} className={`h-[7px] rounded ${i < s ? 'bg-ink' : i === s ? 'bg-brand outline-[1.5px] outline-ink' : 'bg-panel-2'}`} />
        ))}
      </div>
      <p className="mt-1.5">
        <b>{s > 8 ? 'Closed · all 9 stages complete' : `Stage ${s + 1} of 9 · ${LC[s][0]}`}</b>
        {s <= 8 && <><br /><small className="text-muted">{LC[s][1]}</small></>}
      </p>
      {checks?.length > 0 && <CheckList items={checks} />}
    </div>
  )
}
function Chips({ d }) {
  const red = 'border-accent text-accent'
  return (
    <span className="inline-flex flex-wrap gap-0.5">
      {d.overview.hold && <span className={`rounded-md border px-1.5 text-xs font-semibold ${red}`} title={d.overview.hold}>On hold</span>}
      <Chip dark>{SVC[d.overview.plan?.kind === 'Appointment' ? 'Appointment' : d.overview.service] ?? String(d.overview.service || 'Standard').toUpperCase()}</Chip>
      {d.overview.plan?.slot && <Chip>{d.overview.plan.slot}</Chip>}
      {d.payments.mode === 'COD' && d.payments.cod > 0 && <span className={`rounded-md border px-1.5 text-xs font-semibold ${red}`}>COD {inr(d.payments.cod)}</span>}
      {d.packages.rows.length > 1 && <Chip>{d.packages.rows.length} pcs</Chip>}
    </span>
  )
}

export function LiveShipmentDetails() {
  const { id } = useParams()
  const [tab, setTab] = useState('Overview')
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  // POD & Compliance › POD configuration as saved on the server (no access to that menu: the built-in list)
  const [podCfg, setPodCfg] = useState(null)
  useEffect(() => { trackingApi.podConfig().then((x) => setPodCfg(x.cfg), () => setPodCfg(false)) }, [])
  const seq = useRef(0)
  const load = useCallback(() => {
    const my = ++seq.current
    setErr('')
    deliveryApi.shipment(id).then((x) => my === seq.current && setD(x), (e) => my === seq.current && setErr(e.status === 404 ? 'notfound' : e.message || 'Could not load the shipment'))
  }, [id])
  useEffect(() => { load() }, [load])

  if (err === 'notfound')
    return <Empty>No shipment found for {id}. <Link to="/delivery-management/all-deliveries" className="font-semibold text-info">Back to All deliveries</Link></Empty>
  if (err) return <Card><p className="text-[14.5px] text-muted">{err} <LinkBtn onClick={load}>Try again</LinkBtn></p></Card>
  if (!d) return <Card><p className="text-[14.5px] text-muted">Loading…</p></Card>

  const ov = d.overview
  const ad = d.addresses.delivery
  const trip = d.trip.wms
  const lh = d.trip.transfers.at(-1)
  const rs = d.trip.runSheet
  const ref = d.awb || d.orderId
  const docLink = (k, r, l) => <Link key={k + r} to={`/delivery-management/labels-and-documents?doc=${k}&id=${encodeURIComponent(r)}`} className="font-semibold text-info">{l}</Link>
  const checks = d.stage === 8 && d.st === 'DEL'
    ? [['POD captured', !!d.pod, d.pod ? `${d.pod.receivedBy} · ${d.pod.where}` : ''], ['COD deposited', d.payments.cod ? /verified/.test(d.payments.handIn) : null, d.payments.handIn || '']]
    : []

  const body = {
    Overview: (
      <>
        <StageBar s={d.stage} checks={checks} />
        <div className="mt-4">
          <KV
            rows={[
              ['Delivery ID', ref],
              ['Shipment / order', `${d.orderId}${ov.ref ? ` · ${ov.ref}` : ''}`],
              ['Business', d.business.name],
              ['Service', <Chips d={d} />],
              ['Client', ov.client],
              ['Created', `${t2(ov.created)} · ${ov.source}`],
              ['Promised delivery', ov.slaDue ? <>{t2(ov.slaDue)}{ov.late && <> · <span className="font-semibold text-accent">Late</span></>}</> : ov.plan?.day ? `${fD(new Date(`${ov.plan.day}T00:00:00`).getTime())}${ov.plan.slot ? ` · ${ov.plan.slot}` : ''}` : '—'],
              ov.notes.length > 0 && ['Notes', ov.notes.map((n, i) => <div key={i}>{n}</div>)],
            ]}
          />
        </div>
      </>
    ),
    Packages: (
      <>
        <T2 cols={['Package barcode', 'Dimensions', 'Weight']}>
          {d.packages.rows.map((p) => (
            <tr key={p.packageNo}>
              <Td className="font-mono">{p.packageNo}</Td>
              <Td>{p.dims ? `${p.dims} cm` : '—'}</Td>
              <Td>{Number(p.weightKg || 0).toFixed(2)} kg</Td>
            </tr>
          ))}
        </T2>
        <div className="mt-4">
          <KV rows={[['Declared weight', kg(d.packages.weights.declared)], ['Packed weight (WMS)', kg(d.packages.weights.packed)], ['Volumetric weight', kg(d.packages.weights.volumetric)], ['Chargeable', kg(d.packages.weights.chargeable)]]} />
        </div>
        <T2 cols={['Item', 'SKU', 'Serial', 'Qty#', 'Value#']}>
          {d.packages.items.map((i, k) => (
            <tr key={`${i.sku}-${k}`}>
              <Td>{i.name}</Td>
              <Td className="font-mono">{i.sku}</Td>
              <Td className="font-mono">—</Td>
              <Td num>{i.qty}</Td>
              <Td num>—</Td>
            </tr>
          ))}
        </T2>
      </>
    ),
    Addresses: (
      <Grid>
        <Card title="Pickup">
          <KV rows={[['From', d.addresses.pickup.from], ['Contact', 'Dock supervisor'], ['Ready', t2(d.addresses.pickup.ready)]]} />
        </Card>
        <Card title="Delivery">
          <KV
            rows={[
              ['Recipient', ad.recipient],
              ['Address', <>{ad.address}{ad.corrected && <small className="text-muted"> · corrected by the customer</small>}</>],
              ['Phone', ad.phoneMasked],
              ['Geocode', ad.geo ? `${ad.geo.lat}, ${ad.geo.lng} · ${ad.conf.toLowerCase()} (score ${ad.score})` : `Not geocoded (score ${ad.score})`],
              ['Station', ad.station],
              ['Time window', ad.window || 'Any time'],
              ad.instructions && ['Instructions', ad.instructions],
            ]}
          />
        </Card>
      </Grid>
    ),
    Routing: (
      <>
        <T2 cols={['#', 'Leg', 'From', 'To']}>
          {d.routing.legs.map(([a, b, k], i) => (
            <tr key={`${k}${i}`}>
              <Td>{i + 1}</Td>
              <Td>{k}</Td>
              <Td>{a}</Td>
              <Td>{b}</Td>
            </tr>
          ))}
        </T2>
        <div className="mt-4">
          <KV rows={[['Hub path', d.routing.hubPath.length > 1 ? d.routing.hubPath.join(' → ') : 'Direct, hub bypassed'], ['Estimated hub transit', '—'], ['Sort code', <span className="font-mono">{d.pincode || '—'}</span>]]} />
        </div>
      </>
    ),
    'Trip details': trip || lh || rs ? (
      <KV
        rows={[
          trip && ['Trip', <><span className="font-mono">{trip.dispatchNo}</span> · Feeder · {trip.status}</>],
          trip && ['Vehicle', `${trip.vehicleNo || '—'}${trip.transporter ? ` · ${trip.transporter}` : ''}`],
          trip && ['Departed', trip.dispatchedAt ? t2(trip.dispatchedAt) : 'Not yet'],
          trip && ['ETA / arrived', trip.arrivedAt ? `Arrived ${t2(trip.arrivedAt)}` : '—'],
          lh && ['Trip', <><span className="font-mono">{lh.no}</span> · Line-haul · {lh.status}</>],
          lh && ['Lane', `${lh.from} → ${lh.to}`],
          lh && ['Vehicle', lh.vehicleNo || '—'],
          lh && ['Seal', <>{lh.seal || '—'}{lh.sealOk === false && <> · <span className="text-accent">mismatch on arrival</span></>}</>],
          lh && ['Departed', lh.dispatchedAt ? t2(lh.dispatchedAt) : 'Not yet'],
          lh && ['ETA / arrived', lh.arrivedAt ? `Arrived ${t2(lh.arrivedAt)}` : '—'],
          rs && ['Run sheet', <><span className="font-mono">{rs.runNo}</span> · {rs.status} · {rs.drops} drops</>],
        ]}
      />
    ) : (
      <Empty>Not on a trip or run yet</Empty>
    ),
    Crew: d.crew.rider || d.crew.driver ? (
      <KV
        rows={[
          d.crew.rider && ['Rider', <>{d.crew.rider.name} · <span className="font-mono">{d.crew.rider.code}</span></>],
          d.crew.rider && ['Station', d.crew.rider.station],
          d.crew.rider && ['Contact (masked)', d.crew.rider.mobileMasked],
          d.crew.driver && ['Driver', <>{d.crew.driver.name} · <span className="font-mono">{d.crew.driver.transferNo}</span></>],
        ]}
      />
    ) : (
      <Empty>No crew assigned yet</Empty>
    ),
    Vehicle: d.vehicle ? (
      <KV
        rows={[
          ['Registration', <span className="font-mono">{d.vehicle.regNo}</span>],
          ['Type', [d.vehicle.type, d.vehicle.fuel].filter(Boolean).join(' · ')],
          d.vehicle.inFleet && ['Status', d.vehicle.status],
          d.vehicle.inFleet && ['Fitness', d.vehicle.fitnessTill ? fD(new Date(`${d.vehicle.fitnessTill}T00:00:00`).getTime()) : '—'],
          d.vehicle.inFleet && ['Insurance', d.vehicle.insuranceTill ? fD(new Date(`${d.vehicle.insuranceTill}T00:00:00`).getTime()) : '—'],
          !d.vehicle.inFleet && ['Fleet record', 'Not in Fleet Management'],
        ]}
      />
    ) : (
      <Empty>No vehicle linked yet</Empty>
    ),
    'Scan history': (
      <T2 cols={['Time', 'Status', 'Location', 'Event']}>
        {d.scans.slice().reverse().map((e, i) => (
          <tr key={i}>
            <Td className="whitespace-nowrap">{t2(e.t)}</Td>
            <Td><StatusBadge st={e.s} /></Td>
            <Td>{e.loc}</Td>
            <Td><small>{e.note}</small></Td>
          </tr>
        ))}
      </T2>
    ),
    'Bag and manifest': d.bag ? (
      <>
        <KV rows={[['Bag', d.bag.bag ? <><span className="font-mono">{d.bag.bag.bagNo}</span> · {d.bag.bag.status}</> : '—'], ['Manifest', d.bag.manifest ? <><span className="font-mono">{d.bag.manifest.manifestNo}</span> · {d.bag.manifest.status}</> : '—']]} />
        <h3 className="mb-1.5 mt-3 font-display text-lg font-bold">Bag custody</h3>
        <ul className="text-sm">
          {d.bag.custody.map((c, i) => <li key={i} className="border-l-2 border-line py-1 pl-3"><b>{c.holder}</b> · <small>{t2(c.t)}</small><br />{c.note} · <small>{c.loc}</small></li>)}
        </ul>
      </>
    ) : (
      <Empty>{d.kind === 'biz' ? 'Delivez Biz: no bag' : 'Not bagged yet'}</Empty>
    ),
    Documents: (
      <>
        <div className="mb-3 flex flex-wrap gap-3">
          {d.documents.label ? [docLink('label', d.orderId, 'Shipping label'), docLink('awb', d.orderId, 'AWB')] : <span className="text-[13.5px] text-muted">Label and AWB after creation</span>}
          {d.documents.manifestNo && docLink('mf', d.documents.manifestNo, `Manifest ${d.documents.manifestNo}`)}
          {d.documents.tripNo && docLink('trip', d.documents.tripNo, `Trip sheet ${d.documents.tripNo}`)}
          {d.documents.runNo && d.st !== 'DEL' && docLink('drs', d.documents.runNo, `Run sheet ${d.documents.runNo}`)}
          {d.documents.pod && docLink('pod', d.orderId, 'POD')}
        </div>
        <KV rows={[['Invoice', d.documents.invoice], ['E-way bill', d.documents.ewayBill || 'Not required'], ['Lorry receipt', d.documents.lr]]} />
      </>
    ),
    Communication: (
      <T2 cols={['Time', 'Channel', 'Message']}>
        {d.communication.map((c, i) => (
          <tr key={i}>
            <Td className="whitespace-nowrap">{t2(c.t)}</Td>
            <Td>{c.channel}</Td>
            <Td><small>{c.message}</small></Td>
          </tr>
        ))}
      </T2>
    ),
    'Delivery attempts': (
      <>
        <KV rows={[['Attempts', d.attempts.count], ['Max before return', d.attempts.max]]} />
        <T2 cols={['Time', 'Outcome', 'Detail']}>
          {d.attempts.rows.map((e, i) => (
            <tr key={i}>
              <Td className="whitespace-nowrap">{t2(e.t)}</Td>
              <Td><StatusBadge st={e.st} /></Td>
              <Td><small>{e.detail}</small></Td>
            </tr>
          ))}
        </T2>
      </>
    ),
    Exceptions: (
      <>
        <KV rows={[['Current', d.exceptions.current]]} />
        <T2 cols={['Ticket / claim', 'Type', 'Status']}>
          {d.exceptions.rows.map((x) => <tr key={x.id}><Td className="font-mono">{x.id}</Td><Td>{x.type}</Td><Td>{x.status}</Td></tr>)}
        </T2>
      </>
    ),
    Payments: (
      <>
        <KV rows={[['Mode', d.payments.mode], ['COD to collect', d.payments.cod ? inr(d.payments.cod) : '—'], ['Collected', d.payments.collected ? `${inr(d.payments.collected.amount)} by ${d.payments.collected.mode}` : '—'], ['Run sheet hand-in', d.payments.handIn || '—'], ['Freight invoice', 'Not yet']]} />
        <T2 cols={['Billing event', 'Amount#', 'Status']}>
          {d.payments.freight > 0 && <tr><Td>{d.st === 'RTO' ? 'RTO charge' : 'Freight'}</Td><Td num>{inr(d.payments.freight)}</Td><Td>Unbilled</Td></tr>}
        </T2>
      </>
    ),
    POD: (
      <>
        {d.pod ? (
          <>
            <KV rows={[['Received by', `${d.pod.receivedBy} (${d.pod.relation || 'Self'})`], ['Time', t2(d.pod.t)], ['Method', d.pod.otp === 'verified' ? 'OTP verified' : d.pod.idProof ? `ID proof ${d.pod.idProof}` : 'Signature'], ['Location', d.pod.where]]} />
            <T2 cols={['Check', 'Result']}>
              {d.pod.inSlot !== null && <tr><Td>Time</Td><Td>{d.pod.inSlot ? <span className="text-ok">Passed</span> : <span className="text-accent">Failed</span>} · {d.pod.inSlot ? 'Plausible' : 'Outside booked slot'}</Td></tr>}
              <tr><Td>OTP</Td><Td>{d.pod.otp === 'verified' ? <span className="text-ok">Passed</span> : <span className="text-muted">Not used</span>}</Td></tr>
              <tr><Td>Photo</Td><Td>{d.pod.photo ? <span className="text-ok">Passed</span> : <span className="text-muted">Not taken</span>}</Td></tr>
            </T2>
          </>
        ) : (
          <Empty>Not delivered yet</Empty>
        )}
        <p className="mt-2 text-[13.5px] text-muted">
          Proof required for {BUS6.find((x) => x[0] === d.business.key)?.[1] ?? d.business.name}: {(podCfg ? PODG.flatMap((g) => g[2]).filter(([k]) => podCfg[d.business.key]?.[k]) : podOn(d.business.key)).map((x) => x[1]).join(', ') || '—'}. <Link to="/pod-compliance/pod-configuration" className="font-semibold text-info">Configure</Link>
        </p>
      </>
    ),
    'Integration events': (
      <T2 cols={['Time', 'Direction', 'Event', 'Detail']}>
        {d.integration.map((x, i) => (
          <tr key={i}>
            <Td className="whitespace-nowrap">{t2(x.t)}</Td>
            <Td>{x.dir}</Td>
            <Td>{x.event}</Td>
            <Td><small>{x.detail}</small></Td>
          </tr>
        ))}
      </T2>
    ),
    'Audit trail': (
      <T2 cols={['Time', 'Who', 'Action', 'Result']}>
        {d.audit.map((x, i) => (
          <tr key={i}>
            <Td className="whitespace-nowrap">{t2(x.t)}</Td>
            <Td>{x.who}</Td>
            <Td><small>{x.action}</small></Td>
            <Td>{x.result}</Td>
          </tr>
        ))}
      </T2>
    ),
  }

  return (
    <>
      <p className="mb-2 text-sm text-muted">
        <Link to="/delivery-management/all-deliveries?live=all" className="font-semibold text-info">All deliveries</Link> › {ref}
      </p>
      <PageHead title={ref} sub={`${d.customer} · ${d.city} ${d.pincode} · ${d.business.name}`} />
      <p className="mb-3 flex flex-wrap items-center gap-1.5">
        <StatusBadge st={d.st} />
        <Chips d={d} />
      </p>
      <div className="mb-4 flex flex-wrap gap-1 border-b-[1.5px] border-line">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`-mb-[1.5px] shrink-0 border-b-[3px] px-3 py-2 text-[14.5px] font-semibold ${tab === t ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink'}`}>
            {t}
          </button>
        ))}
      </div>
      <Card title={tab}>{body[tab]}</Card>
    </>
  )
}
