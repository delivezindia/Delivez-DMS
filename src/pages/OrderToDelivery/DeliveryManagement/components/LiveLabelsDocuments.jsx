// Labels & documents on live data (api mode, read-only): the same 8 documents, wording and print layout as the
// reference; records and their fields come from the server (Backend src/dms/services/documents.js). Phones arrive
// masked. ?doc=label&id=A,B,C (or ?doc=labels) prints the selected shipments as one batch of labels (up to 12).
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { deliveryApi } from '@/services/dmsApi.js'
import { Barcode, Button, Card, Empty, LinkBtn, Modal, PageHead, inputCls, useToast } from '@/components/ui'
import { fD, fT, inr, plural } from '@/utils/format.js'
import { Doc, Flags, Head, Lbl, Sig, Small, Two } from './docParts.jsx'

const DOCS = {
  label: 'Shipping label 4×6',
  awb: 'AWB consignment note',
  mf: 'Handover manifest',
  trip: 'Line-haul trip sheet',
  drs: 'Delivery run sheet',
  pod: 'Proof of delivery',
  rev: 'Reverse pickup label',
  sto: 'Stock transfer challan',
}
const SVC = { 'Same day': 'SAME DAY', Express: 'EXPRESS', Standard: 'STANDARD', 'Scheduled slot': 'SLOT', 'Pickup point': 'PICKUP PT', 'Open box': 'OPEN BOX', Appointment: 'B2B APPT', 'Dock delivery': 'B2B DOCK' }
const MAX_BATCH = 12
const t2 = (v) => (v ? fT(v) : '—')
const kg1 = (v) => (Math.round(Number(v || 0) * 10) / 10).toFixed(1)
const svcTag = (o) => SVC[o.service] || String(o.service || 'Standard').toUpperCase()
const isCod = (o) => o.payment === 'COD' && o.cod > 0
// the delivery station's sort code: city · station code · bay from the PIN (the reference layout)
const sortCode = (o) => [o.stationCity || o.city, o.stationCode || o.station, `B${String((Number(String(o.pincode || '').slice(-2)) % 12) + 1).padStart(2, '0')}`].filter(Boolean).join(' · ')
const pieceCount = (o) => Math.max(1, o.pieces?.length || 1)
const pieceCode = (o, i) => o.pieces?.[i - 1]?.code || (pieceCount(o) > 1 ? `${o.awb}-${String(i).padStart(3, '0')}` : o.awb)
const pieceKg = (o, i) => o.pieces?.[i - 1]?.weightKg || (o.weights?.chargeable || 0) / pieceCount(o)
const flagsOf = (o) => ['OTP', o.slot, o.ewb && 'E-WAY BILL'].filter(Boolean)

// ZPL for a Zebra 4×6 thermal printer at 203 dpi.
function zpl(o, i = 1, n = pieceCount(o)) {
  const c = pieceCode(o, i)
  const a = (s) => String(s ?? '').replace(/[\^~]/g, ' ')
  return `^XA^CI28^PW812^LL1218
^FO30,30^A0N,56,56^FDDELIVEZ^FS^FO520,30^GB262,60,60^FS^FO535,40^A0N,44,44^FR^FD${a(svcTag(o))}^FS
^FO30,110^GB752,0,4^FS^FO30,130^A0N,30,30^FD${isCod(o) ? `COD ${o.cod}` : a(String(o.payment || 'Prepaid').toUpperCase())}^FS
^FO200,130^BY3^BCN,150,N,N,N^FD${c}^FS^FO200,290^A0N,32,32^FD${c}^FS
^FO30,340^GB752,0,4^FS^FO30,360^A0N,26,26^FDDELIVER TO^FS^FO30,395^A0N,40,40^FD${a(o.consignee)}^FS
^FO30,445^A0N,30,30^FB560,3,4,L^FD${a(o.address)}^FS^FO30,560^A0N,40,40^FD${a(o.city)} ${a(o.pincode)}^FS^FO30,610^A0N,30,30^FD${a(o.phoneMasked)}^FS
^FO600,370^BQN,2,6^FDLA,DZ|${c}|${a(o.pincode)}|${a(o.stationCode || o.station)}^FS
^FO30,670^GB560,120,120^FS^FO50,700^A0N,70,70^FR^FD${a(sortCode(o).replace(/·/g, '/'))}^FS^FO610,670^GB172,120,4^FS^FO630,690^A0N,60,60^FD${i}/${n}^FS
^FO30,820^A0N,26,26^FDRETURN: ${a(o.returnTo)}^FS^FO30,860^A0N,26,26^FD${a(flagsOf(o).filter((f) => f === 'OTP').join('  '))}^FS
^FO30,920^A0N,24,24^FDORDER ${a(o.orderId)}  ${a(o.invoice || o.lr)}^FS^FO30,960^BY2^BCN,80,N,N,N^FD${a(o.orderId)}^FS^XZ`
}

