// Labels & documents: shipping labels, AWBs, manifests, trip sheets, run sheets, PODs, reverse labels and
// transfer challans, generated from live shipment data with Code 128 barcodes. Print shows only the preview.
// ?doc=label&id=A,B,C (or ?doc=labels) prints the selected shipments as one batch of labels.
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CITIES, FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { NETWORK, ST } from '@/data/network.js'
import { MFS, dest, gm } from '@/data/hub.js'
import { Barcode, Button, Empty, Modal, PageHead, inputCls, useToast } from '@/components/ui'
import { fD, fT, inr, plural } from '@/utils/format.js'
import { RV } from '@/pages/OrderToDelivery/ReturnsRto/services/returns.js'
import { STO } from '@/pages/OrderToDelivery/HubOperations/services/hubOps.js'
import { volWt } from './components/deliveryColumns.jsx'
import { useTower } from '@/pages/Overview/ControlTower/components/shared.jsx'

const fo = (id) => NETWORK.orders.find((o) => o.id === id || (o.awb && o.awb === id))
const fwd = (o) => !o.kind || o.kind === 'Forward'
const fcAt = (k) => `${FCS[k].name}, ${CITIES[FCS[k].city]}`
// The consignee's town as booked (the delivery station's town, e.g. Noida or New Delhi).
const town = (o) => STATIONS[o.stn].cn

// [name, records in scope, record caption]
const DOCS = {
  label: ['Shipping label 4×6', (n) => n.orders.filter((o) => o.awb), (o) => `${o.awb} · ${o.cust}`],
  awb: ['AWB consignment note', (n) => n.orders.filter((o) => o.awb), (o) => `${o.awb} · ${o.cust}`],
  mf: ['Handover manifest', (n) => n.mfs, (m) => `${m.id} · ${m.fc} → ${m.to}`],
  trip: ['Line-haul trip sheet', (n) => n.trips, (t) => `${t.id} · ${t.from} → ${t.to}`],
  drs: ['Delivery run sheet', (n) => n.drs, (d) => `${d.id} · ${d.rider}`],
  pod: ['Proof of delivery', (n) => n.orders.filter((o) => o.st === 'DEL' && o.pod), (o) => `${o.awb} · ${o.cust}`],
  rev: ['Reverse pickup label', (n) => n.returns, (r) => `${r.id} · ${r.type} · ${r.cust}`],
  sto: ['Stock transfer challan', (n) => n.transfers.filter((s) => s.st !== 'Draft'), (s) => `${s.id} · ${s.from} → ${s.to}`],
}
const SVC = { 'Same day': 'SAME DAY', Express: 'EXPRESS', Standard: 'STANDARD', 'Scheduled slot': 'SLOT', 'Pickup point': 'PICKUP PT', 'Open box': 'OPEN BOX', Appointment: 'B2B APPT', 'Dock delivery': 'B2B DOCK' }
const sortCode = (o) => `${STATIONS[o.stn].city} · ${o.stn.split('-')[1]} · B${String((+o.pin.slice(-2) % 12) + 1).padStart(2, '0')}`

// ZPL for a Zebra 4×6 thermal printer at 203 dpi.
function zpl(o, i = 1, n = o.pcs) {
  const c = n > 1 ? `${o.awb}-${String(i).padStart(3, '0')}` : o.awb
  const a = (s) => String(s).replace(/[\^~]/g, ' ')
  return `^XA^CI28^PW812^LL1218
^FO30,30^A0N,56,56^FDDELIVEZ^FS^FO520,30^GB262,60,60^FS^FO535,40^A0N,44,44^FR^FD${a(fwd(o) ? SVC[o.opt] : o.kind.toUpperCase())}^FS
^FO30,110^GB752,0,4^FS^FO30,130^A0N,30,30^FD${o.pay === 'COD' ? `COD ${o.cod}` : o.pay.toUpperCase()}^FS
^FO200,130^BY3^BCN,150,N,N,N^FD${c}^FS^FO200,290^A0N,32,32^FD${c}^FS
^FO30,340^GB752,0,4^FS^FO30,360^A0N,26,26^FDDELIVER TO^FS^FO30,395^A0N,40,40^FD${a(o.cust)}^FS
^FO30,445^A0N,30,30^FB560,3,4,L^FD${a(o.addr)}^FS^FO30,560^A0N,40,40^FD${a(town(o))} ${o.pin}^FS^FO30,610^A0N,30,30^FD${o.phone}^FS
^FO600,370^BQN,2,6^FDLA,DZ|${c}|${o.pin}|${o.stn}^FS
^FO30,670^GB560,120,120^FS^FO50,700^A0N,70,70^FR^FD${sortCode(o).replace(/·/g, '/')}^FS^FO610,670^GB172,120,4^FS^FO630,690^A0N,60,60^FD${i}/${n}^FS
^FO30,820^A0N,26,26^FDRETURN: ${a(FCS[o.fc].name)}^FS^FO30,860^A0N,26,26^FD${[o.ob && 'OPEN BOX', o.qc && 'DOORSTEP QC', 'OTP'].filter(Boolean).join('  ')}^FS
^FO30,920^A0N,24,24^FDORDER ${o.id}  ${o.inv}^FS^FO30,960^BY2^BCN,80,N,N,N^FD${o.id}^FS^XZ`
}

