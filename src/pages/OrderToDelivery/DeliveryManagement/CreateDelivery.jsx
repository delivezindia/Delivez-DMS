// Create delivery: a 10-step wizard that adapts to the business and service. Orders are validated with the
// same checks as Delivery lifecycle; the AWB follows once WMS (or the merchant) confirms readiness.
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { FULFILMENT_CENTRES as FCS, STATIONS, stationOfPin } from '@/config/scope.js'
import { HUBS, NETWORK, SLA_H, fcCity } from '@/data/network.js'
import { HOOKS, UI_STATE } from '@/data/store.js'
import { Button, Card, Chip, Empty, Field, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, inr, plural } from '@/utils/format.js'
import { day0, ymd } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { capDay, promise, slotsOf } from '@/pages/OrderToDelivery/NetworkPlanning/services/networkPlan.js'
import * as L from './services/lifecycle.js'
import { merchantOf } from './components/deliveryColumns.jsx'

const STEPS = ['Business and service', 'Shipment information', 'Pickup information', 'Delivery information', 'Transport requirements', 'Routing', 'Payment', 'Documentation', 'Verification', 'Review']
const HND = ['Fragile', 'This way up', 'Keep dry', 'Do not stack', 'Temperature controlled', 'Hazardous (DG)', 'High value']
const SKL = ['Open box', 'Doorstep QC', 'B2B dock', 'Cold-chain certified', 'High-value certified', 'Two-person lift']
const EQP = ['Trolley', 'Pallet jack', 'Tail-lift', 'Straps', 'Cold box', 'Tamper-evident bag']
const MER = ['Urban Pantry', 'Saffron Kitchenware', 'Indigo Threads', 'Kaveri Crafts', 'Pixel Gadgets', 'Trailhead Sports']
const B2BC = ['Kaveri Retail · Store 214', 'Nilgiri Electronics', 'Sahyadri Pharma DC', 'Trailhead Sports', 'Banyan Home Store']
// Specialised jobs (cold chain, pharma, secure…) have their own workflows and are booked in Specialized Services.
const BCFG = {
  biz: { n: 'Delivez Biz · B2B', svcs: ['Appointment', 'Dock delivery'], pays: ['Invoice', 'Approved credit'], src: ['EDI / API', 'Account manager', 'Customer portal'], pu: ['Warehouse'], vehs: ['Mini-truck', '8–14 ft truck', '17–32 ft truck'], routes: ['Hub-based', 'Multi-leg', 'Scheduled'], docs: ['Tax invoice', 'E-way bill', 'Lorry receipt', 'Shipping label', 'Packing list'], pod: ['Signature and GRN', 'OTP and signature'], otp: ['OTP to receiving desk'], idv: ['Company ID of receiver'], cust: B2BC },
  exp: { n: 'Delivez Express · E-commerce', svcs: ['Standard', 'Express', 'Same day', 'Scheduled slot', 'Open box', 'Pickup point'], pays: ['Prepaid', 'COD'], src: ['OMS', 'Merchant panel', 'API'], pu: ['Warehouse', 'Merchant'], vehs: ['Two-wheeler', 'Cargo three-wheeler', 'Mini-truck'], routes: ['Hub-based', 'Direct', 'Scheduled'], docs: ['Tax invoice', 'Shipping label', 'E-way bill', 'Packing list'], pod: ['OTP', 'OTP and photo'], otp: ['OTP for COD and value over ₹5,000', 'OTP for every delivery'], idv: ['None', 'Government ID for value over ₹50,000'], cust: MER },
  one: { n: 'Delivez One · D2C courier', svcs: ['Standard', 'Express', 'Same day'], pays: ['Prepaid'], src: ['Delivez One app', 'Website', 'Walk-in counter'], pu: ['Customer address'], vehs: ['Two-wheeler'], routes: ['Hub-based', 'Direct'], docs: ['Shipping label', 'Content declaration', 'E-way bill'], pod: ['OTP'], otp: ['OTP for every delivery'], idv: ['Sender ID (KYC) on booking'], cust: ['Individual sender'] },
  now: { n: 'Delivez Now · hyperlocal', svcs: ['Express 30 min', 'Standard 2 h'], pays: ['Prepaid', 'COD'], src: ['Delivez Now app', 'Partner store'], pu: ['Merchant shop'], vehs: ['Two-wheeler', 'Electric cargo loader'], routes: ['Direct'], docs: ['Shipping label', 'E-way bill'], pod: ['OTP'], otp: ['OTP for every delivery'], idv: ['None'], cust: ['Urban Pantry', 'Saffron Kitchenware', 'Apollo Pharmacy · Koramangala', 'Indigo Threads'] },
  ful: { n: 'Delivez Fulfilment · stock transfer', svcs: ['Standard', 'Express'], pays: ['Internal transfer'], src: ['WMS'], pu: ['Warehouse'], vehs: ['Mini-truck', '8–14 ft truck', '17–32 ft truck'], routes: ['Hub-based', 'Scheduled', 'Multi-leg'], docs: ['Delivery challan', 'E-way bill', 'Lorry receipt'], pod: ['GRN at receiving warehouse'], otp: ['No OTP · seal check'], idv: ['Warehouse staff ID'], cust: ['Delivez inventory'] },
}
const NOW_H = { 'Express 30 min': 0.5, 'Standard 2 h': 2 }
const VCAPC = { 'Two-wheeler': 20, 'Cargo three-wheeler': 600, 'Electric cargo loader': 500, 'Mini-truck': 1200, '8–14 ft truck': 3000, '17–32 ft truck': 9000 }
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/
const localDT = (t) => new Date(t - new Date().getTimezoneOffset() * 60e3).toISOString().slice(0, 16)
const lockFrom = (o) => (o.src === 'WMS' ? 'From WMS' : 'From OMS')