function Label({ o, i, n }) {
  const code = pieceCode(o, i)
  const dims = o.pieces?.[i - 1]?.dims || o.pieces?.[0]?.dims
  return (
    <Lbl>
      <div className="flex items-center justify-between">
        <b className="font-display text-[22px] font-extrabold italic">DELIVEZ</b>
        <span className="rounded-[3px] bg-black px-2.5 py-0.5 font-display text-xl font-extrabold text-white">{svcTag(o)}</span>
      </div>
      <div className="grid grid-cols-[88px_1fr] items-center gap-2">
        <div className={`border-2 border-black p-1 text-center text-[11px] font-bold ${isCod(o) ? 'bg-black text-white' : ''}`}>
          {isCod(o) ? 'COLLECT COD' : o.payment === 'Credit' ? 'B2B' : 'PREPAID'}
          <br />
          <b className="font-display text-[17px]">{isCod(o) ? inr(o.cod) : o.payment === 'Credit' ? 'CREDIT' : 'NO CASH'}</b>
        </div>
        <div>
          {code && <Barcode value={code} height={64} />}
          <div className="text-center font-mono text-[13px] font-bold">{code}</div>
        </div>
      </div>
      <div className="flex-1">
        <small className="block text-[10px] font-bold uppercase">Deliver to</small>
        <b className="text-[15px]">{o.consignee}</b>
        <div>{o.address}</div>
        <div><b>{o.city} {o.pincode}</b></div>
        <div>{o.phoneMasked}</div>
        {o.gst && <div>GSTIN {o.gst}</div>}
      </div>
      <div className="grid grid-cols-[1fr_92px] gap-2">
        <div className="flex items-center justify-center whitespace-nowrap bg-black p-2 text-center font-display text-[22px] font-extrabold leading-none text-white">{sortCode(o)}</div>
        <div className="flex flex-col justify-center border-2 border-black text-center">
          <span className="text-[11px]">Piece</span>
          <b className="font-display text-2xl">{i}/{n}</b>
          <span className="text-[11px]">{kg1(pieceKg(o, i))} kg</span>
        </div>
      </div>
      <div className="flex justify-between gap-1.5 text-[11px]">
        <div>
          <small className="block text-[10px] font-bold uppercase">Return to</small>
          {o.returnTo || '—'}
          <br />
          {dims ? `${dims} cm · ` : ''}{n > 1 ? 'carton' : 'parcel'}
        </div>
        <Flags L={flagsOf(o)} />
      </div>
      <div className="grid grid-cols-[1fr_130px] items-center gap-1.5 text-[10.5px]">
        <div>Order {o.orderId}{o.ref ? ` · ${o.ref}` : ''}<br />{[o.invoice || (o.lr && `LR ${o.lr}`), o.created && fD(o.created)].filter(Boolean).join(' · ')}</div>
        {o.orderId && <Barcode value={String(o.orderId)} height={30} />}
      </div>
    </Lbl>
  )
}