const Lbl = ({ children }) => (
  <div className="doc-page flex h-[6in] w-[4in] shrink-0 flex-col border-[2.5px] border-black bg-white text-[12.5px] leading-tight text-black [&>div]:border-b-2 [&>div]:border-black [&>div]:px-2 [&>div]:py-1.5 [&>div:last-child]:border-0">{children}</div>
)
const Flags = ({ L }) => (
  <div className="flex flex-wrap content-start justify-end gap-[3px]">
    {L.map((f) => <span key={f} className="border-[1.5px] border-black px-1 text-[10.5px] font-extrabold">{f}</span>)}
  </div>
)

function Label({ o, i, n }) {
  const code = n > 1 ? `${o.awb}-${String(i).padStart(3, '0')}` : o.awb
  const flags = [!fwd(o) && `${o.kind.toUpperCase()} · COLLECT OLD`, o.ob && 'OPEN BOX', o.qc && 'DOORSTEP QC', 'OTP', o.slot, o.ewb && 'E-WAY BILL'].filter(Boolean)
  return (
    <Lbl>
      <div className="flex items-center justify-between">
        <b className="font-display text-[22px] font-extrabold italic">DELIVEZ</b>
        <span className="rounded-[3px] bg-black px-2.5 py-0.5 font-display text-xl font-extrabold text-white">{fwd(o) ? SVC[o.opt] : o.kind.toUpperCase()}</span>
      </div>
      <div className="grid grid-cols-[88px_1fr] items-center gap-2">
        <div className={`border-2 border-black p-1 text-center text-[11px] font-bold ${o.pay === 'COD' ? 'bg-black text-white' : ''}`}>
          {o.pay === 'COD' ? 'COLLECT COD' : o.pay === 'Credit' ? 'B2B' : 'PREPAID'}
          <br />
          <b className="font-display text-[17px]">{o.pay === 'COD' ? inr(o.cod) : o.pay === 'Credit' ? 'CREDIT' : 'NO CASH'}</b>
        </div>
        <div>
          <Barcode value={code} height={64} />
          <div className="text-center font-mono text-[13px] font-bold">{code}</div>
        </div>
      </div>
      <div className="flex-1">
        <small className="block text-[10px] font-bold uppercase">Deliver to</small>
        <b className="text-[15px]">{o.cust}</b>
        {o.attn && <div>{o.attn}</div>}
        <div>{o.addr}</div>
        <div><b>{town(o)} {o.pin}</b></div>
        <div>{o.phone}</div>
        {o.gst && <div>GSTIN {o.gst}</div>}
      </div>
      <div className="grid grid-cols-[1fr_92px] gap-2">
        <div className="flex items-center justify-center whitespace-nowrap bg-black p-2 text-center font-display text-[22px] font-extrabold leading-none text-white">{sortCode(o)}</div>
        <div className="flex flex-col justify-center border-2 border-black text-center">
          <span className="text-[11px]">Piece</span>
          <b className="font-display text-2xl">{i}/{n}</b>
          <span className="text-[11px]">{(o.wt / Math.max(1, n)).toFixed(1)} kg</span>
        </div>
      </div>
      <div className="flex justify-between gap-1.5 text-[11px]">
        <div>
          <small className="block text-[10px] font-bold uppercase">Return to</small>
          {fcAt(o.fc)}
          <br />
          {o.dims} cm · {o.pcs > 1 ? 'carton' : 'parcel'}
        </div>
        <Flags L={flags} />
      </div>
      <div className="grid grid-cols-[1fr_130px] items-center gap-1.5 text-[10.5px]">
        <div>Order {o.id} · {o.ref}<br />{o.inv} · {fD(o.created)}{o.ewb && <><br />{o.ewb}</>}</div>
        <Barcode value={o.id} height={30} />
      </div>
    </Lbl>
  )
}

