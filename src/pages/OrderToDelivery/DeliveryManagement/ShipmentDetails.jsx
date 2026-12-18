// Shipment details: one delivery across 17 tabs (opened from All deliveries). Content follows the artifact's sdTab.
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { BUSINESSES, CITIES, FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { CH_TO_BIZ, HUBS, NETWORK, SKUS, VCAP, fcCity, rate } from '@/data/network.js'
import { BUS6, bagOf, bagSt, crewId, dest, gm, pkgs, sortCode, tripWt } from '@/data/hub.js'
import { assetOf, btOf, custody, route } from '@/pages/OrderToDelivery/CourierBags/services/bags.js'
import { Button, Card, Empty, Grid, PageHead, StatusBadge, Table, Td, useToast } from '@/components/ui'
import { fD, fT, inr } from '@/utils/format.js'
import * as L from './services/lifecycle.js'
import { addrIQ } from './services/address.js'
import { podOn } from '@/pages/OrderToDelivery/PodCompliance/services/pod.js'
import { RULE } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { tickets } from '@/pages/FinanceCustomers/CustomerExperience/services/cx.js'
import { claims } from '@/pages/FinanceCustomers/CodFinance/services/finance.js'
import { clientOf, deliveryId, riderVehicle, volWt } from './components/deliveryColumns.jsx'
import { ServiceChips, StageBar } from './components/parts.jsx'
import { actionsFor, useRecordActions } from './components/RecordActions.jsx'

const TABS = ['Overview', 'Packages', 'Addresses', 'Routing', 'Trip details', 'Crew', 'Vehicle', 'Scan history', 'Bag and manifest', 'Documents', 'Communication', 'Delivery attempts', 'Exceptions', 'Payments', 'POD', 'Integration events', 'Audit trail']
const bizName = (o) => BUSINESSES.find((b) => b[0] === CH_TO_BIZ[o.ch])?.[1] ?? o.ch
const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
const mPh = (p) => String(p ?? '').replace(/(\+91\s?\d{2})\d+(\d{3})$/, '$1•••••$2')
const vnum = (o, w) => `+91 80 4000 ${String(1000 + Math.floor(h01(o.id + w) * 8999))}`
const podDist = (o) => +(h01(o.id + 'pd') < 0.07 ? 0.6 + h01(o.id) * 2.4 : h01(o.id + 'pd2') * 0.3).toFixed(2)
const declWt = (o) => +o.items.reduce((a, i) => a + i.q * (SKUS.find((k) => k.sku === i.sku)?.w ?? 0), 0).toFixed(1)
const RSK = (r) => ({ ob: h01(r + 'ob') > 0.25, qc: h01(r + 'qc') > 0.35, b2b: h01(r + 'b2') > 0.45 })
const SKN = { ob: 'Open box', qc: 'Doorstep QC', b2b: 'B2B dock' }
const OOUT = { RTD: 'Shipment created', LH: 'Shipment dispatched', INB: 'In-transit status', DS: 'In-transit status', OFD: 'Updated ETA', NDR: 'Delivery failed', DEL: 'Delivered with POD', RTO: 'Return completed' }
// Billing events for the shipment (freight, COD fee, surcharges).
function bev(o) {
  const codFee = o.pay === 'COD' ? Math.max(30, o.cod * 0.015) : 0
  const E = [[o.st === 'RTO' ? 'RTO charge' : 'Freight', o.st === 'RTO' ? rate(o) * 0.8 : rate(o) - codFee]]
  if (o.pay === 'COD' && o.st === 'DEL') E.push(['COD fee', codFee])
  if (o.att && o.st === 'DEL') E.push(['Reattempt fee', o.att * 25])
  if (o.ob) E.push(['Open-box surcharge', 20])
  if (o.qc) E.push(['Doorstep QC surcharge', 30])
  const dw = declWt(o)
  if (o.wt > dw * 1.04 && o.wt - dw > 0.2) E.push(['Weight difference', (o.wt - dw) * 15])
  return E
}
const fakeChk = (o) => {
  const km = podDist(o)
  const slot = o.slot && (() => { const [a, b] = L.slotHours(o.slot); const h = new Date(o.pod.t).getHours(); return h < a || h >= b })()
  const otp = h01(o.id + 'otp') < 0.08
  const dup = h01(o.id + 'dup') < 0.04
  return [['Location', km <= 0.5, `${km} km from address`], ['Time', !slot, slot ? 'Outside booked slot' : 'Plausible'], ['OTP', !otp, otp ? 'Entered after 3 failed tries' : 'First try'], ['Photo', !dup, dup ? 'Matches another POD' : 'Unique']]
}

// Table with the artifact's empty row when there is nothing to list.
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
          <dd className="min-w-0 [overflow-wrap:anywhere]">{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}



export default function ShipmentDetails({ readOnly }) {
  useNetwork() // re-render on store changes
  const { id } = useParams()
  const { user } = useAuth()
  const toast = useToast()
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

  // Privacy as in the artifact: administrators see the phone; read-only roles see initials and the station area.
  const pv = { n: !readOnly || reveal, ad: !readOnly || reveal, ph: ['super_admin', 'admin'].includes(user?.role) || reveal }
  const name = pv.n ? o.cust : o.cust.split(' ').map((w) => `${w[0]}.`).join(' ')
  const doReveal = () => {
    const why = ['Customer called about delivery', 'Rider cannot find address', 'Claim investigation'][Math.floor(h01(o.id + (user?.role ?? '')) * 3)]
    L.log(o, 'Delivez DMS', `Customer details revealed by ${user?.roleLabel ?? 'Ops user'} · ${why}`) // audit trail for data access
    setReveal(true)
    toast(`Revealed · logged with reason: ${why}`)
  }
  const trip = o.trip && NETWORK.trips.find((t) => t.id === o.trip)
  const d = NETWORK.drs.find((x) => x.ids.includes(o.id)) || (o.pod?.drs && NETWORK.drs.find((x) => x.id === o.pod.drs))
  const m = o.mf && gm(o.mf)
  const r = o.hl ? null : route(fcCity(o.fc), o.city)
  const q = addrIQ(o.addr, o.pin)
  const vol = volWt(o)
  const docLink = (k, ref, l) => <Link key={k + ref} to={`/delivery-management/labels-and-documents?doc=${k}&id=${ref}`} className="font-semibold text-info">{l}</Link>
  const stageChecks = () => {
    const s = L.lcStage(o)
    if (s === 0) return L.valChecks(o).map(([l, ok, n]) => [l, o.vErr || ok ? ok : 'auto', n])
    if (s === 1) return L.RDS[o.rdm].map((x, k) => [x, k < o.rd ? true : 'auto', ''])
    if (s === 2) return [['Delivery tasks', 'auto', L.lcTasks(o).join(' · ')]]
    if (s === 3) return L.legs(o).map(([a, b, k]) => [k, 'auto', `${a} → ${b}`])
    if (s === 7) return [['POD required', 'auto', L.podReq(o).join(' · ')]]
    if (s === 8) return L.clChecks(o)
    return []
  }
  const comms = [
    ...o.ev.filter((e) => OOUT[e.s]).map((e) => [e.t, 'To OMS / customer', OOUT[e.s]]),
    ...o.ev.filter((e) => /Customer comms|Customer|Note/.test(e.loc) || e.note.startsWith('Note:')).map((e) => [e.t, e.loc, e.note]),
  ].sort((a, b) => b[0] - a[0])
  const integ = [
    ...o.ev.slice(0, 1).map((e) => [e.t, `${o.src === 'WMS' ? 'WMS' : 'OMS'} → DMS`, 'Order confirmed', e.note]),
    ...o.ev.filter((e) => OOUT[e.s]).map((e) => [e.t, 'DMS → OMS', OOUT[e.s], e.note]),
  ].sort((a, b) => b[0] - a[0])
  const audit = o.ev.filter((e) => /Edited by|Note|AI|approval|Intercept|revealed|override/i.test(e.note)).map((e) => [e.t, /revealed|override/i.test(e.note) ? user?.roleLabel ?? 'Ops user' : 'System', e.note, 'Done']).sort((a, b) => b[0] - a[0])
  const req = o.req && `${o.req.veh} · ${o.req.route} · POD ${o.req.pod}${o.req.skills?.length ? ` · ${o.req.skills.join(', ')}` : ''}${o.req.equip?.length ? ` · ${o.req.equip.join(', ')}` : ''}`

  const body = {
    Overview: (
      <>
        <StageBar o={o} checks={stageChecks()} />
        <div className="mt-4">
          <KV
            rows={[
              ['Delivery ID', deliveryId(o)],
              ['Shipment / order', `${o.id} · ${o.ref}`],
              ['Business', bizName(o)],
              ['Service', <ServiceChips o={o} />],
              ['Client', clientOf(o)],
              ['Created', `${fT(o.created)} · ${o.src}`],
              ['Promised delivery', <>{fT(o.sla)} · <span className={!L.isTerminal(o) && L.slaLeft(o).late ? 'font-semibold text-accent' : ''}>{L.isTerminal(o) ? '—' : L.slaLeft(o).text}</span></>],
              req && ['Requirements', req],
              o.notes.length > 0 && ['Notes', o.notes.map((n, i) => <div key={i}>{n.text}</div>)],
            ]}
          />
        </div>
      </>
    ),
    Packages: (
      <>
        <T2 cols={['Package barcode', 'Dimensions', 'Weight']}>
          {pkgs(o.awb ? o : { ...o, awb: o.id }).map((p) => (
            <tr key={p}>
              <Td className="font-mono">{p}</Td>
              <Td>{o.dims} cm</Td>
              <Td>{(o.wt / Math.max(1, o.pcs)).toFixed(2)} kg</Td>
            </tr>
          ))}
        </T2>
        <div className="mt-4">
          <KV rows={[['Declared weight', `${declWt(o)} kg`], ['Packed weight (WMS)', `${o.wt} kg`], ['Volumetric weight', `${vol.toFixed(1)} kg`], ['Chargeable', `${Math.max(o.wt, vol).toFixed(1)} kg`]]} />
        </div>
        <T2 cols={['Item', 'SKU', 'Serial', 'Qty#', 'Value#']}>
          {o.items.map((i, k) => (
            <tr key={`${i.sku}-${k}`}>
              <Td>{i.n}</Td>
              <Td className="font-mono">{i.sku}</Td>
              <Td className="font-mono">{i.sr || '—'}</Td>
              <Td num>{i.q}</Td>
              <Td num>{inr(i.q * i.p)}</Td>
            </tr>
          ))}
        </T2>
      </>
    ),
    Addresses: (
      <Grid>
        <Card title="Pickup">
          <KV rows={[['From', o.hl ? 'Merchant shop' : FCS[o.fc].name], ['Contact', 'Dock supervisor'], ['Ready', fT(o.rEta || o.created + 3600e3)]]} />
        </Card>
        <Card title="Delivery">
          <KV
            rows={[
              ['Recipient', name],
              ['Address', pv.ad ? `${o.addr}, ${CITIES[o.city]} ${o.pin}` : `${STATIONS[o.stn].area}, ${CITIES[o.city]} ${o.pin}`],
              ['Phone', pv.ph ? o.phone || '—' : <>{mPh(o.phone)} <button onClick={doReveal} className="ml-1 font-semibold text-info">Reveal</button></>],
              ['Geocode', q.lat == null ? 'Not geocoded' : `${q.lat}, ${q.lng} · ${q.conf.toLowerCase()} (score ${q.sc})`],
              ['Station', STATIONS[o.stn].name],
              ['Time window', o.slot || 'Any time'],
              o.instr && ['Instructions', o.instr],
            ]}
          />
        </Card>
      </Grid>
    ),
    Routing: (
      <>
        <T2 cols={['#', 'Leg', 'From', 'To']}>
          {L.legs(o).map(([a, b, k], i) => (
            <tr key={k}>
              <Td>{i + 1}</Td>
              <Td>{k}</Td>
              <Td>{a}</Td>
              <Td>{b}</Td>
            </tr>
          ))}
        </T2>
        <div className="mt-4">
          <KV rows={[['Hub path', r ? r.p.map((h) => HUBS[h]?.name ?? h).join(' → ') : 'Direct, hub bypassed'], ['Estimated hub transit', r ? `${r.h} h` : '—'], ['Sort code', <span className="font-mono">{sortCode(o)}</span>]]} />
        </div>
      </>
    ),
    'Trip details': trip || d ? (
      <KV
        rows={[
          trip && ['Trip', <><span className="font-mono">{trip.id}</span> · {trip.kind} · {trip.type || (trip.kind === 'Line-haul' ? 'Intercity' : 'Round')}</>],
          trip && ['Lane', `${HUBS[trip.from]?.name ?? FCS[trip.from]?.name ?? trip.from} → ${dest(trip.to)}`],
          trip && ['Vehicle', `${trip.veh} · ${trip.vt}`],
          trip && ['Seal', <>{trip.seal}{trip.sealOk === false && <> · <span className="text-accent">mismatch on arrival</span></>}</>],
          trip && ['Departed', trip.dep ? fT(trip.dep) : 'Not yet'],
          trip && ['ETA / arrived', trip.arr ? `Arrived ${fT(trip.arr)}` : fT(trip.eta)],
          trip && ['Load', `${Math.round((tripWt(trip) / (VCAP[trip.vt] || 5000)) * 100)}% of capacity`],
          d && ['Run sheet', <><span className="font-mono">{d.id}</span> · {d.st} · {d.ids.length} drops</>],
        ]}
      />
    ) : (
      <Empty>Not on a trip or run yet</Empty>
    ),
    Crew: o.rider || trip ? (
      <KV
        rows={[
          o.rider && ['Rider', <>{o.rider} · <span className="font-mono">{`DZE${10000 + Math.floor(h01(o.rider) * 89999)}`}</span></>],
          o.rider && ['Station', STATIONS[o.stn].name],
          o.rider && ['Skills', Object.entries(RSK(o.rider)).filter((x) => x[1]).map((x) => SKN[x[0]]).join(', ') || 'Standard'],
          o.rider && ['Licence', 'Valid'],
          o.rider && ['Contact (masked)', vnum(o, 'r')],
          trip && ['Driver', <>{trip.drv} · <span className="font-mono">{crewId(trip)}</span></>],
        ]}
      />
    ) : (
      <Empty>No crew assigned yet</Empty>
    ),
    Vehicle: o.rider || trip ? (
      <KV rows={[['Registration', <span className="font-mono">{riderVehicle(o) || trip.veh}</span>], ['Type', o.rider ? 'Electric two-wheeler · Two-wheeler' : `${trip.vt} · Truck`], ['GPS', `Online · ping ${1 + Math.floor(h01(o.id + 'gps') * 9)} min ago`], ['Fuel / battery', `${40 + Math.floor(h01(o.id + 'lvl') * 55)}%`], ['Inspection today', h01(o.id + 'in') < 0.85 ? 'Done' : 'Due'], ['Insurance', fD(new Date(new Date().getFullYear() + 1, 2, 31))]]} />
    ) : (
      <Empty>No vehicle linked yet</Empty>
    ),
    'Scan history': (
      <T2 cols={['Time', 'Status', 'Location', 'Event']}>
        {o.ev.slice().reverse().map((e, i) => (
          <tr key={i}>
            <Td className="whitespace-nowrap">{fT(e.t)}</Td>
            <Td><StatusBadge st={e.s} /></Td>
            <Td>{e.loc}</Td>
            <Td><small>{e.note}</small></Td>
          </tr>
        ))}
      </T2>
    ),
    'Bag and manifest': m ? (
      <>
        <KV rows={[['Bag', <><span className="font-mono">{bagOf(m)}</span> · {btOf(m)} · asset {assetOf(m)}</>], ['Manifest', <><span className="font-mono">{m.id}</span> · {bagSt(m)}</>], ['Seal', m.seal || '—'], ['Route', `${m.fc} → ${dest(m.to)}`], ['Contents', `${m.ids.length} shipments · ${m.wt} kg`]]} />
        <h3 className="mb-1.5 mt-3 font-display text-lg font-bold">Bag custody</h3>
        <ul className="text-sm">
          {custody(m).map(([t, e, dd, w], i) => <li key={i} className="border-l-2 border-line py-1 pl-3"><b>{e}</b> · <small>{fT(t)}</small><br />{dd} · <small>{w}</small></li>)}
        </ul>
      </>
    ) : (
      <Empty>{o.hl ? 'Hyperlocal: no bag' : 'Not bagged yet'}</Empty>
    ),
    Documents: (
      <>
        <div className="mb-3 flex flex-wrap gap-3">
          {o.awb ? [docLink('label', o.id, 'Shipping label'), docLink('awb', o.id, 'AWB')] : <span className="text-[13.5px] text-muted">Label and AWB after creation</span>}
          {m && docLink('mf', m.id, `Manifest ${m.id}`)}
          {trip && docLink('trip', trip.id, `Trip sheet ${trip.id}`)}
          {d && o.st !== 'DEL' && docLink('drs', d.id, `Run sheet ${d.id}`)}
          {o.st === 'DEL' && docLink('pod', o.id, 'POD')}
        </div>
        <KV rows={[['Invoice', o.inv || '—'], ['E-way bill', o.ewb || 'Not required'], ['Lorry receipt', trip?.lr || '—']]} />
      </>
    ),
    Communication: (
      <T2 cols={['Time', 'Channel', 'Message']}>
        {comms.map(([t, c, msg], i) => (
          <tr key={i}>
            <Td className="whitespace-nowrap">{fT(t)}</Td>
            <Td>{c}</Td>
            <Td><small>{msg}</small></Td>
          </tr>
        ))}
      </T2>
    ),
    'Delivery attempts': (
      <>
        <KV rows={[['Attempts', o.att || 0], ['Max before return', RULE.maxAtt]]} />
        <T2 cols={['Time', 'Outcome', 'Detail']}>
          {o.ev.filter((e) => ['NDR', 'DEL', 'OFD'].includes(e.s)).map((e, i) => (
            <tr key={i}>
              <Td className="whitespace-nowrap">{fT(e.t)}</Td>
              <Td><StatusBadge st={e.s} /></Td>
              <Td><small>{e.note}</small></Td>
            </tr>
          ))}
        </T2>
      </>
    ),
    Exceptions: (
      <>
        <KV rows={[['Current', o.blk ? 'Blocked by WMS' : o.hold ? 'On hold' : o.st === 'NDR' ? `Failed delivery: ${o.ndr?.r ?? ''}` : o.icp ? 'Intercepted' : 'None'], o.vErr && ['Validation', o.vErr.join(', ')]]} />
        <T2 cols={['Ticket / claim', 'Type', 'Status']}>
          {tickets().filter((x) => x.o === o.id).map((x) => <tr key={x.id}><Td className="font-mono">{x.id}</Td><Td>{x.cat}</Td><Td>{x.st}</Td></tr>)}
          {claims().filter((x) => x.o === o.id).map((x) => <tr key={x.id}><Td className="font-mono">{x.id}</Td><Td>{x.ty} claim</Td><Td>{x.st}</Td></tr>)}
        </T2>
      </>
    ),
    Payments: (
      <>
        <KV rows={[['Mode', o.pay], ['COD to collect', o.cod ? inr(o.cod) : '—'], ['Collected', o.pod && o.pay === 'COD' ? `${inr(o.cod)} by ${o.pod.pm}` : '—'], ['Run sheet hand-in', o.pod && d ? d.st : '—'], ['Freight invoice', o.bill || 'Not yet']]} />
        <T2 cols={['Billing event', 'Amount#', 'Status']}>
          {bev(o).map(([ty, amt]) => <tr key={ty}><Td>{ty}</Td><Td num>{inr(amt)}</Td><Td>{o.bill ? o.bill : 'Unbilled'}</Td></tr>)}
        </T2>
      </>
    ),
    // Artifact sdTab (POD wrapper): the proof list set in POD & Compliance › POD configuration for the
    // shipment's business, under the tab whether or not it is delivered yet.
    POD: (
      <>
        {o.pod ? (
          <>
            <KV rows={[['Received by', `${o.pod.rcv || o.cust} (${o.pod.rel || 'Self'})`], ['Time', fT(o.pod.t)], ['Method', o.req?.pod || 'OTP verified'], ['Location', `${podDist(o)} km from address`], o.pod.ob && ['Open box', o.pod.ob], o.pod.qc && ['Doorstep QC', o.pod.qc]]} />
            <T2 cols={['Check', 'Result']}>
              {fakeChk(o).map(([l, ok, n]) => <tr key={l}><Td>{l}</Td><Td>{ok ? <span className="text-ok">Passed</span> : <span className="text-accent">Failed</span>} · {n}</Td></tr>)}
            </T2>
          </>
        ) : (
          <Empty>Not delivered yet</Empty>
        )}
        <p className="mt-2 text-[13.5px] text-muted">
          Proof required for {BUS6.find((x) => x[0] === (CH_TO_BIZ[o.ch] || 'exp'))?.[1] ?? bizName(o)}: {podOn(CH_TO_BIZ[o.ch] || 'exp').map((x) => x[1]).join(', ')}. <Link to="/pod-compliance/pod-configuration" className="font-semibold text-info">Configure</Link>
        </p>
      </>
    ),
    'Integration events': (
      <T2 cols={['Time', 'Direction', 'Event', 'Detail']}>
        {integ.map(([t, dir, e, x], i) => (
          <tr key={i}>
            <Td className="whitespace-nowrap">{fT(t)}</Td>
            <Td>{dir}</Td>
            <Td>{e}</Td>
            <Td><small>{x}</small></Td>
          </tr>
        ))}
      </T2>
    ),
    'Audit trail': (
      <T2 cols={['Time', 'Who', 'Action', 'Result']}>
        {audit.map(([t, w, a, res], i) => (
          <tr key={i}>
            <Td className="whitespace-nowrap">{fT(t)}</Td>
            <Td>{w}</Td>
            <Td><small>{a}</small></Td>
            <Td>{res}</Td>
          </tr>
        ))}
      </T2>
    ),
  }

  return (
    <>
      <p className="mb-2 text-sm text-muted">
        <Link to="/delivery-management/all-deliveries" className="font-semibold text-info">All deliveries</Link> › {o.awb || o.id}
      </p>
      <PageHead
        title={o.awb || o.id}
        sub={`${name} · ${CITIES[o.city]} ${o.pin} · ${bizName(o)}`}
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