function RevLabel({ r }) {
  return (
    <Lbl>
      <div className="flex items-center justify-between">
        <b className="font-display text-[22px] font-extrabold italic">DELIVEZ</b>
        <span className="rounded-[3px] bg-black px-2.5 py-0.5 font-display text-xl font-extrabold text-white">REVERSE · {String(r.type || '').toUpperCase()}</span>
      </div>
      <div className="grid grid-cols-[88px_1fr] items-center gap-2">
        <div className="border-2 border-black p-1 text-center text-[11px] font-bold">PICKUP<br /><b className="font-display text-[17px]">QC REQ.</b></div>
        <div>
          <Barcode value={r.id} height={64} />
          <div className="text-center font-mono text-[13px] font-bold">{r.id}</div>
        </div>
      </div>
      <div className="flex-1">
        <small className="block text-[10px] font-bold uppercase">Pick up from</small>
        <b className="text-[15px]">{r.customer}</b>
        <div>{r.address}</div>
        <div><b>{r.city || r.station?.city} {r.pincode}</b></div>
        <div>{r.phoneMasked}</div>
        <small className="mt-1.5 block text-[10px] font-bold uppercase">Return to</small>
        <b>{r.warehouse || '—'}</b>
        <div>Returns dock</div>
      </div>
      <div className="grid grid-cols-[1fr_92px] gap-2">
        <div className="flex items-center justify-center whitespace-nowrap bg-black p-2 text-center font-display text-[22px] font-extrabold leading-none text-white">{[r.station?.city, r.station?.name].filter(Boolean).join(' · ') || '—'}{r.warehouse ? ` → ${r.warehouse}` : ''}</div>
        <div className="flex flex-col justify-center border-2 border-black text-center">
          <span className="text-[11px]">Request</span>
          <b className="font-display text-base">{r.id}</b>
        </div>
      </div>
      <div className="flex justify-between gap-1.5 text-[11px]">
        <div>
          <small className="block text-[10px] font-bold uppercase">Reason</small>
          {r.reason || '—'}
          <br />
          Original AWB {r.originalAwb || '—'}
        </div>
        <Flags L={['DOORSTEP QC', r.type && r.type !== 'Return' && 'NEW ITEM FIRST'].filter(Boolean)} />
      </div>
      <div className="grid grid-cols-[1fr_130px] items-center gap-1.5 text-[10.5px]">
        <div>{(r.items || []).map((i) => (i.qty > 1 ? `${i.name} × ${i.qty}` : i.name)).join(', ')}</div>
        {r.orderId && <Barcode value={String(r.orderId)} height={30} />}
      </div>
    </Lbl>
  )
}