function fresh(biz = 'exp') {
  const c = BCFG[biz]
  return {
    step: 0, tried: [], biz, svc: c.svcs[0], cust: c.cust[0], bsrc: c.src[0], pri: 'Normal', imp: '', lock: {},
    pkgs: [{ l: 30, w: 20, h: 15, wt: 1.2, q: 1 }], contents: '', val: 2499, hnd: [],
    puType: c.pu[0], puFc: 'BLR-FC1', puMer: MER[0], puAddr: '', puPin: '', puName: '', puPh: '', puReady: localDT(Date.now() + 2 * 3600e3),
    dName: '', dPh: '', dAddr: '', dPin: '560034', dWin: '', toFc: 'HYD-FC1',
    veh: c.vehs[0], equip: [], skills: [], route: c.routes[0], sched: ymd(day0(1)),
    pay: c.pays[0], cod: 0, terms: 'Net 30', gst: '', inv: '', ewb: '', lr: '', docs: c.docs.slice(0, 2), podM: c.pod[0], otpR: c.otp[0], idv: c.idv[0],
  }
}
const num = (v) => (v === '' || v == null ? NaN : +v)
const wtOf = (w) => w.pkgs.reduce((a, p) => a + (num(p.wt) || 0) * (num(p.q) || 0), 0)
const volOf = (w) => w.pkgs.reduce((a, p) => a + (((num(p.l) || 0) * (num(p.w) || 0) * (num(p.h) || 0)) / 5000) * (num(p.q) || 0), 0)
const pcsOf = (w) => w.pkgs.reduce((a, p) => a + (num(p.q) || 0), 0)
// Origin FC: the chosen warehouse, or for a merchant / customer pickup the FC of the pickup city (BLR hub if none).
const puStn = (w) => (w.puType === 'Warehouse' ? null : stationOfPin(w.puPin))
const fcOf = (w) => {
  if (w.puType === 'Warehouse') return w.puFc
  const k = puStn(w)
  return (k && Object.keys(FCS).find((f) => FCS[f].city === STATIONS[k].city)) || 'BLR-FC1'
}
const optOf = (w) => (w.biz === 'now' ? 'Same day' : w.biz === 'ful' ? 'Express' : w.svc)
const slaHOf = (w) => (w.biz === 'now' ? NOW_H[w.svc] : SLA_H[optOf(w)])
const isB2B = (w) => w.biz === 'biz'
const payOf = (w) => (w.pay === 'COD' ? 'COD' : isB2B(w) ? 'Credit' : 'Prepaid')
const schedEnd = (w) => new Date(`${w.sched}T21:00`).getTime()
const draftOf = (w, stn) => ({
  ch: isB2B(w) ? 'B2B' : w.biz === 'one' ? 'D2C' : 'E-commerce', opt: optOf(w), fc: fcOf(w), stn, pin: w.dPin, cust: w.dName.trim(), phone: w.dPh, addr: w.dAddr,
  pay: payOf(w), cod: +w.cod || 0, gst: w.gst, ob: w.svc === 'Open box' || w.skills.includes('Open box'), qc: w.skills.includes('Doorstep QC'), created: Date.now(),
})