function RevLabel({ r }) {
  const o = fo(r.ord)
  return (
    <Lbl>
      <div className="flex items-center justify-between">
        <b className="font-display text-[22px] font-extrabold italic">DELIVEZ</b>
        <span className="rounded-[3px] bg-black px-2.5 py-0.5 font-display text-xl font-extrabold text-white">REVERSE · {r.type.toUpperCase()}</span>
      </div>
      <div className="grid grid-cols-[88px_1fr] items-center gap-2">
        <div className="border-2 border-black p-1 text-center text-[11px] font-bold">PICKUP<br /><b className="font-display text-[17px]">QC REQ.</b></div>
        <div>
          <Barcode value={r.rawb} height={64} />
          <div className="text-center font-mono text-[13px] font-bold">{r.rawb}</div>
        </div>
      </div>
      <div className="flex-1">
        <small className="block text-[10px] font-bold uppercase">Pick up from</small>
        <b className="text-[15px]">{r.cust}</b>
        <div>{r.addr}</div>
        <div><b>{r.city ?? STATIONS[r.stn].cn} {r.pin}</b></div>
        <small className="mt-1.5 block text-[10px] font-bold uppercase">Return to</small>
        <b>{FCS[r.fc].name}</b>
        <div>Returns dock · {CITIES[FCS[r.fc].city]}</div>
      </div>
      <div className="grid grid-cols-[1fr_92px] gap-2">
        <div className="flex items-center justify-center whitespace-nowrap bg-black p-2 text-center font-display text-[22px] font-extrabold leading-none text-white">{STATIONS[r.stn].city} · {r.stn.split('-')[1]} → {r.fc.split('-')[0]}</div>
        <div className="flex flex-col justify-center border-2 border-black text-center">
          <span className="text-[11px]">Request</span>
          <b className="font-display text-base">{r.id}</b>
        </div>
      </div>
      <div className="flex justify-between gap-1.5 text-[11px]">
        <div>
          <small className="block text-[10px] font-bold uppercase">Reason</small>
          {r.reason}
          <br />
          Original AWB {o?.awb ?? r.awb}
        </div>
        <Flags L={['DOORSTEP QC', r.type !== 'Return' && 'NEW ITEM FIRST'].filter(Boolean)} />
      </div>
      <div className="grid grid-cols-[1fr_130px] items-center gap-1.5 text-[10.5px]">
        <div>{r.items.map((i) => i.n).join(', ')}</div>
        <Barcode value={r.id} height={30} />
      </div>
    </Lbl>
  )
}

const Head = ({ title, code, sub }) => (
  <div className="mb-2.5 flex items-start justify-between gap-3.5 border-b-[2.5px] border-black pb-2.5">
    <div>
      <b className="font-display text-[22px] font-extrabold italic">DELIVEZ</b>
      <h3 className="font-display text-[19px] font-bold">{title}</h3>
      <div>{sub}</div>
    </div>
    <div className="w-60">
      <Barcode value={code} height={46} />
      <div className="text-center font-mono text-[13px] font-bold">{code}</div>
    </div>
  </div>
)
const Doc = ({ children, copy }) => (
  <div className="doc-page relative w-[min(780px,100%)] min-w-[640px] border-[1.5px] border-black bg-white p-[18px] text-[12.5px] leading-snug text-black [&_td]:border-b [&_td]:border-[#bbb] [&_td]:p-[5px] [&_th]:border-b-[1.5px] [&_th]:border-black [&_th]:p-[5px] [&_th]:text-left [&_table]:my-2 [&_table]:w-full">
    {copy && <span className="absolute right-[18px] top-[18px] border-[1.5px] border-black px-2 py-0.5 text-[11px] font-extrabold">{copy}</span>}
    {children}
  </div>
)
const Sig = ({ labels }) => (
  <div className="mt-[26px] grid grid-cols-3 gap-[18px] text-[11px]">
    {labels.map((l) => <div key={l} className="border-t-[1.5px] border-black pt-1">{l}</div>)}
  </div>
)
const Two = ({ a, b }) => (
  <div className="grid grid-cols-2 border-[1.5px] border-black">
    <div className="border-r-[1.5px] border-black p-2">{a}</div>
    <div className="p-2">{b}</div>
  </div>
)
const Small = ({ children }) => <small className="mb-0.5 block text-[10px] font-extrabold uppercase">{children}</small>

