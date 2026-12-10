// Labels & documents: 4×6 shipping label, AWB consignment note, e-way bill, lorry receipt, packing list,
// proof of delivery and run sheet, generated from shipment data with Code 128 barcodes. Print shows only the preview.
// ?doc=label&id=A,B,C prints several shipments at once; an id outside the header scope is still shown, with a note.
import { useSearchParams } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { CITIES, FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { NETWORK, ST, fcCity } from '@/data/network.js'
import { Barcode, Button, Empty, PageHead, inputCls } from '@/components/ui'
import { fD, fT, inr, plural } from '@/utils/format.js'
import { lrOf, volWt } from './components/deliveryColumns.jsx'
import { maskPh, podReq } from './services/lifecycle.js'

const DOCS = {
  label: ['Shipping label 4×6', (os) => os.filter((o) => o.awb), (o) => `${o.awb} · ${o.cust}`],
  awb: ['AWB consignment note', (os) => os.filter((o) => o.awb), (o) => `${o.awb} · ${o.cust}`],
  pod: ['Proof of delivery', (os) => os.filter((o) => o.st === 'DEL' && o.pod), (o) => `${o.awb} · ${o.cust}`],
  ewb: ['E-way bill', (os) => os.filter((o) => o.awb && o.ewb), (o) => `${o.ewb} · ${o.awb}`],
  lr: ['Lorry receipt (B2B)', (os) => os.filter((o) => o.awb && o.ch === 'B2B'), (o) => `${lrOf(o)} · ${o.cust}`],
  pack: ['Packing list', (os) => os.filter((o) => o.awb), (o) => `${o.awb} · ${o.cust}`],
  drs: ['Delivery run sheet', (_, drs) => drs, (d) => `${d.id} · ${d.rider}`],
}
const SVC = { 'Same day': 'SAME DAY', Express: 'EXPRESS', Standard: 'STANDARD', 'Scheduled slot': 'SLOT', 'Pickup point': 'PICKUP PT', 'Open box': 'OPEN BOX', Appointment: 'B2B APPT', 'Dock delivery': 'B2B DOCK' }
const sortCode = (o) => `${STATIONS[o.stn].city} · ${o.stn.split('-')[1]} · B${String((+o.pin.slice(-2) % 12) + 1).padStart(2, '0')}`

function Label({ o, i, n }) {
  const code = n > 1 ? `${o.awb}-${String(i).padStart(3, '0')}` : o.awb
  const flags = [o.ob && 'OPEN BOX', o.qc && 'DOORSTEP QC', podReq(o).includes('OTP') && 'OTP', o.slot, o.ewb && 'E-WAY BILL'].filter(Boolean)
  return (
    <div className={`doc-page flex h-[6in] w-[4in] shrink-0 flex-col border-[2.5px] border-black bg-white text-[12.5px] leading-tight text-black [&>div]:border-b-2 [&>div]:border-black [&>div]:px-2 [&>div]:py-1.5 [&>div:last-child]:border-0`}>
      <div className="flex items-center justify-between">
        <b className="font-display text-[22px] font-extrabold italic">DELIVEZ</b>
        <span className="rounded-[3px] bg-black px-2.5 py-0.5 font-display text-xl font-extrabold text-white">{SVC[o.opt]}</span>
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
        <div>{o.addr}</div>
        <div><b>{CITIES[o.city]} {o.pin}</b></div>
        <div>{maskPh(o.phone)}</div>
        {o.gst && <div>GSTIN {o.gst}</div>}
      </div>
      <div className="grid grid-cols-[1fr_92px] gap-2">
        <div className="flex items-center justify-center whitespace-nowrap bg-black p-2 text-center font-display text-[22px] font-extrabold leading-none text-white">{sortCode(o)}</div>
        <div className={`flex flex-col justify-center border-2 border-black text-center`}>
          <span className="text-[11px]">Piece</span>
          <b className="font-display text-2xl">{i}/{n}</b>
          <span className="text-[11px]">{(o.wt / Math.max(1, n)).toFixed(1)} kg</span>
        </div>
      </div>
      <div className="flex justify-between gap-1.5 text-[11px]">
        <div>
          <small className="block text-[10px] font-bold uppercase">Return to</small>
          {FCS[o.fc].name}
          <br />
          {o.dims} cm · {o.pcs > 1 ? 'carton' : 'parcel'}
        </div>
        <div className="flex flex-wrap content-start justify-end gap-[3px]">
          {flags.map((f) => <span key={f} className={`border-[1.5px] border-black px-1 text-[10.5px] font-extrabold`}>{f}</span>)}
        </div>
      </div>
      <div className="grid grid-cols-[1fr_130px] items-center gap-1.5 text-[10.5px]">
        <div>Order {o.id} · {o.ref}<br />{o.inv} · {fD(o.created)}</div>
        <Barcode value={o.id} height={30} />
      </div>
    </div>
  )
}

const Head = ({ title, code, sub }) => (
  <div className={`mb-2.5 flex items-start justify-between gap-3.5 border-b-[2.5px] border-black pb-2.5`}>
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
  <div className={`doc-page relative w-[min(780px,100%)] min-w-[640px] border-[1.5px] border-black bg-white p-[18px] text-[12.5px] leading-snug text-black [&_td]:border-b [&_td]:border-[#bbb] [&_td]:p-[5px] [&_th]:border-b-[1.5px] [&_th]:border-black [&_th]:p-[5px] [&_th]:text-left [&_table]:my-2 [&_table]:w-full`}>
    {copy && <span className={`absolute right-[18px] top-[18px] border-[1.5px] border-black px-2 py-0.5 text-[11px] font-extrabold`}>{copy}</span>}
    {children}
  </div>
)
const Sig = ({ labels }) => (
  <div className="mt-[26px] grid grid-cols-3 gap-[18px] text-[11px]">
    {labels.map((l) => <div key={l} className={`border-t-[1.5px] border-black pt-1`}>{l}</div>)}
  </div>
)
const Two = ({ a, b }) => (
  <div className={`grid grid-cols-2 border-[1.5px] border-black`}>
    <div className={`border-r-[1.5px] border-black p-2`}>{a}</div>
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
        a={<><Small>Consignor</Small><b>Delivez Logistics on behalf of seller</b><br />{FCS[o.fc].name}<br />GSTIN 29AAKCD1234Q1Z5 (sample)</>}
        b={<><Small>Consignee</Small><b>{o.cust}</b><br />{o.addr}, {CITIES[o.city]} {o.pin}<br />{maskPh(o.phone)}{o.gst && <><br />GSTIN {o.gst}</>}</>}
      />
      <table>
        <thead><tr><th>Service</th><th>Payment</th><th>Pieces</th><th>Actual wt</th><th>Vol. wt</th><th>Chargeable</th><th>Declared value</th></tr></thead>
        <tbody><tr><td>{o.opt}</td><td>{o.pay}{o.pay === 'COD' && ` ${inr(o.cod)}`}</td><td>{o.pcs}</td><td>{o.wt} kg</td><td>{vw.toFixed(1)} kg</td><td>{Math.max(o.wt, vw).toFixed(1)} kg</td><td>{inr(o.val)}</td></tr></tbody>
      </table>
      <table>
        <thead><tr><th>SKU</th><th>Description</th><th>Qty</th><th>Value</th></tr></thead>
        <tbody>{o.items.map((i) => <tr key={i.sku}><td>{i.sku}</td><td>{i.n}{i.sr && ` · ${i.sr}`}</td><td>{i.q}</td><td>{inr(i.q * i.p)}</td></tr>)}</tbody>
      </table>
      <Two
        a={<><Small>References</Small>Invoice {o.inv}<br />{o.ref}{o.ewb && <><br />{o.ewb}</>}<br />Route {sortCode(o)}</>}
        b={<><Small>Delivery instructions</Small>{[o.ob && 'Open-box delivery: open before customer', o.qc && 'Doorstep QC: match serial before handover', o.slot && `Slot / appointment: ${o.slot}`, podReq(o).includes('OTP') ? 'Deliver only against customer OTP' : 'Hand over to the named consignee'].filter(Boolean).map((x) => <div key={x}>{x}</div>)}</>}
      />
      <p className="mt-2.5 text-[10px]">Carriage is subject to Delivez standard terms of carriage. Liability limited to declared value or ₹10,000, whichever is lower, unless risk surcharge is paid.</p>
      <Sig labels={['Shipper signature', 'Picked up by (Delivez)', 'Received in good condition']} />
    </Doc>
  )
}