function errorsOf(w, i) {
  const E = []
  const stn = stationOfPin(w.dPin)
  if (i === 0 && !w.cust) E.push('Choose a customer')
  if (i === 1) {
    if (!w.pkgs.length) E.push('Add at least one package')
    w.pkgs.forEach((p, k) => {
      if (!(num(p.wt) > 0) || !(num(p.l) > 0) || !(num(p.w) > 0) || !(num(p.h) > 0)) E.push(`Package ${k + 1}: dimensions and weight needed`)
      if (!Number.isInteger(num(p.q)) || num(p.q) < 1) E.push(`Package ${k + 1}: quantity must be a whole number of 1 or more`)
    })
    if (!w.contents.trim()) E.push('Describe the contents')
    if (!(num(w.val) > 0)) E.push('Enter the declared value')
    if (w.hnd.includes('Hazardous (DG)') && !isB2B(w)) E.push('Dangerous goods only through Delivez Biz')
  }
  if (i === 2) {
    if (w.puType !== 'Warehouse') {
      if (!w.puAddr.trim() || !w.puName.trim() || !L.phoneOk(w.puPh)) E.push('Pickup address, contact name and a valid phone are needed')
      if (!puStn(w)) E.push(w.puPin ? `Pickup PIN ${w.puPin} is not served by any station` : 'Enter the pickup PIN code')
    }
    if (!w.puReady) E.push('Set a readiness time')
    else if (new Date(w.puReady).getTime() < Date.now() - 10 * 60e3) E.push('Readiness time is in the past')
  }
  if (i === 3) {
    if (w.biz === 'ful') {
      if (w.toFc === w.puFc) E.push('Destination warehouse must differ from origin')
    } else {
      if (!w.dName.trim() || !L.phoneOk(w.dPh) || !w.dAddr.trim()) E.push('Recipient name, a valid phone and address are needed')
      if (!/^\d{6}$/.test(w.dPin)) E.push('PIN code must be 6 digits')
      else if (!stn) E.push(`${w.dPin} is not serviceable`)
      else if (UI_STATE.pinBlk[w.dPin] || UI_STATE.zoneOff[stn]) E.push(`${w.dPin} is suspended`)
      if (w.biz === 'now' && stn && puStn(w) && STATIONS[puStn(w)].city !== STATIONS[stn].city) E.push('Hyperlocal pickup and drop must be in the same city')
      if (stn && w.biz !== 'now') {
        // Same checks as Delivery lifecycle: service against serviceability and promise, lane SLA, address quality.
        const c = L.valChecks(draftOf(w, stn))
        ;[c[0], c[4], c[5]].filter((x) => !x[1]).forEach((x) => E.push(`${x[0]}: ${x[2]}`))
      }
    }
  }
  if (i === 4) {
    const cap = VCAPC[w.veh] || 1000
    if (wtOf(w) > cap) E.push(`${wtOf(w).toFixed(1)} kg is over the ${w.veh.toLowerCase()} limit of ${cap} kg`)
    if (w.hnd.includes('Temperature controlled') && !w.equip.includes('Cold box')) E.push('Temperature-controlled cargo needs a cold box (or book it in Specialized Services › Cold Chain)')
  }
  if (i === 5) {
    if (w.route === 'Direct' && w.biz !== 'ful' && stn && fcCity(fcOf(w)) !== STATIONS[stn].city) E.push('Direct routing only within the same city')
    if (w.route === 'Scheduled') {
      if (!w.sched) E.push('Pick a scheduled date')
      else if (w.sched < ymd(day0(1))) E.push('The scheduled date must be tomorrow or later')
      else if (w.sched > ymd(day0(30))) E.push('Schedule at most 30 days ahead')
    }
  }
  if (i === 6) {
    if (w.pay === 'COD' && !(+w.cod > 0)) E.push('Enter the COD amount')
    if (w.pay === 'COD' && +w.cod > L.COD_MAX) E.push(`COD over ${inr(L.COD_MAX)} is not allowed`)
    if (w.pay === 'COD' && +w.cod > +w.val * 1.1) E.push(`COD ${inr(w.cod)} is more than the declared value ${inr(w.val)}`)
    if (isB2B(w)) {
      if (!GSTIN.test(w.gst.trim().toUpperCase())) E.push('Enter the consignee GSTIN (15 characters)')
      if (HOOKS.creditHold(w.cust)) E.push(`${w.cust} is on credit hold · release it in COD & Finance › Credit management`)
    }
  }
  if (i === 7) {
    if (['Tax invoice', 'Delivery challan'].some((d) => w.docs.includes(d)) && !w.inv.trim()) E.push('Enter the invoice or challan number')
    if (+w.val > 50000 && !w.ewb.trim()) E.push('E-way bill number needed for value over ₹50,000')
    if (w.ewb.trim() && !/^\d{12}$/.test(w.ewb.replace(/\s/g, ''))) E.push('E-way bill number must be 12 digits')
    if (w.docs.includes('Lorry receipt') && !w.lr.trim()) E.push('Enter the lorry receipt number or let DMS generate one')
  }
  if (i === 8 && !w.podM) E.push('Choose a POD method')
  return E
}

function price(w) {
  const ch = Math.max(wtOf(w), volOf(w))
  const base = { biz: 400, exp: 45, one: 60, now: 39, ful: 0 }[w.biz] ?? 45
  const svc = { Express: 40, 'Same day': 75, 'Scheduled slot': 20, 'Open box': 15, Appointment: 150, 'Dock delivery': 200, 'Express 30 min': 60 }[w.biz === 'now' ? w.svc : optOf(w)] || 0
  const kg = (isB2B(w) || w.biz === 'ful' ? 14 : 15) * ch
  const cod = w.pay === 'COD' ? Math.max(30, (+w.cod || 0) * 0.015) : 0
  const hnd = w.hnd.length * 20 + w.equip.length * 50
  return { ch, base, svc, kg, cod, hnd, tot: base + svc + kg + cod + hnd }
}