function AwbDoc({ o, copy }) {
  const w = o.weights || {}
  return (
    <Doc copy={copy}>
      <Head title="Air waybill / consignment note" code={o.awb} sub={`Booked ${t2(o.created)}${o.channel && o.channel !== (o.source || o.business) ? ` · ${o.channel}` : ''} · ${o.source || o.business} order ${o.orderId}`} />
      <Two
        a={<><Small>Consignor</Small><b>Delivez Logistics on behalf of seller</b><br />{o.returnTo || '—'}</>}
        b={<><Small>Consignee</Small><b>{o.consignee}</b><br />{o.address}, {o.city} {o.pincode}<br />{o.phoneMasked}{o.gst && <><br />GSTIN {o.gst}</>}</>}
      />
      <table>
        <thead><tr><th>Service</th><th>Payment</th><th>Pieces</th><th>Actual wt</th><th>Vol. wt</th><th>Chargeable</th><th>Declared value</th></tr></thead>
        <tbody><tr><td>{o.service}</td><td>{o.payment}{isCod(o) && ` ${inr(o.cod)}`}</td><td>{pieceCount(o)}</td><td>{kg1(w.declared || w.packed)} kg</td><td>{kg1(w.volumetric)} kg</td><td>{kg1(Math.max(w.chargeable || 0, w.volumetric || 0, w.declared || 0))} kg</td><td>{o.declaredValue ? inr(o.declaredValue) : '—'}</td></tr></tbody>
      </table>
      <table>
        <thead><tr><th>SKU</th><th>Description</th><th>Qty</th><th>Value</th></tr></thead>
        <tbody>
          {(o.items || []).length
            ? o.items.map((i, k) => <tr key={`${i.sku}-${k}`}><td>{i.sku}</td><td>{i.name}</td><td>{i.qty}</td><td>—</td></tr>)
            : <tr><td colSpan={4}>No item lines on this booking</td></tr>}
        </tbody>
      </table>
      <Two
        a={<><Small>References</Small>{o.invoice ? `Invoice ${o.invoice}` : o.lr ? `LR ${o.lr}` : '—'}{o.ref && <><br />{o.ref}</>}<br />Route {sortCode(o)}</>}
        b={<><Small>Delivery instructions</Small>{[o.slot && `Slot / appointment: ${o.slot}`, 'Deliver only against customer OTP'].filter(Boolean).map((x) => <div key={x}>{x}</div>)}</>}
      />
      <p className="mt-2.5 text-[10px]">Carriage is subject to Delivez standard terms of carriage. Liability limited to declared value or ₹10,000, whichever is lower, unless risk surcharge is paid. Shipper declares contents are not prohibited or dangerous goods.</p>
      <Sig labels={['Shipper signature', 'Picked up by (Delivez)', 'Received in good condition']} />
    </Doc>
  )
}

function MfDoc({ m }) {
  const rows = m.rows || []
  return (
    <Doc>
      <Head title="Handover manifest" code={m.id} sub={`${m.from} → ${m.to}${m.toCity ? `, ${m.toCity}` : ''} · bag seal ${m.seals?.length ? m.seals.join(', ') : '—'} · ${t2(m.at)}${m.trip ? ` · trip ${m.trip}` : ''}`} />
      <table>
        <thead><tr><th>#</th><th>AWB</th><th>Order</th><th>Consignee</th><th>Pincode</th><th>Pcs</th><th>Wt</th><th>Pay</th><th>COD</th></tr></thead>
        <tbody>
          {rows.map((o, i) => <tr key={`${o.orderId}-${i}`}><td>{i + 1}</td><td>{o.awb}</td><td>{o.orderId}</td><td>{o.consignee}</td><td>{o.pincode}</td><td>{o.pcs}</td><td>{o.kg}</td><td>{o.pay}</td><td>{o.cod ? inr(o.cod) : '—'}</td></tr>)}
          <tr><th colSpan={5}>Total {plural(rows.length, 'shipment')}</th><th>{rows.reduce((a, o) => a + o.pcs, 0)}</th><th>{kg1(rows.reduce((a, o) => a + o.kg, 0))}</th><th /><th>{inr(rows.reduce((a, o) => a + o.cod, 0))}</th></tr>
        </tbody>
      </table>
      <Sig labels={['Handed over by (FC)', 'Vehicle / driver', 'Received at destination']} />
    </Doc>
  )
}