function AwbDoc({ o, copy }) {
  const vw = volWt(o)
  return (
    <Doc copy={copy}>
      <Head title="Air waybill / consignment note" code={o.awb} sub={`Booked ${fT(o.created)} · ${o.ch} · ${o.src} order ${o.id}`} />
      <Two
        a={<><Small>Consignor</Small><b>Delivez Logistics on behalf of seller</b><br />{fcAt(o.fc)}<br />GSTIN 29AAKCD1234Q1Z5 (sample)</>}
        b={<><Small>Consignee</Small><b>{o.cust}</b>{o.attn && <><br />{o.attn}</>}<br />{o.addr}, {town(o)} {o.pin}<br />{o.phone}{o.gst && <><br />GSTIN {o.gst}</>}</>}
      />
      <table>
        <thead><tr><th>Service</th><th>Payment</th><th>Pieces</th><th>Actual wt</th><th>Vol. wt</th><th>Chargeable</th><th>Declared value</th></tr></thead>
        <tbody><tr><td>{fwd(o) ? o.opt : o.kind}</td><td>{o.pay}{o.pay === 'COD' && ` ${inr(o.cod)}`}</td><td>{o.pcs}</td><td>{o.wt} kg</td><td>{vw.toFixed(1)} kg</td><td>{Math.max(o.wt, vw).toFixed(1)} kg</td><td>{inr(o.val)}</td></tr></tbody>
      </table>
      <table>
        <thead><tr><th>SKU</th><th>Description</th><th>Qty</th><th>Value</th></tr></thead>
        <tbody>{o.items.map((i, k) => <tr key={`${i.sku}-${k}`}><td>{i.sku}</td><td>{i.n}{i.sr && ` · ${i.sr}`}</td><td>{i.q}</td><td>{inr(i.q * i.p)}</td></tr>)}</tbody>
      </table>
      <Two
        a={<><Small>References</Small>Invoice {o.inv}<br />{o.ref}{o.ewb && <><br />{o.ewb}</>}<br />Route {sortCode(o)}</>}
        b={<><Small>Delivery instructions</Small>{[o.ob && 'Open-box delivery: show sealed pack, open before customer', o.qc && 'Doorstep QC: match serial before handover', o.slot && `Slot / appointment: ${o.slot}`, 'Deliver only against customer OTP'].filter(Boolean).map((x) => <div key={x}>{x}</div>)}</>}
      />
      <p className="mt-2.5 text-[10px]">Carriage is subject to Delivez standard terms of carriage. Liability limited to declared value or ₹10,000, whichever is lower, unless risk surcharge is paid. Shipper declares contents are not prohibited or dangerous goods.</p>
      <Sig labels={['Shipper signature', 'Picked up by (Delivez)', 'Received in good condition']} />
    </Doc>
  )
}