const Sel = ({ label, value, onChange, options, locked }) => (
  <Field label={<>{label} {locked && <Chip>{locked}</Chip>}</>}>
    <select className={inputCls} value={value} disabled={!!locked} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o}>{o}</option>))}
    </select>
  </Field>
)
const Inp = ({ label, value, onChange, locked, ...rest }) => (
  <Field label={<>{label} {locked && <Chip>{locked}</Chip>}</>}>
    <input className={inputCls} value={value} readOnly={!!locked} onChange={(e) => onChange(e.target.value)} {...rest} />
  </Field>
)
const Chips = ({ all, value, onChange }) => (
  <div className="mb-2.5 flex flex-wrap gap-1.5">
    {all.map((x) => {
      const on = value.includes(x)
      return (
        <button key={x} type="button" onClick={() => onChange(on ? value.filter((y) => y !== x) : [...value, x])} className={`rounded-full border-[1.5px] px-3 py-1 text-sm font-semibold ${on ? 'border-ink bg-brand' : 'border-line bg-white'}`}>
          {on ? '✓ ' : ''}{x}
        </button>
      )
    })}
  </div>
)
const Grid2 = ({ children }) => <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-x-3">{children}</div>

export default function CreateDelivery({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const navigate = useNavigate()
  const [w, setW] = useState(() => fresh())
  const set = (k) => (v) => setW((x) => ({ ...x, [k]: v }))
  const c = BCFG[w.biz]
  const errs = useMemo(() => STEPS.map((_, i) => errorsOf(w, i)), [w])
  const allErr = errs.flatMap((e, i) => e.map((x) => `Step ${i + 1}: ${x}`))
  const stn = stationOfPin(w.dPin)
  const p = price(w)
  const lk = (k) => w.lock[k]

  const omsOrders = orders.filter((o) => o.st === 'NEW' && o.src === 'OMS').slice(-12)
  const wmsOrders = orders.filter((o) => o.st === 'NEW' && o.src === 'WMS' && o.rd >= 3).slice(-12)

  if (readOnly)
    return (
      <>
        <PageHead title="Create delivery" sub="Ten steps that adapt to the business and service." />
        <Empty>
          Your role has read-only access to Delivery Management, so it cannot create deliveries.{' '}
          <Link to="/delivery-management/all-deliveries" className="font-semibold text-info">Open All deliveries</Link>
        </Empty>
      </>
    )

  const doImport = (id) => {
    const o = NETWORK.orders.find((x) => x.id === id)
    if (!o) return
    const biz = o.ch === 'B2B' ? 'biz' : 'exp'
    const base = fresh(biz)
    const from = lockFrom(o)
    const [l, wd, h] = String(o.dims).split('×').map(Number)
    setW({
      ...base, imp: o.id, svc: BCFG[biz].svcs.includes(o.opt) ? o.opt : BCFG[biz].svcs[0], cust: biz === 'biz' ? (B2BC.includes(o.cust) ? o.cust : base.cust) : MER.includes(merchantOf(o)) ? merchantOf(o) : base.cust,
      pkgs: [{ l, w: wd, h, wt: +(o.wt / Math.max(1, o.pcs)).toFixed(1), q: o.pcs }], contents: o.item, val: o.val,
      puType: 'Warehouse', puFc: o.fc, dName: o.cust, dPh: o.phone, dAddr: o.addr, dPin: o.pin, dWin: o.slot,
      pay: o.pay === 'Credit' ? 'Approved credit' : o.pay, cod: o.cod, inv: o.inv, gst: o.gst ?? '', ewb: (o.ewb ?? '').replace(/\D/g, ''),
      lock: { biz: from, dName: from, dPh: from, dAddr: from, dPin: from, pay: from, contents: from, val: from, inv: from, pkgs: o.src === 'WMS' ? 'From WMS' : '' },
    })
  }

  const next = () => {
    setW((x) => ({ ...x, tried: [...new Set([...x.tried, x.step])] }))
    if (errs[w.step].length) return toast(errs[w.step][0], true)
    setW((x) => ({ ...x, step: x.step + 1 }))
  }

  // Booking details that have no column of their own are kept on the order for planning and dispatch.
  const booking = () => ({
    book: {
      biz: w.biz, svc: w.svc, pri: w.pri, src: w.bsrc, cust: w.cust, veh: w.veh, equip: w.equip, skills: w.skills, route: w.route, sched: w.route === 'Scheduled' ? w.sched : '',
      hnd: w.hnd, pod: w.podM, otp: w.otpR, idv: w.idv, terms: ['Invoice', 'Approved credit'].includes(w.pay) ? w.terms : '', docs: w.docs,
      pickup: w.puType === 'Warehouse' ? FCS[w.puFc].name : `${w.puType === 'Customer address' ? w.puName : w.puMer} · ${w.puAddr}, ${w.puPin}`, ready: new Date(w.puReady).getTime(),
    },
  })
  const ewbOf = () => (w.ewb.trim() ? `EWB ${w.ewb.replace(/\D/g, '')}` : undefined)

  const submit = () => {
    if (allErr.length) return toast(allErr[0], true)
    if (w.biz === 'ful') {
      const id = `STO${1 + Math.max(55, ...NETWORK.transfers.map((x) => +String(x.id).replace(/\D/g, '') || 0))}`
      NETWORK.transfers.push({ id, from: w.puFc, to: w.toFc, st: 'Draft', units: pcsOf(w), val: +w.val, t: Date.now(), ewb: ewbOf(), lr: w.lr || undefined })
      toast(`${id} created as a draft stock transfer`)
      return navigate('/hub-operations/stock-transfers')
    }
    const slaAt = w.biz === 'now' ? Date.now() + NOW_H[w.svc] * 3600e3 : w.route === 'Scheduled' ? schedEnd(w) : undefined
    let o = w.imp && NETWORK.orders.find((x) => x.id === w.imp)
    if (o) {
      // Imported: fields owned by OMS / WMS are locked; everything else the user set is applied.
      const patch = { opt: optOf(w), slot: w.dWin, ob: w.svc === 'Open box' || w.skills.includes('Open box') ? 'Yes' : o.ob ? 'Yes' : 'No' }
      if (isB2B(w) && w.gst) patch.gst = w.gst.trim().toUpperCase()
      L.editFields(o, patch, 'Create delivery')
      if (o.opt !== optOf(w) || slaAt) o.sla = slaAt ?? o.created + (SLA_H[o.opt] ?? 72) * 3600e3
      if (ewbOf()) o.ewb = ewbOf()
      if (w.lr) o.lr = w.lr
      if (w.skills.includes('Doorstep QC')) o.qc = true
      Object.assign(o, booking())
      L.log(o, 'Delivez DMS', `Delivery details completed: ${w.veh} · ${w.route} · ${w.podM}`)
      if (!o.vld) L.validate(o)
    } else {
      o = L.createOrder({
        name: w.dName.trim(), phone: w.dPh.trim(), addr: w.dAddr.trim(), pin: w.dPin, fc: fcOf(w), rdm: w.puType === 'Warehouse' ? 'WMS' : 'Merchant',
        ch: isB2B(w) ? 'B2B' : w.biz === 'one' ? 'D2C' : 'E-commerce', src: 'OMS',
        opt: optOf(w), pay: payOf(w), gst: isB2B(w) ? w.gst.trim().toUpperCase() : '', sla: slaAt,
        cod: +w.cod, val: +w.val, wt: wtOf(w), pcs: pcsOf(w), item: w.contents.trim(), inv: w.inv.trim(), slot: w.dWin, ob: w.svc === 'Open box' || w.skills.includes('Open box'), qc: w.skills.includes('Doorstep QC'),
        items: [{ sku: 'MANUAL', n: w.contents.trim(), q: pcsOf(w), p: Math.round(+w.val / Math.max(1, pcsOf(w))), sr: '' }], via: 'Create delivery',
        ewb: ewbOf(), lr: w.lr || undefined, extra: booking(),
      })
    }
    const made = L.lcStage(o) === 2 && L.createAwb(o)
    const where = !o.vld ? `validation failed: ${(o.vErr ?? []).join(', ')}` : made ? `AWB ${o.awb} created · label ready` : o.rdm === 'WMS' ? 'validated · the AWB is issued once WMS confirms pick, pack and QC' : 'validated · the AWB is issued once the merchant pickup reaches the FC'
    toast(`${o.id} ${where}`, !o.vld)
    navigate(`/delivery-management/all-deliveries/${o.id}`)
  }

  const timeOpts = isB2B(w) ? [['', 'Any time'], '10:30 dock slot', '14:00 dock slot'] : [['', 'Any time'], ...(stn ? slotsOf(stn) : slotsOf('BLR-KRM'))]
  const promised = (() => {
    if (w.biz === 'ful' || !stn) return null
    if (w.biz === 'now') return { end: Date.now() + NOW_H[w.svc] * 3600e3 }
    if (w.route === 'Scheduled' && w.sched) return { end: schedEnd(w) }
    return promise(fcOf(w), stn, optOf(w), Date.now(), w.dPin)
  })()

  const stepBody = [
    <>
      <Grid2>
        <Sel label="Business" value={w.biz} onChange={(v) => setW({ ...fresh(v), step: 0 })} options={Object.entries(BCFG).map(([k, v]) => [k, v.n])} locked={lk('biz')} />
        <Sel label="Service" value={w.svc} onChange={set('svc')} options={c.svcs} />
        <Sel label={isB2B(w) ? 'Account' : 'Customer / merchant'} value={w.cust} onChange={set('cust')} options={c.cust} />
        <Sel label="Booking source" value={w.bsrc} onChange={set('bsrc')} options={c.src} />
        <Sel label="Priority" value={w.pri} onChange={set('pri')} options={['Normal', 'High', 'Critical']} />
      </Grid2>
      {w.biz === 'now' && <p className="text-[13.5px] text-muted">Hyperlocal: picked up from the shop and delivered directly by one rider, no hub.</p>}
      {w.biz === 'ful' && <p className="text-[13.5px] text-muted">Warehouse to warehouse. Creates a stock transfer order.</p>}
      <p className="mt-1 text-[13.5px] text-muted">Cold chain, pharma, high-value secure and other specialised jobs are booked in <Link to="/specialized-services" className="font-semibold text-info">Specialized Services</Link>.</p>
    </>,
    <>
      {lk('pkgs') && <p className="mb-2"><Chip>{lk('pkgs')}</Chip> Packages measured and weighed in WMS.</p>}
      <Table cols={['#', 'L cm', 'W cm', 'H cm', 'Weight kg', 'Qty', 'Volumetric kg#', '']}>
        {w.pkgs.map((pk, k) => {
          const upd = (key) => (e) => setW((x) => ({ ...x, pkgs: x.pkgs.map((y, j) => (j === k ? { ...y, [key]: e.target.value } : y)) }))
          return (
            <tr key={k}>
              <Td>{k + 1}</Td>
              {['l', 'w', 'h', 'wt', 'q'].map((key) => (
                <Td key={key}><input className={`${inputCls} !min-h-9 w-20`} type="number" min={key === 'q' ? 1 : 0} step={key === 'q' ? 1 : 'any'} value={pk[key]} readOnly={!!lk('pkgs')} onChange={upd(key)} /></Td>
              ))}
              <Td num>{((((num(pk.l) || 0) * (num(pk.w) || 0) * (num(pk.h) || 0)) / 5000) * (num(pk.q) || 0)).toFixed(1)}</Td>
              <Td>{w.pkgs.length > 1 && !lk('pkgs') && <button type="button" className="font-semibold text-info" onClick={() => setW((x) => ({ ...x, pkgs: x.pkgs.filter((_, j) => j !== k) }))}>Remove</button>}</Td>
            </tr>
          )
        })}
      </Table>
      {!lk('pkgs') && <Button small className="my-2" onClick={() => setW((x) => ({ ...x, pkgs: [...x.pkgs, { l: 30, w: 20, h: 15, wt: 1, q: 1 }] }))}>Add package</Button>}
      <p className="mb-3 text-[13.5px] text-muted">{plural(pcsOf(w), 'piece')} · actual {wtOf(w).toFixed(1)} kg · volumetric {volOf(w).toFixed(1)} kg · chargeable {p.ch.toFixed(1)} kg</p>
      <Field label={<>Contents {lk('contents') && <Chip>{lk('contents')}</Chip>}</>}>
        <textarea className={`${inputCls} py-2`} placeholder="e.g. 2 × wireless headphones" value={w.contents} readOnly={!!lk('contents')} onChange={(e) => set('contents')(e.target.value)} />
      </Field>
      <Inp label="Declared value (₹)" type="number" min="1" value={w.val} onChange={set('val')} locked={lk('val')} />
      <p className="mb-1 text-[13.5px] text-muted">Handling restrictions</p>
      <Chips all={HND} value={w.hnd} onChange={set('hnd')} />
    </>,
    <Grid2>
      <Sel label="Pickup from" value={w.puType} onChange={set('puType')} options={c.pu} />
      {w.puType === 'Warehouse' ? (
        <Sel label="Warehouse" value={w.puFc} onChange={set('puFc')} options={Object.entries(FCS).map(([k, v]) => [k, v.name])} />
      ) : (
        <>
          {['Merchant', 'Merchant shop'].includes(w.puType) && <Sel label="Merchant" value={w.puMer} onChange={set('puMer')} options={c.cust} />}
          <Inp label="Pickup address" placeholder="Shop or house, street, area" value={w.puAddr} onChange={set('puAddr')} />
          <Inp label="Pickup PIN code" inputMode="numeric" maxLength={6} value={w.puPin} onChange={set('puPin')} />
          <Inp label="Contact name" value={w.puName} onChange={set('puName')} />
          <Inp label="Contact phone" placeholder="+91 …" value={w.puPh} onChange={set('puPh')} />
        </>
      )}
      <Inp label="Ready from" type="datetime-local" min={localDT(Date.now())} value={w.puReady} onChange={set('puReady')} />
      {w.puType !== 'Warehouse' && <p className="col-span-full text-[13.5px] text-muted">{puStn(w) ? `Collected by ${STATIONS[puStn(w)].name}, consolidated at ${FCS[fcOf(w)].name}.` : 'Enter the pickup PIN to find the collecting station.'} The pickup appears in Pickup Management.</p>}
    </Grid2>,
    w.biz === 'ful' ? (
      <Grid2>
        <Sel label="Destination warehouse" value={w.toFc} onChange={set('toFc')} options={Object.entries(FCS).map(([k, v]) => [k, v.name])} />
        <Sel label="Receiving window" value={w.dWin} onChange={set('dWin')} options={[['', 'Any time'], '08:00–12:00', '12:00–16:00', '16:00–20:00']} />
      </Grid2>
    ) : (
      <>
        <Grid2>
          <Inp label="Recipient name" value={w.dName} onChange={set('dName')} locked={lk('dName')} />
          <Inp label="Phone" placeholder="+91 …" value={w.dPh} onChange={set('dPh')} locked={lk('dPh')} />
          <Inp label="Address" placeholder="House no., street, locality" value={w.dAddr} onChange={set('dAddr')} locked={lk('dAddr')} />
          <Inp label="PIN code" inputMode="numeric" maxLength={6} value={w.dPin} onChange={set('dPin')} locked={lk('dPin')} />
          <Sel label="Time window" value={w.dWin} onChange={set('dWin')} options={timeOpts} />
        </Grid2>
        <p className="text-[13.5px] text-muted">{stn ? `${STATIONS[stn].name} · ${(2 + (+w.dPin % 7) * 0.8).toFixed(1)} km from station` : `${w.dPin || 'This PIN'} is not serviceable`}</p>
      </>
    ),
    <>
      <Sel label="Vehicle type" value={w.veh} onChange={set('veh')} options={c.vehs} />
      <p className="-mt-1.5 mb-3 text-[13.5px] text-muted">Capacity {VCAPC[w.veh]} kg · this load {wtOf(w).toFixed(1)} kg</p>
      <p className="mb-1 text-[13.5px] text-muted">Special equipment</p>
      <Chips all={EQP} value={w.equip} onChange={set('equip')} />
      <p className="mb-1 text-[13.5px] text-muted">Crew skills required</p>
      <Chips all={SKL} value={w.skills} onChange={set('skills')} />
    </>,
    <>
      <Grid2>
        <Sel label="Routing" value={w.route} onChange={set('route')} options={c.routes} />
        {w.route === 'Scheduled' && <Inp label="Scheduled date" type="date" min={ymd(day0(1))} max={ymd(day0(30))} value={w.sched} onChange={set('sched')} />}
      </Grid2>
      <p className="text-[13.5px] text-muted">
        Path: {w.biz === 'ful' ? `${FCS[w.puFc].name} → ${FCS[w.toFc].name}` : w.biz === 'now' ? 'Shop → customer, one rider' : stn ? L.legs({ fc: fcOf(w), stn }).map((x) => x[2]).join(' → ') : '—'}
      </p>
    </>,
    <Grid2>
      <Sel label="Payment" value={w.pay} onChange={set('pay')} options={c.pays} locked={lk('pay')} />
      {w.pay === 'COD' && <Inp label="COD amount (₹)" type="number" min="1" value={w.cod} onChange={set('cod')} locked={lk('pay')} />}
      {['Invoice', 'Approved credit'].includes(w.pay) && <Sel label="Credit terms" value={w.terms} onChange={set('terms')} options={['Net 15', 'Net 30', 'Net 45']} />}
      {isB2B(w) && <Inp label="Consignee GSTIN" placeholder="29AABCK1234F1Z5" value={w.gst} onChange={(v) => set('gst')(v.toUpperCase())} />}
      {w.pay === 'Approved credit' && (
        <p className="col-span-full text-[13.5px] text-muted">
          {HOOKS.creditHold(w.cust) ? <b className="text-accent">{w.cust} is on credit hold.</b> : `${w.cust}: no credit hold.`} Limits are managed in COD & Finance › Credit management.
        </p>
      )}
    </Grid2>,
    <>
      <p className="mb-1 text-[13.5px] text-muted">Documents</p>
      <Chips all={c.docs} value={w.docs} onChange={set('docs')} />
      <Grid2>
        <Inp label="Invoice / challan number" placeholder="INV/26-27/…" value={w.inv} onChange={set('inv')} locked={lk('inv')} />
        <Inp label="E-way bill number" placeholder="12 digits, needed over ₹50,000" inputMode="numeric" value={w.ewb} onChange={set('ewb')} />
        {w.docs.includes('Lorry receipt') && (
          <div>
            <Inp label="Lorry receipt" placeholder="Leave blank to generate" value={w.lr} onChange={set('lr')} />
            <button type="button" className="-mt-1.5 mb-2 font-semibold text-info" disabled={!!w.lr} onClick={() => set('lr')(`LR/${fcOf(w).split('-')[0]}/${++UI_STATE.seq.lr}`)}>Generate LR number</button>
          </div>
        )}
      </Grid2>
      <p className="text-[13.5px] text-muted">The shipping label and AWB are generated once the shipment is validated and ready (WMS pick, pack and QC).</p>
    </>,
    <Grid2>
      <Sel label="POD method" value={w.podM} onChange={set('podM')} options={c.pod} />
      <Sel label="OTP rule" value={w.otpR} onChange={set('otpR')} options={c.otp} />
      <Sel label="Identity verification" value={w.idv} onChange={set('idv')} options={c.idv} />
    </Grid2>,
    (() => {
      const cap = stn ? capDay(stn, day0()) : null
      return (
        <>
          <Table cols={['Check', 'Result']}>
            <tr><Td>Serviceability</Td><Td>{w.biz === 'ful' ? 'Warehouse to warehouse' : stn ? `Serviceable · ${STATIONS[stn].name}` : 'Not serviceable'}</Td></tr>
            <tr><Td>Capacity</Td><Td>{cap ? `${STATIONS[stn].name} today ${cap.u}% (${cap.dem} of ${cap.lim})${cap.u > 100 ? ' · over capacity, the promise moves a day' : ''}` : '—'}</Td></tr>
            <tr><Td>Pricing reference</Td><Td><b>{inr(p.tot)}</b> <small className="text-muted">· base {inr(p.base)} · service {inr(p.svc)} · weight {inr(p.kg)} ({p.ch.toFixed(1)} kg) · COD {inr(p.cod)} · handling {inr(p.hnd)}</small></Td></tr>
            <tr>
              <Td>Delivery promise</Td>
              <Td>
                {w.biz === 'ful' ? 'Per transfer schedule' : !promised ? '—' : promised.no ? <span className="text-accent">{promised.no}</span> : `${fT(promised.end)}${promised.win ? ` · ${promised.win}` : ''}`}
                {stn && w.biz !== 'ful' && w.biz !== 'now' && ` · via ${HUBS[STATIONS[stn].city].name}`}
                {slaHOf(w) && <small className="block text-muted">{w.biz === 'now' ? `${NOW_H[w.svc] * 60} min hyperlocal` : `${slaHOf(w)} h service level`}{w.route === 'Scheduled' ? ` · scheduled for ${w.sched}` : ''}</small>}
              </Td>
            </tr>
            <tr><Td>Validation</Td><Td>{allErr.length ? <span className="text-accent">{plural(allErr.length, 'issue')}: {allErr.join(' · ')}</span> : <span className="font-semibold text-ok">All checks passed</span>}</Td></tr>
          </Table>
          <Button variant="primary" className="mt-3" disabled={allErr.length > 0} onClick={submit}>
            {w.imp ? 'Complete delivery' : w.biz === 'ful' ? 'Create stock transfer' : 'Create delivery'}
          </Button>
        </>
      )
    })(),
  ]
  const showErr = w.tried.includes(w.step) || w.step < Math.max(-1, ...w.tried)

  return (
    <>
      <PageHead
        title="Create delivery"
        sub="Ten steps that adapt to the business and service. Import an OMS order or a WMS-packed shipment to fill fields automatically."
        actions={<Button onClick={() => setW(fresh(w.imp ? 'exp' : w.biz))}>Start over</Button>}
      />
      <Card title="Import">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-3">
          <Field label="OMS order">
            <select className={inputCls} value={w.imp && omsOrders.some((o) => o.id === w.imp) ? w.imp : ''} onChange={(e) => doImport(e.target.value)}>
              <option value="">{omsOrders.length ? 'Choose an order…' : 'No open OMS orders in this scope'}</option>
              {omsOrders.map((o) => <option key={o.id} value={o.id}>{o.id} · {o.cust} · {o.opt}</option>)}
            </select>
          </Field>
          <Field label="WMS packed shipment">
            <select className={inputCls} value={w.imp && wmsOrders.some((o) => o.id === w.imp) ? w.imp : ''} onChange={(e) => doImport(e.target.value)}>
              <option value="">{wmsOrders.length ? 'Choose a shipment…' : 'No packed WMS shipments in this scope'}</option>
              {wmsOrders.map((o) => <option key={o.id} value={o.id}>{o.id} · {plural(o.pcs, 'pc')} · {o.wt} kg</option>)}
            </select>
          </Field>
        </div>
        {w.imp && <p className="text-[13.5px] text-muted">Completing {w.imp}. Fields marked “From OMS” or “From WMS” are locked: change them in the source system.</p>}
      </Card>

      <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav className="scroll-thin flex gap-1 overflow-x-auto lg:flex-col">
          {STEPS.map((s, i) => {
            const on = i === w.step
            const passed = i < w.step
            const bad = passed && errs[i].length > 0
            return (
              <button key={s} onClick={() => setW((x) => ({ ...x, step: i, tried: [...new Set([...x.tried, x.step])] }))} className={`flex shrink-0 items-center gap-2.5 rounded-lg border-[1.5px] px-2.5 py-2 text-left ${on ? 'border-ink bg-brand' : 'border-transparent hover:bg-panel-2'}`}>
                <i className={`grid size-[26px] shrink-0 place-items-center rounded-full text-[13px] font-bold not-italic ${on ? 'bg-ink text-brand' : passed && !bad ? 'bg-ink text-white' : 'bg-panel-2'}`}>
                  {passed && !bad ? '✓' : i + 1}
                </i>
                <span className="max-lg:hidden">{s}</span>
                {bad && <em className="ml-auto font-extrabold not-italic text-accent">!</em>}
              </button>
            )
          })}
        </nav>
        <Card title={`${w.step + 1}. ${STEPS[w.step]}`}>
          <p className="-mt-1.5 mb-3 text-[13.5px] text-muted">{c.n} · {w.svc}</p>
          {stepBody[w.step]}
          {showErr && errs[w.step].length > 0 && w.step < 9 && (
            <ul className="mt-2 text-sm font-semibold text-accent">{errs[w.step].map((e) => <li key={e}>{e}</li>)}</ul>
          )}
          <div className="mt-4 flex gap-2">
            <Button disabled={w.step === 0} onClick={() => setW((x) => ({ ...x, step: x.step - 1 }))}>Back</Button>
            {w.step < 9 && <Button variant="primary" onClick={next}>Next</Button>}
          </div>
        </Card>
      </div>
    </>
  )
}