function PodDoc({ o }) {
  return (
    <Doc>
      <Head title="Proof of delivery" code={o.awb} sub={`${o.id} · ${STATIONS[o.stn].name}`} />
      <dl className="grid grid-cols-[130px_1fr] gap-x-2.5 gap-y-1">
        {[['Delivered on', fT(o.pod.t)], ['Consignee', `${o.cust}, ${o.addr}, ${CITIES[o.city]} ${o.pin}`], ['Received by', `${o.cust} (Self)`], ['Verification', `Customer OTP matched${o.ob ? ' · open-box verified' : ''}${o.qc ? ' · serial matched' : ''}`], ['Payment', o.pay === 'COD' ? `${inr(o.cod)} collected by ${o.pod.pm}` : o.pay], ['Rider', o.rider || 'Station counter'], ['Pieces', `${o.pcs} · ${o.wt} kg`]].map(([k, v]) => (
          <div key={k} className="contents"><dt className="text-[#555]">{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      <Sig labels={['Receiver signature', 'Rider', 'Station']} />
    </Doc>
  )
}

function DrsDoc({ d }) {
  const os = d.ids.map((id) => NETWORK.orders.find((o) => o.id === id)).filter(Boolean)
  return (
    <Doc>
      <Head title="Delivery run sheet" code={d.id} sub={`${STATIONS[d.stn].name} · rider ${d.rider} · ${fT(d.t)}`} />
      <table>
        <thead><tr><th>#</th><th>AWB</th><th>Consignee & address</th><th>Phone</th><th>Service</th><th>COD</th><th>Status / sign</th></tr></thead>
        <tbody>
          {os.map((o, i) => (
            <tr key={o.id}><td>{i + 1}</td><td>{o.awb}</td><td>{o.cust}<br />{o.addr} {o.pin}</td><td>{o.phone}</td><td>{o.opt}</td><td>{o.cod ? inr(o.cod) : '—'}</td><td>{o.st === 'OFD' ? '' : ST[o.st][0]}</td></tr>
          ))}
        </tbody>
      </table>
      <p>
        <b>COD to collect: {inr(os.filter((o) => o.st === 'OFD').reduce((a, o) => a + o.cod, 0))}</b>
        {' · '}COD collected: {inr(os.filter((o) => o.st === 'DEL').reduce((a, o) => a + o.cod, 0))} · {plural(os.length, 'shipment')}
      </p>
      <Sig labels={['Issued by station', 'Rider', 'Cash received by']} />
    </Doc>
  )
}

function EwbDoc({ o }) {
  const far = fcCity(o.fc) !== o.city
  const valid = o.created + (far ? 3 : 1) * 864e5
  const trip = o.trip && NETWORK.trips.find((t) => t.id === o.trip)
  return (
    <Doc>
      <Head title="E-way bill" code={o.ewb.replace(/\D/g, '')} sub={`Generated ${fT(o.created)} · valid until ${fD(valid)} (${far ? 'inter-city' : 'intra-city'} movement)`} />
      <Two
        a={<><Small>Part A · supplier</Small><b>Delivez Logistics on behalf of seller</b><br />{FCS[o.fc].name}<br />GSTIN 29AAKCD1234Q1Z5 (sample)</>}
        b={<><Small>Part A · recipient</Small><b>{o.cust}</b><br />{CITIES[o.city]} {o.pin}<br />{o.gst ? `GSTIN ${o.gst}` : 'Unregistered person'}</>}
      />
      <table>
        <thead><tr><th>Document</th><th>Value</th><th>Reason</th><th>Movement</th></tr></thead>
        <tbody><tr><td>Invoice {o.inv}</td><td>{inr(o.val)}</td><td>Outward · supply</td><td>{far ? `${CITIES[fcCity(o.fc)]} → ${CITIES[o.city]}` : `Within ${CITIES[o.city]}`}</td></tr></tbody>
      </table>
      <table>
        <thead><tr><th>Item</th><th>Qty</th><th>Taxable value</th></tr></thead>
        <tbody>{o.items.map((i) => <tr key={i.sku}><td>{i.n}</td><td>{i.q}</td><td>{inr(i.q * i.p)}</td></tr>)}</tbody>
      </table>
      <Two a={<><Small>Part B · transport</Small>Road · {trip ? `${trip.veh} (${trip.vt})` : 'Vehicle number updated at dispatch'}</>} b={<><Small>Reference</Small>AWB {o.awb}<br />{o.ref}</>} />
    </Doc>
  )
}

function LrDoc({ o }) {
  const trip = o.trip && NETWORK.trips.find((t) => t.id === o.trip)
  return (
    <Doc copy="Consignor copy">
      <Head title="Lorry receipt" code={lrOf(o).replace(/\//g, '-')} sub={`${lrOf(o)} · ${fT(o.created)} · AWB ${o.awb}`} />
      <Two
        a={<><Small>Consignor</Small><b>Delivez Logistics on behalf of seller</b><br />{FCS[o.fc].name}</>}
        b={<><Small>Consignee</Small><b>{o.cust}</b><br />{o.addr}, {CITIES[o.city]} {o.pin}{o.gst && <><br />GSTIN {o.gst}</>}</>}
      />
      <table>
        <thead><tr><th>Packages</th><th>Said to contain</th><th>Actual wt</th><th>Value</th><th>Freight</th><th>Vehicle</th></tr></thead>
        <tbody><tr><td>{o.pcs}</td><td>{o.item}</td><td>{o.wt} kg</td><td>{inr(o.val)}</td><td>{o.pay === 'Credit' ? 'To be billed' : 'Paid'}</td><td>{trip?.veh ?? 'At dispatch'}</td></tr></tbody>
      </table>
      <p className="mt-2 text-[10px]">Goods carried at owner&apos;s risk unless insured. Delivery against GRN at the consignee dock.</p>
      <Sig labels={['Consignor', 'Booking clerk (Delivez)', 'Consignee']} />
    </Doc>
  )
}

function PackDoc({ o }) {
  const n = Math.max(1, o.pcs)
  return (
    <Doc>
      <Head title="Packing list" code={o.awb} sub={`${o.id} · ${o.ref} · ${plural(n, 'package')} · ${o.wt} kg · ${o.dims} cm`} />
      <table>
        <thead><tr><th>Package</th><th>SKU</th><th>Description</th><th>Qty</th></tr></thead>
        <tbody>
          {o.items.map((i) => (
            <tr key={i.sku}>
              <td>{n > 1 ? `${o.awb}-001 … -${String(n).padStart(3, '0')}` : o.awb}</td>
              <td>{i.sku}</td>
              <td>{i.n}{i.sr && ` · ${i.sr}`}</td>
              <td>{i.q}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Sig labels={['Packed by (WMS)', 'Checked by', 'Received by']} />
    </Doc>
  )
}

export default function LabelsDocuments() {
  const { orders, drs } = useNetwork()
  const [params, setParams] = useSearchParams()
  const t = DOCS[params.get('doc')] ? params.get('doc') : 'label'
  const list = DOCS[t][1](orders, drs)
  const wanted = (params.get('id') ?? '').split(',').filter(Boolean)
  // A requested record is found even outside the header scope, as long as it has this document.
  const all = DOCS[t][1](NETWORK.orders, NETWORK.drs)
  const find = (id) => all.find((x) => x.id === id || (x.awb && x.awb === id))
  const recs = wanted.length ? wanted.map(find).filter(Boolean) : list.length ? [list[list.length - 1]] : []
  const missing = wanted.filter((id) => !find(id))
  const rec = recs[0]
  const outside = recs.filter((x) => !list.includes(x))
  const setDoc = (doc, id = '') => setParams(id ? { doc, id } : { doc })

  const one = (r) => {
    if (t === 'label') {
      const n = Math.max(1, r.pcs)
      const shown = Math.min(n, 6)
      return (
        <div key={r.id} className="contents">
          {Array.from({ length: shown }, (_, i) => <Label key={i} o={r} i={i + 1} n={n} />)}
          {n > shown && <p className="w-full text-center text-[13.5px] text-muted">{r.awb}: +{n - shown} more piece labels print with the same layout.</p>}
        </div>
      )
    }
    if (t === 'awb') return <div key={r.id} className="contents"><AwbDoc o={r} copy="Shipper copy" /><AwbDoc o={r} copy="Delivez POD copy" /></div>
    if (t === 'pod') return <PodDoc key={r.id} o={r} />
    if (t === 'ewb') return <EwbDoc key={r.id} o={r} />
    if (t === 'lr') return <LrDoc key={r.id} o={r} />
    if (t === 'pack') return <PackDoc key={r.id} o={r} />
    return <DrsDoc key={r.id} d={r} />
  }
  const preview = recs.length ? recs.map(one) : <Empty>{wanted.length ? 'Pick a record from the list to preview it' : 'No records for this document yet'}</Empty>

  return (
    <>
      <PageHead title="Labels & documents" sub="Shipping labels, AWBs, e-way bills, lorry receipts, packing lists, PODs and run sheets, generated from live shipment data with Code 128 barcodes." />
      <div className="mb-3.5 flex flex-wrap items-end gap-2">
        <label className="flex flex-[1_1_200px] flex-col gap-1 text-[13.5px] text-muted">
          Document
          <select className={inputCls} value={t} onChange={(e) => setDoc(e.target.value)}>
            {Object.entries(DOCS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}
          </select>
        </label>
        <label className="flex flex-[1_1_260px] flex-col gap-1 text-[13.5px] text-muted">
          Record
          <select className={inputCls} value={recs.length > 1 ? '__many' : rec?.id ?? ''} onChange={(e) => setDoc(t, e.target.value)}>
            {recs.length > 1 && <option value="__many" disabled>{plural(recs.length, 'shipment')} selected</option>}
            {rec && recs.length === 1 && !list.includes(rec) && <option value={rec.id}>{DOCS[t][2](rec)} (outside scope)</option>}
            {list.slice().reverse().map((x) => <option key={x.id} value={x.id}>{DOCS[t][2](x)}</option>)}
          </select>
        </label>
        <Button variant="primary" disabled={!rec} onClick={() => window.print()}>Print</Button>
      </div>
      <p className="-mt-1 mb-3 text-[13.5px] text-muted">Print opens your browser dialog. Labels are sized 4 × 6 inches.</p>
      {outside.length > 0 && <p className="mb-3 text-[13.5px] font-semibold text-accent">{outside.map((x) => x.awb || x.id).join(', ')} {outside.length === 1 ? 'is' : 'are'} outside the current header scope, shown because it was opened directly.</p>}
      {missing.length > 0 && <p className="mb-3 text-[13.5px] font-semibold text-accent">No {DOCS[t][0].toLowerCase()} for {missing.join(', ')}.</p>}
      <div className="overflow-x-auto rounded-lg bg-panel-2 p-[18px]">
        <div id="print-area" className="flex flex-wrap justify-center gap-[18px]">{preview}</div>
      </div>
    </>
  )
}