function MfDoc({ m }) {
  const os = m.ids.map(fo).filter(Boolean)
  return (
    <Doc>
      <Head title="Handover manifest" code={m.id} sub={`${FCS[m.fc]?.name ?? m.fc} → ${dest(m.to)} · bag seal ${m.seal ?? '—'} · ${fT(m.t)}${m.trip ? ` · trip ${m.trip}` : ''}`} />
      <table>
        <thead><tr><th>#</th><th>AWB</th><th>Order</th><th>Consignee</th><th>Pincode</th><th>Pcs</th><th>Wt</th><th>Pay</th><th>COD</th></tr></thead>
        <tbody>
          {os.map((o, i) => <tr key={o.id}><td>{i + 1}</td><td>{o.awb}</td><td>{o.id}</td><td>{o.cust}</td><td>{o.pin}</td><td>{o.pcs}</td><td>{o.wt}</td><td>{o.pay}</td><td>{o.cod ? inr(o.cod) : '—'}</td></tr>)}
          <tr><th colSpan={5}>Total {os.length} shipments</th><th>{os.reduce((a, o) => a + o.pcs, 0)}</th><th>{m.wt}</th><th /><th>{inr(os.reduce((a, o) => a + o.cod, 0))}</th></tr>
        </tbody>
      </table>
      <Sig labels={['Handed over by (FC)', 'Vehicle / driver', 'Received at destination']} />
    </Doc>
  )
}

function TripDoc({ t }) {
  const ms = (t.mfs || []).map(gm).filter(Boolean)
  return (
    <Doc>
      <Head title={`${t.kind} trip sheet`} code={t.id} sub={`${t.from} → ${dest(t.to)} · ${t.veh} (${t.vt})`} />
      <Two
        a={<><Small>Vehicle & driver</Small>{t.veh} · {t.vt}<br />{t.drv}{t.ph ? ` · ${t.ph}` : ''}<br />Vehicle seal <b>{t.seal ?? '—'}</b></>}
        b={<><Small>Schedule</Small>ETD {fT(t.etd ?? t.dep)}{t.dep && <><br />Departed {fT(t.dep)}</>}<br />ETA {fT(t.eta)}{t.arr && <><br />Arrived {fT(t.arr)} · seal {t.sealOk === false ? 'EXCEPTION' : 'intact'}</>}</>}
      />
      <table>
        <thead><tr><th>Manifest</th><th>Destination</th><th>Bag seal</th><th>Shipments</th><th>Weight</th></tr></thead>
        <tbody>{ms.map((m) => <tr key={m.id}><td>{m.id}</td><td>{dest(m.to)}</td><td>{m.seal}</td><td>{m.ids.length}</td><td>{m.wt} kg</td></tr>)}</tbody>
      </table>
      <table>
        <thead><tr><th>Checkpoint</th><th>Time in</th><th>Time out</th><th>Odometer</th><th>Remarks</th></tr></thead>
        <tbody>{['Origin gate out', 'Toll / checkpost 1', 'Toll / checkpost 2', 'Destination gate in'].map((c) => <tr key={c}><td>{c}</td><td /><td /><td /><td /></tr>)}</tbody>
      </table>
      <Sig labels={['Loaded & sealed by', 'Driver', 'Seal verified at destination']} />
    </Doc>
  )
}

function DrsDoc({ d }) {
  const os = d.ids.map(fo).filter(Boolean)
  return (
    <Doc>
      <Head title="Delivery run sheet" code={d.id} sub={`${STATIONS[d.stn].name}, ${STATIONS[d.stn].cn} · rider ${d.rider} · ${fT(d.t)}`} />
      <table>
        <thead><tr><th>#</th><th>AWB</th><th>Consignee & address</th><th>Phone</th><th>Service</th><th>COD</th><th>Status / sign</th></tr></thead>
        <tbody>
          {os.map((o, i) => (
            <tr key={o.id}><td>{i + 1}</td><td>{o.awb}</td><td>{o.cust}<br />{o.addr} {o.pin}</td><td>{o.phone}</td><td>{fwd(o) ? o.opt : o.kind}{o.ob ? ' · open box' : ''}{o.qc ? ' · QC' : ''}</td><td>{o.cod ? inr(o.cod) : '—'}</td><td>{o.st !== 'OFD' ? ST[o.st][0] : ''}</td></tr>
          ))}
        </tbody>
      </table>
      <p><b>COD to collect: {inr(os.reduce((a, o) => a + o.cod, 0))}</b> · {plural(os.length, 'shipment')}</p>
      <Sig labels={['Issued by station', 'Rider', 'Cash received by']} />
    </Doc>
  )
}