function TripDoc({ t }) {
  return (
    <Doc>
      <Head title={`${t.kind} trip sheet`} code={t.id} sub={`${t.from} → ${t.to}${t.vehicle ? ` · ${t.vehicle}${t.vehicleType ? ` (${t.vehicleType})` : ''}` : ''}`} />
      <Two
        a={<><Small>Vehicle & driver</Small>{[t.vehicle, t.vehicleType].filter(Boolean).join(' · ') || '—'}<br />{t.driver || '—'}{t.driverPhone ? ` · ${t.driverPhone}` : ''}<br />Vehicle seal <b>{t.seal || '—'}</b></>}
        b={<><Small>Schedule</Small>ETD {t2(t.etd ?? t.departed)}{t.departed && <><br />Departed {t2(t.departed)}</>}<br />ETA {t2(t.eta)}{t.arrived && <><br />Arrived {t2(t.arrived)} · seal {t.sealOk === false ? 'EXCEPTION' : 'intact'}</>}</>}
      />
      <table>
        <thead><tr><th>Manifest</th><th>Destination</th><th>Bag seal</th><th>Shipments</th><th>Weight</th></tr></thead>
        <tbody>{(t.manifests || []).map((m) => <tr key={m.no}><td>{m.no}</td><td>{m.to}</td><td>{m.seal || '—'}</td><td>{m.shipments}</td><td>{kg1(m.kg)} kg</td></tr>)}</tbody>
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
  const rows = d.rows || []
  return (
    <Doc>
      <Head title="Delivery run sheet" code={d.id} sub={`${d.station} · rider ${d.rider} · ${t2(d.at)}`} />
      <table>
        <thead><tr><th>#</th><th>AWB</th><th>Consignee & address</th><th>Phone</th><th>Service</th><th>COD</th><th>Status / sign</th></tr></thead>
        <tbody>
          {rows.map((o, i) => (
            <tr key={`${o.awb}-${i}`}><td>{i + 1}</td><td>{o.awb}</td><td>{o.consignee}<br />{o.address} {o.pincode}</td><td>{o.phoneMasked}</td><td>{o.service}</td><td>{o.cod ? inr(o.cod) : '—'}</td><td>{o.status}</td></tr>
          ))}
        </tbody>
      </table>
      <p><b>COD to collect: {inr(rows.reduce((a, o) => a + o.cod, 0))}</b> · {plural(rows.length, 'shipment')}</p>
      <Sig labels={['Issued by station', 'Rider', 'Cash received by']} />
    </Doc>
  )
}

function PodDoc({ o }) {
  const p = o.pod
  const verify = p.otp === 'verified' ? 'Customer OTP matched' : p.otp === 'not_available' ? 'No OTP on this order' : p.otp ? `OTP ${p.otp.replace(/_/g, ' ')}` : 'OTP not recorded'
  return (
    <Doc>
      <Head title="Proof of delivery" code={o.awb} sub={`${o.orderId} · ${o.station}${o.stationCity ? `, ${o.stationCity}` : ''}`} />
      <dl className="grid grid-cols-[130px_1fr] gap-x-2.5 gap-y-1">
        {[
          ['Delivered on', t2(p.t)],
          ['Consignee', `${o.consignee}, ${o.address}, ${o.city} ${o.pincode}`],
          ['Received by', `${p.receivedBy || o.consignee} (${p.relation || 'Self'})`],
          ['Verification', `${verify}${p.idProof ? ` · ID ${p.idProof}` : ''}${p.photo ? ' · photo on file' : ''}`],
          ['Payment', isCod(o) ? `${inr(p.collected?.amount ?? o.cod)} collected by ${p.collected?.mode || '—'}` : o.payment],
          ['Rider / DRS', `${p.rider || 'Station counter'} ${p.runNo || ''}`.trim()],
          ['Pieces', `${pieceCount(o)} · ${kg1(o.weights?.chargeable)} kg`],
        ].map(([k, v]) => (
          <div key={k} className="contents"><dt className="text-[#555]">{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      <Sig labels={['Receiver signature', 'Rider', 'Station']} />
    </Doc>
  )
}

function StoDoc({ s }) {
  const lines = s.lines || []
  const value = s.value || lines.reduce((a, l) => a + l.value, 0)
  return (
    <Doc>
      <Head title="Delivery challan · stock transfer" code={s.id} sub={`Not a sale: inter-warehouse stock transfer · ${s.id}${s.lr ? ` · AWB ${s.lr}` : ''}`} />
      <Two
        a={<><Small>Consignor (dispatch FC)</Small><b>{s.from?.name}</b><br />{s.from?.city || '—'}{s.from?.gst && <><br />GSTIN {s.from.gst}</>}</>}
        b={<><Small>Consignee (receiving FC)</Small><b>{s.to?.name}</b><br />{s.to?.city || '—'}{s.to?.gst && <><br />GSTIN {s.to.gst}</>}</>}
      />
      <table>
        <thead><tr><th>SKU</th><th>Description</th><th>Qty sent</th><th>Rate</th><th>Value</th><th>Qty received</th><th>Damaged</th></tr></thead>
        <tbody>
          {lines.map((l, k) => <tr key={`${l.sku}-${k}`}><td>{l.sku}</td><td>{l.sku}</td><td>{l.sent || l.q}</td><td>{inr(l.rate)}</td><td>{inr(l.value)}</td><td>{l.rq ?? ''}</td><td /></tr>)}
          <tr><th colSpan={4}>Total · {lines.reduce((a, l) => a + (l.sent || l.q || 0), 0)} pallets / cartons{s.wt ? ` · ${s.wt} kg` : ''}</th><th>{inr(value)}</th><th /><th /></tr>
        </tbody>
      </table>
      <Two
        a={<><Small>Transport</Small>{[s.vehicle, s.vehicleType].filter(Boolean).join(' · ') || '—'}<br />Driver {s.driver || '—'}</>}
        b={<><Small>Compliance</Small>{s.ewb || (value < 50000 ? 'E-way bill not required (value under ₹50,000)' : 'E-way bill not recorded')}<br />Dispatched {t2(s.dispatchedAt)}{s.short ? <><br />Short received {s.short}</> : null}</>}
      />
      <Sig labels={['Dispatched by', 'Driver', 'Received & GRN by']} />
    </Doc>
  )
}

const HEAD = <PageHead title="Labels & documents" sub="Shipping labels, AWBs, manifests, trip sheets, run sheets, PODs, reverse labels and transfer challans, generated from live shipment data with Code 128 barcodes and QR codes." />

export function LiveLabelsDocuments() {
  const toast = useToast()
  const [zplText, setZplText] = useState('')
  const [params, setParams] = useSearchParams()
  const ids = (params.get('id') ?? '').split(',').map((x) => x.trim()).filter(Boolean)
  // Several shipments (or ?doc=labels) print as one batch of labels.
  const multi = params.get('doc') === 'labels' || (params.get('doc') === 'label' && ids.length > 1)
  const t = DOCS[params.get('doc')] ? params.get('doc') : 'label'
  const want = ids[0] || ''
  const setDoc = (doc, id = '') => setParams(id ? { doc, id } : { doc })

  // the records of the chosen document (newest first)
  const [list, setList] = useState({ doc: '', rows: null, err: '' })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (multi) return undefined
    let live = true
    setList({ doc: t, rows: null, err: '' })
    deliveryApi.documents(t).then((r) => live && setList({ doc: t, rows: r.rows || [], err: '' }), (e) => live && setList({ doc: t, rows: null, err: e.message || 'Could not load' }))
    return () => { live = false }
  }, [t, multi, tick])
  const rows = list.doc === t ? list.rows : null
  const recId = multi ? '' : want || rows?.[0]?.id || ''

  // the record (or batch) itself; an older answer never replaces a newer one
  const [rec, setRec] = useState({ key: '', data: null, err: '' })
  const seq = useRef(0)
  const key = multi ? `labels:${ids.slice(0, MAX_BATCH).join(',')}` : recId ? `${t}:${recId}` : ''
  useEffect(() => {
    const my = ++seq.current
    if (!key) return setRec({ key: '', data: null, err: '' })
    setRec({ key, data: null, err: '' })
    const p = multi
      ? Promise.all(ids.slice(0, MAX_BATCH).map((id) => deliveryApi.document('label', id).catch(() => null))).then((xs) => xs.filter((x) => x && x.awb))
      : deliveryApi.document(t, recId)
    p.then((d) => my === seq.current && setRec({ key, data: d, err: '' }), (e) => my === seq.current && setRec({ key, data: null, err: e.status === 404 ? 'This record is not available in your scope' : e.message || 'Could not load' }))
    return undefined
  }, [key, tick])
  const data = rec.key === key ? rec.data : null
  const batch = multi ? data || [] : []
  const options = rows ? (want && !rows.some((x) => x.id === want || x.awb === want) && data ? [{ id: want, caption: data.awb ? `${data.awb} · ${data.consignee}` : want }, ...rows] : rows) : []
  const selVal = rows?.find((x) => x.awb && x.awb === want)?.id || recId

  const one = (r) => {
    if (t === 'label') {
      const n = pieceCount(r)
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
  const loading = multi ? key && !data && !rec.err : rows === null && !list.err ? true : Boolean(recId && !data && !rec.err)
  const preview = multi ? (batch.length ? batch.map((o) => <Label key={o.id} o={o} i={1} n={pieceCount(o)} />) : null) : data && data.doc === t ? one(data) : null
  const failed = list.err || rec.err

  const print = () => {
    try {
      window.print()
    } catch {
      toast('Printing is blocked here. Open the page in its own tab and press Ctrl or Cmd + P.', true)
    }
  }
  const copyZpl = async () => {
    if (!multi && t === 'rev') return toast('ZPL export is available for forward shipping labels', true)
    const os = multi ? batch : data ? [data] : []
    if (!os.length) return toast('No label to export yet', true)
    let z = ''
    os.forEach((o) => {
      for (let i = 1; i <= pieceCount(o); i++) z += `${zpl(o, i, pieceCount(o))}\n`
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
      {HEAD}
      <div className="mb-3.5 flex flex-wrap items-end gap-2">
        <label className="flex flex-[1_1_200px] flex-col gap-1 text-[13.5px] text-muted">
          Document
          <select className={inputCls} value={multi ? 'labels' : t} onChange={(e) => setDoc(e.target.value)}>
            {Object.entries(DOCS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            {multi && <option value="labels">Selected labels (batch)</option>}
          </select>
        </label>
        {!multi && (
          <label className="flex flex-[1_1_260px] flex-col gap-1 text-[13.5px] text-muted">
            Record
            <select className={inputCls} value={selVal} onChange={(e) => setDoc(t, e.target.value)} disabled={!options.length}>
              {options.map((x) => <option key={x.id} value={x.id}>{x.caption}</option>)}
            </select>
          </label>
        )}
        <Button variant="primary" onClick={print}>Print</Button>
        {(multi || t === 'label' || t === 'rev') && <Button onClick={copyZpl}>Copy ZPL for thermal printer</Button>}
      </div>
      <p className="-mt-1 mb-3 text-[13.5px] text-muted">Print opens your browser dialog; if nothing appears, open this page in its own tab and press Ctrl or Cmd + P. Labels are sized 4 × 6 inches.</p>
      {multi && ids.length > MAX_BATCH && <p className="-mt-1 mb-3 text-[13.5px] text-muted">The first {MAX_BATCH} of {ids.length} selected shipments are shown; print the rest as a second batch.</p>}
      {failed ? (
        <Card><p className="text-[14.5px] text-muted">{failed} <LinkBtn onClick={() => setTick((x) => x + 1)}>Try again</LinkBtn></p></Card>
      ) : (
        <div className="overflow-x-auto rounded-lg bg-panel-2 p-[18px]">
          <div id="print-area" className="flex flex-wrap justify-center gap-[18px]">{preview ?? (loading ? <p className="text-[14.5px] text-muted">Loading…</p> : <Empty>No records for this document yet</Empty>)}</div>
        </div>
      )}
      {zplText && (
        <Modal title="ZPL" onClose={() => setZplText('')}>
          <pre className="whitespace-pre-wrap font-mono text-xs">{zplText}</pre>
        </Modal>
      )}
    </>
  )
}