function PodDoc({ o }) {
  const p = o.pod
  return (
    <Doc>
      <Head title="Proof of delivery" code={o.awb} sub={`${o.id} · ${STATIONS[o.stn].name}, ${STATIONS[o.stn].cn}`} />
      <dl className="grid grid-cols-[130px_1fr] gap-x-2.5 gap-y-1">
        {[
          ['Delivered on', fT(p.t)],
          ['Consignee', `${o.cust}, ${o.addr}, ${town(o)} ${o.pin}`],
          ['Received by', `${p.rcv ?? o.cust} (${p.rel ?? 'Self'})`],
          ['Verification', `Customer OTP matched${p.ob ? ` · ${p.ob}` : ''}${p.qc ? ` · ${p.qc}` : ''}`],
          ['Payment', o.pay === 'COD' ? `${inr(o.cod)} collected by ${p.pm}` : o.pay],
          ['Rider / DRS', `${p.rider || o.rider || 'Station counter'} ${p.drs || o.drs || ''}`.trim()],
          ['Pieces', `${o.pcs} · ${o.wt} kg`],
        ].map(([k, v]) => (
          <div key={k} className="contents"><dt className="text-[#555]">{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      <Sig labels={['Receiver signature', 'Rider', 'Station']} />
    </Doc>
  )
}

function StoDoc({ s }) {
  return (
    <Doc>
      <Head title="Delivery challan · stock transfer" code={s.dc} sub={`Not a sale: inter-warehouse stock transfer · ${s.id} · AWB ${s.awb}`} />
      <Two
        a={<><Small>Consignor (dispatch FC)</Small><b>{FCS[s.from].name}</b><br />{CITIES[FCS[s.from].city]}<br />GSTIN (sample) 29AAKCD1234Q1Z5</>}
        b={<><Small>Consignee (receiving FC)</Small><b>{FCS[s.to].name}</b><br />{CITIES[FCS[s.to].city]}<br />GSTIN (sample) 27AAKCD1234Q1Z8</>}
      />
      <table>
        <thead><tr><th>SKU</th><th>Description</th><th>Qty sent</th><th>Rate</th><th>Value</th><th>Qty received</th><th>Damaged</th></tr></thead>
        <tbody>
          {s.lines.map((l, k) => <tr key={`${l.sku}-${k}`}><td>{l.sku}</td><td>{l.n}</td><td>{l.q}</td><td>{inr(l.p)}</td><td>{inr(l.q * l.p)}</td><td>{l.rq ?? ''}</td><td>{l.rq != null ? l.dmg : ''}</td></tr>)}
          <tr><th colSpan={4}>Total · {s.pcs ?? s.lines.reduce((a, l) => a + l.q, 0)} pallets / cartons · {s.wt} kg</th><th>{inr(s.val)}</th><th /><th /></tr>
        </tbody>
      </table>
      <Two
        a={<><Small>Transport</Small>{s.veh} · {s.vt}<br />Driver {s.drv}<br />Seal {s.seal}</>}
        b={<><Small>Compliance</Small>{s.ewb || 'E-way bill not required (value under ₹50,000)'}<br />Dispatched {fT(s.dep)}{s.arr && <><br />GRN {fT(s.arr)}</>}</>}
      />
      <Sig labels={['Dispatched by', 'Driver', 'Received & GRN by']} />
    </Doc>
  )
}

export default function LabelsDocuments() {
  const net = useTower()
  const toast = useToast()
  const [zplText, setZplText] = useState('')
  const [params, setParams] = useSearchParams()
  const ids = (params.get('id') ?? '').split(',').filter(Boolean)
  // Several shipments (or ?doc=labels) print as one batch of labels.
  const multi = params.get('doc') === 'labels' || (params.get('doc') === 'label' && ids.length > 1)
  const t = DOCS[params.get('doc')] ? params.get('doc') : 'label'
  const inScope = new Set(net.orders.map((o) => o.id))
  const data = { ...net, returns: RV().filter((r) => net.returns.some((x) => x.id === r.id)), trips: net.T, transfers: STO.filter((s) => net.STO.some((x) => x.id === s.id)), mfs: MFS.filter((m) => m.ids.some((i) => inScope.has(i))) }
  const L = DOCS[t][1](data)
  const want = ids[0]
  const rec = multi ? null : L.find((x) => x.id === want || (x.awb && x.awb === want)) ?? L[L.length - 1]
  const batch = multi ? ids.map(fo).filter((o) => o && o.awb).slice(0, 12) : []
  const setDoc = (doc, id = '') => setParams(id ? { doc, id } : { doc })

  const one = (r) => {
    if (t === 'label') {
      const n = Math.max(1, r.pcs)
      const shown = Math.min(n, 6)
      return (
        <div key={r.id} className="contents">
          {Array.from({ length: shown }, (_, i) => <Label key={i} o={r} i={i + 1} n={n} />)}
          {n > shown && <p className="w-full text-center text-[13.5px] text-muted">+{n - shown} more piece labels print with the same layout.</p>}
        </div>
      )
    }
    if (t === 'awb') return <div key={r.id} className="contents"><AwbDoc o={r} copy="Shipper copy" /><AwbDoc o={r} copy="Delivez POD copy" /></div>
    if (t === 'mf') return <MfDoc key={r.id} m={r} />
    if (t === 'trip') return <TripDoc key={r.id} t={r} />
    if (t === 'drs') return <DrsDoc key={r.id} d={r} />
    if (t === 'pod') return <PodDoc key={r.id} o={r} />
    if (t === 'rev') return <RevLabel key={r.id} r={r} />
    return <StoDoc key={r.id} s={r} />
  }
  const preview = multi ? (batch.length ? batch.map((o) => <Label key={o.id} o={o} i={1} n={Math.max(1, o.pcs)} />) : null) : rec ? one(rec) : null

  const print = () => {
    try {
      window.print()
    } catch {
      toast('Printing is blocked here. Open the page in its own tab and press Ctrl or Cmd + P.', true)
    }
  }
  const copyZpl = async () => {
    if (!multi && t === 'rev') return toast('ZPL export is available for forward shipping labels', true)
    const os = multi ? batch : rec ? [rec] : []
    let z = ''
    os.forEach((o) => {
      for (let i = 1; i <= Math.max(1, o.pcs); i++) z += `${zpl(o, i, Math.max(1, o.pcs))}\n`
    })
    try {
      await navigator.clipboard.writeText(z)
      toast('ZPL copied for Zebra 4×6 at 203 dpi')
    } catch {
      setZplText(z)
    }
  }

  return (
    <>
      <PageHead title="Labels & documents" sub="Shipping labels, AWBs, manifests, trip sheets, run sheets, PODs, reverse labels and transfer challans, generated from live shipment data with Code 128 barcodes and QR codes." />
      <div className="mb-3.5 flex flex-wrap items-end gap-2">
        <label className="flex flex-[1_1_200px] flex-col gap-1 text-[13.5px] text-muted">
          Document
          <select className={inputCls} value={multi ? 'labels' : t} onChange={(e) => setDoc(e.target.value)}>
            {Object.entries(DOCS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}
            {multi && <option value="labels">Selected labels (batch)</option>}
          </select>
        </label>
        {!multi && (
          <label className="flex flex-[1_1_260px] flex-col gap-1 text-[13.5px] text-muted">
            Record
            <select className={inputCls} value={rec?.id ?? ''} onChange={(e) => setDoc(t, e.target.value)}>
              {L.slice().reverse().map((x) => <option key={x.id} value={x.id}>{DOCS[t][2](x)}</option>)}
            </select>
          </label>
        )}
        <Button variant="primary" onClick={print}>Print</Button>
        {(multi || t === 'label' || t === 'rev') && <Button onClick={copyZpl}>Copy ZPL for thermal printer</Button>}
      </div>
      <p className="-mt-1 mb-3 text-[13.5px] text-muted">Print opens your browser dialog; if nothing appears, open this page in its own tab and press Ctrl or Cmd + P. Labels are sized 4 × 6 inches.</p>
      <div className="overflow-x-auto rounded-lg bg-panel-2 p-[18px]">
        <div id="print-area" className="flex flex-wrap justify-center gap-[18px]">{preview ?? <Empty>No records for this document yet</Empty>}</div>
      </div>
      {zplText && (
        <Modal title="ZPL" onClose={() => setZplText('')}>
          <pre className="whitespace-pre-wrap font-mono text-xs">{zplText}</pre>
        </Modal>
      )}
    </>
  )
}
