// Create delivery: a 10-step wizard that adapts to the business and service.
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { FULFILMENT_CENTRES as FCS, STATIONS, stationOfPin } from '@/config/scope.js'
import { HUBS, NETWORK, SLA_H, SLOTS, fcCity } from '@/data/network.js'
import { UI_STATE } from '@/data/store.js'
import { Button, Card, Chip, Field, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import * as L from './services/lifecycle.js'

const STEPS = ['Business and service', 'Shipment information', 'Pickup information', 'Delivery information', 'Transport requirements', 'Routing', 'Payment', 'Documentation', 'Verification', 'Review']
const HND = ['Fragile', 'This way up', 'Keep dry', 'Do not stack', 'Temperature controlled', 'Hazardous (DG)', 'High value']
const SKL = ['Open box', 'Doorstep QC', 'B2B dock', 'Cold-chain certified', 'High-value certified', 'Two-person lift']
const EQP = ['Trolley', 'Pallet jack', 'Tail-lift', 'Straps', 'Cold box', 'Tamper-evident bag']
const MER = ['Urban Pantry', 'Saffron Kitchenware', 'Indigo Threads', 'Kaveri Crafts', 'Pixel Gadgets']
const B2BC = ['Kaveri Retail · Store 214', 'Nilgiri Electronics', 'Sahyadri Pharma DC', 'Trailhead Sports', 'Banyan Home Store']
const BCFG = {
  biz: { n: 'Delivez Biz · B2B', svcs: ['Standard', 'Appointment', 'Dock delivery'], pays: ['Invoice', 'Approved credit'], src: ['EDI / API', 'Account manager', 'Customer portal'], pu: ['Warehouse'], vehs: ['Mini-truck', '8–14 ft truck', '17–32 ft truck'], routes: ['Hub-based', 'Multi-leg', 'Scheduled'], docs: ['Tax invoice', 'E-way bill', 'Lorry receipt', 'Shipping label', 'Packing list'], pod: ['Signature and GRN', 'OTP and signature'], otp: ['OTP to receiving desk'], idv: ['Company ID of receiver'], cust: B2BC },
  exp: { n: 'Delivez Express · E-commerce', svcs: ['Standard', 'Express', 'Same day', 'Scheduled slot', 'Open box', 'Pickup point'], pays: ['Prepaid', 'COD'], src: ['OMS', 'Merchant panel', 'API'], pu: ['Warehouse', 'Merchant'], vehs: ['Two-wheeler', 'Cargo three-wheeler', 'Mini-truck'], routes: ['Hub-based', 'Direct', 'Scheduled'], docs: ['Tax invoice', 'Shipping label', 'E-way bill'], pod: ['OTP', 'OTP and photo'], otp: ['OTP for COD and value over ₹5,000', 'OTP for every delivery'], idv: ['None', 'Government ID for value over ₹50,000'], cust: MER },
  one: { n: 'Delivez One · D2C courier', svcs: ['Standard', 'Express', 'Same day'], pays: ['Prepaid'], src: ['Delivez One app', 'Website', 'Walk-in counter'], pu: ['Customer address'], vehs: ['Two-wheeler'], routes: ['Hub-based', 'Direct'], docs: ['Shipping label', 'Content declaration'], pod: ['OTP'], otp: ['OTP for every delivery'], idv: ['Sender ID (KYC) on booking'], cust: ['Individual sender'] },
  now: { n: 'Delivez Now · hyperlocal', svcs: ['Express 30 min', 'Standard 2 h'], pays: ['Prepaid', 'COD'], src: ['Delivez Now app', 'Partner store'], pu: ['Merchant shop'], vehs: ['Two-wheeler', 'Electric cargo loader'], routes: ['Direct'], docs: ['Shipping label'], pod: ['OTP'], otp: ['OTP for every delivery'], idv: ['None'], cust: ['Urban Pantry', 'Saffron Kitchenware', 'Apollo Pharmacy · Koramangala', 'Indigo Threads'] },
  ful: { n: 'Delivez Fulfilment · stock transfer', svcs: ['Standard', 'Express'], pays: ['Internal transfer'], src: ['WMS'], pu: ['Warehouse'], vehs: ['Mini-truck', '8–14 ft truck', '17–32 ft truck'], routes: ['Hub-based', 'Scheduled', 'Multi-leg'], docs: ['Delivery challan', 'E-way bill', 'Lorry receipt'], pod: ['GRN at receiving warehouse'], otp: ['No OTP · seal check'], idv: ['Warehouse staff ID'], cust: ['Delivez inventory'] },
  spc: { n: 'Delivez Specialised services', svcs: ['Cold Chain', 'Medical & Pharma', 'High-Value Secure', 'IT Asset Delivery', 'Next Flight Out'], pays: ['Invoice', 'Prepaid'], src: ['Account manager', 'Customer portal'], pu: ['Warehouse', 'Customer address'], vehs: ['Two-wheeler', 'Mini-truck', '8–14 ft truck', '17–32 ft truck', 'Refrigerated vehicle', 'Secure van', 'Drone and ground rider'], routes: ['Direct', 'Hub-based', 'Scheduled'], docs: ['Tax invoice', 'Shipping label', 'Service checklist'], pod: ['Service-specific (per workflow)'], otp: ['As per workflow'], idv: ['As per workflow'], cust: ['Apollo Hospitals', 'Infosys IT Assets', 'Tanishq Jewellers'] },
}
const VCAPC = { 'Two-wheeler': 20, 'Cargo three-wheeler': 600, 'Electric cargo loader': 500, 'Mini-truck': 1200, '8–14 ft truck': 3000, '17–32 ft truck': 9000, 'Refrigerated vehicle': 2500, 'Secure van': 1000, 'Drone and ground rider': 5 }
const phOk = (s) => /^\d{10}$/.test(String(s).replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''))
const localDT = (t) => new Date(t - new Date().getTimezoneOffset() * 60e3).toISOString().slice(0, 16)

function fresh(biz = 'exp') {
  const c = BCFG[biz]
  return {
    step: 0, biz, svc: c.svcs[0], cust: c.cust[0], bsrc: c.src[0], pri: 'Normal', imp: '', lock: {},
    pkgs: [{ l: 30, w: 20, h: 15, wt: 1.2, q: 1 }], contents: '', val: 2499, hnd: [],
    puType: c.pu[0], puFc: 'BLR-FC1', puMer: MER[0], puAddr: '', puName: '', puPh: '', puReady: localDT(Date.now() + 2 * 3600e3),
    dName: '', dPh: '', dAddr: '', dPin: '560034', dWin: '', toFc: 'HYD-FC1',
    veh: c.vehs[0], equip: [], skills: [], route: c.routes[0], sched: new Date(Date.now() + 864e5).toISOString().slice(0, 10),
    pay: c.pays[0], cod: 0, terms: 'Net 30', inv: '', ewb: '', lr: '', docs: c.docs.slice(0, 2), podM: c.pod[0], otpR: c.otp[0], idv: c.idv[0],
  }
}
const wtOf = (w) => w.pkgs.reduce((a, p) => a + +p.wt * +p.q, 0)
const volOf = (w) => w.pkgs.reduce((a, p) => a + ((+p.l * +p.w * +p.h) / 5000) * +p.q, 0)
const pcsOf = (w) => w.pkgs.reduce((a, p) => a + +p.q, 0)
const fcOf = (w) => {
  if (w.puType === 'Warehouse') return w.puFc
  const k = stationOfPin(w.dPin)
  return (k && Object.keys(FCS).find((f) => FCS[f].city === STATIONS[k].city)) || 'BLR-FC1'
}
const optOf = (w) => (w.biz === 'now' ? 'Same day' : w.biz === 'spc' || w.biz === 'ful' ? 'Express' : w.svc)

function errorsOf(w, i) {
  const E = []
  if (i === 0 && !w.cust) E.push('Choose a customer')
  if (i === 1) {
    if (!w.pkgs.length) E.push('Add at least one package')
    w.pkgs.forEach((p, k) => {
      if (!(+p.wt > 0) || !(+p.l > 0) || !(+p.w > 0) || !(+p.h > 0)) E.push(`Package ${k + 1}: dimensions and weight needed`)
    })
    if (!w.contents.trim()) E.push('Describe the contents')
    if (w.hnd.includes('Hazardous (DG)') && w.biz !== 'biz') E.push('Dangerous goods only through Delivez Biz')
  }
  if (i === 2) {
    if (w.puType !== 'Warehouse' && (!w.puAddr.trim() || !w.puName.trim() || !phOk(w.puPh))) E.push('Pickup address, contact name and a valid phone are needed')
    if (!w.puReady) E.push('Set a readiness time')
  }
  if (i === 3) {
    if (w.biz === 'ful') {
      if (w.toFc === w.puFc) E.push('Destination warehouse must differ from origin')
    } else {
      if (!w.dName.trim() || !phOk(w.dPh) || !w.dAddr.trim()) E.push('Recipient name, a valid phone and address are needed')
      const k = stationOfPin(w.dPin)
      if (!k) E.push(`${w.dPin} is not serviceable`)
      else if (UI_STATE.pinBlk[w.dPin] || UI_STATE.zoneOff[k]) E.push(`${w.dPin} is suspended`)
      if (w.biz === 'now' && k && !Object.keys(FCS).some((f) => FCS[f].city === STATIONS[k].city)) E.push('Hyperlocal needs a pickup in the same city')
    }
  }
  if (i === 4) {
    const cap = VCAPC[w.veh] || 1000
    if (wtOf(w) > cap) E.push(`${wtOf(w).toFixed(1)} kg is over the ${w.veh.toLowerCase()} limit of ${cap} kg`)
    if (w.hnd.includes('Temperature controlled') && w.veh !== 'Refrigerated vehicle' && !w.equip.includes('Cold box')) E.push('Temperature-controlled cargo needs a refrigerated vehicle or a cold box')
  }
  if (i === 5) {
    if (w.route === 'Direct' && w.biz !== 'ful') {
      const k = stationOfPin(w.dPin)
      if (k && fcCity(fcOf(w)) !== STATIONS[k].city) E.push('Direct routing only within the same city')
    }
    if (w.route === 'Scheduled' && !w.sched) E.push('Pick a scheduled date')
  }
  if (i === 6) {
    if (w.pay === 'COD' && !(+w.cod > 0)) E.push('Enter the COD amount')
    if (w.pay === 'COD' && +w.cod > L.COD_MAX) E.push(`COD over ${inr(L.COD_MAX)} is not allowed`)
  }
  if (i === 7) {
    if (['Tax invoice', 'Delivery challan'].some((d) => w.docs.includes(d)) && !w.inv.trim()) E.push('Enter the invoice or challan number')
    if (+w.val > 50000 && !w.ewb.trim() && w.biz !== 'one' && w.biz !== 'now') E.push('E-way bill number needed for value over ₹50,000')
    if (w.docs.includes('Lorry receipt') && !w.lr.trim()) E.push('Enter the lorry receipt number or let DMS generate one')
  }
  if (i === 8 && !w.podM) E.push('Choose a POD method')
  return E
}

function price(w) {
  const ch = Math.max(wtOf(w), volOf(w))
  const base = { biz: 400, exp: 45, one: 60, now: 39, ful: 0, spc: 900 }[w.biz] || 45
  const svc = { Express: 40, 'Same day': 75, 'Scheduled slot': 20, 'Open box': 15, Appointment: 150, 'Dock delivery': 200 }[optOf(w)] || 0
  const kg = (w.biz === 'biz' || w.biz === 'ful' ? 14 : 15) * ch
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
  const doImport = (id) => {
    const o = NETWORK.orders.find((x) => x.id === id)
    if (!o) return
    const biz = o.ch === 'B2B' ? 'biz' : 'exp'
    const base = fresh(biz)
    const from = o.src === 'OMS' ? 'From OMS' : 'From WMS'
    const [l, wd, h] = o.dims.split('×').map(Number)
    setW({
      ...base, imp: o.id, svc: BCFG[biz].svcs.includes(o.opt) ? o.opt : BCFG[biz].svcs[0], cust: base.cust,
      pkgs: [{ l, w: wd, h, wt: +(o.wt / o.pcs).toFixed(1), q: o.pcs }], contents: o.item, val: o.val,
      puType: 'Warehouse', puFc: o.fc, dName: o.cust, dPh: o.phone, dAddr: o.addr, dPin: o.pin, dWin: o.slot,
      pay: o.pay === 'Credit' ? 'Approved credit' : o.pay, cod: o.cod, inv: o.inv,
      lock: { dName: from, dPh: from, dAddr: from, dPin: from, pay: from, contents: from, pkgs: o.src === 'WMS' ? 'From WMS' : '' },
    })
  }

  const next = () => {
    if (errs[w.step].length) return toast(errs[w.step][0], true)
    setW((x) => ({ ...x, step: x.step + 1 }))
  }

  const submit = () => {
    if (readOnly) return toast('Your role cannot create deliveries', true)
    if (allErr.length) return
    if (w.biz === 'spc') {
      toast(`SVC-${++UI_STATE.seq.ord} created`)
      return navigate('/specialized-services')
    }
    if (w.biz === 'ful') {
      const id = `STO${60 + NETWORK.transfers.length}`
      NETWORK.transfers.push({ id, from: w.puFc, to: w.toFc, st: 'Draft', units: pcsOf(w), val: +w.val, t: Date.now() })
      toast(`${id} created`)
      return navigate('/hub-operations/stock-transfers')
    }
    let o = w.imp && NETWORK.orders.find((x) => x.id === w.imp)
    if (o) {
      o.vld = true
      o.rd = L.RDS[o.rdm].length
      L.log(o, 'Delivez DMS', `Delivery details completed: ${w.veh} · ${w.route} · ${w.podM}`)
    } else {
      o = L.createOrder({
        name: w.dName, phone: w.dPh, addr: w.dAddr, pin: w.dPin, fc: fcOf(w),
        ch: w.biz === 'biz' ? 'B2B' : w.biz === 'one' ? 'D2C' : 'E-commerce',
        opt: SLA_H[optOf(w)] ? optOf(w) : 'Standard', pay: w.pay === 'COD' ? 'COD' : w.biz === 'biz' ? 'Credit' : 'Prepaid',
        cod: +w.cod, val: +w.val, wt: wtOf(w), pcs: pcsOf(w), item: w.contents, inv: w.inv, slot: w.dWin, ob: w.svc === 'Open box',
        items: [{ sku: 'MANUAL', n: w.contents, q: pcsOf(w), p: Math.round(+w.val / Math.max(1, pcsOf(w))), sr: '' }], via: 'Create delivery',
      })
    }
    L.createAwb(o)
    toast(`${o.awb} created`)
    navigate(`/delivery-management/all-deliveries/${o.id}`)
  }

  const stepBody = [
    <>
      <Grid2>
        <Sel label="Business" value={w.biz} onChange={(v) => setW({ ...fresh(v), step: 0 })} options={Object.entries(BCFG).map(([k, v]) => [k, v.n])} locked={w.imp && 'From OMS'} />
        <Sel label="Service" value={w.svc} onChange={set('svc')} options={c.svcs} />
        <Sel label={w.biz === 'biz' ? 'Account' : w.biz === 'spc' ? 'Customer' : 'Customer / merchant'} value={w.cust} onChange={set('cust')} options={c.cust} />
        <Sel label="Booking source" value={w.bsrc} onChange={set('bsrc')} options={c.src} />
        <Sel label="Priority" value={w.pri} onChange={set('pri')} options={['Normal', 'High', 'Critical']} />
      </Grid2>
      {w.biz === 'spc' && <p className="text-[13.5px] text-muted">{w.svc}. Creating this opens a {w.svc} job with its mandatory workflow steps.</p>}
      {w.biz === 'now' && <p className="text-[13.5px] text-muted">Hyperlocal: picked up from the shop and delivered directly by one rider, no hub.</p>}
      {w.biz === 'ful' && <p className="text-[13.5px] text-muted">Warehouse to warehouse. Creates a stock transfer order.</p>}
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
                <Td key={key}><input className={`${inputCls} !min-h-9 w-20`} type="number" min="0" value={pk[key]} readOnly={!!lk('pkgs')} onChange={upd(key)} /></Td>
              ))}
              <Td num>{(((pk.l * pk.w * pk.h) / 5000) * pk.q).toFixed(1)}</Td>
              <Td>{w.pkgs.length > 1 && !lk('pkgs') && <button className="font-semibold text-info" onClick={() => setW((x) => ({ ...x, pkgs: x.pkgs.filter((_, j) => j !== k) }))}>Remove</button>}</Td>
            </tr>
          )
        })}
      </Table>
      {!lk('pkgs') && <Button small className="my-2" onClick={() => setW((x) => ({ ...x, pkgs: [...x.pkgs, { l: 30, w: 20, h: 15, wt: 1, q: 1 }] }))}>Add package</Button>}
      <p className="mb-3 text-[13.5px] text-muted">{pcsOf(w)} pieces · actual {wtOf(w).toFixed(1)} kg · volumetric {volOf(w).toFixed(1)} kg · chargeable {p.ch.toFixed(1)} kg</p>
      <Field label={<>Contents {lk('contents') && <Chip>{lk('contents')}</Chip>}</>}>
        <textarea className={`${inputCls} py-2`} placeholder="e.g. 2 × wireless headphones" value={w.contents} readOnly={!!lk('contents')} onChange={(e) => set('contents')(e.target.value)} />
      </Field>
      <Inp label="Declared value (₹)" type="number" value={w.val} onChange={set('val')} />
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
          <Inp label="Contact name" value={w.puName} onChange={set('puName')} />
          <Inp label="Contact phone" placeholder="+91 …" value={w.puPh} onChange={set('puPh')} />
        </>
      )}
      <Inp label="Ready from" type="datetime-local" value={w.puReady} onChange={set('puReady')} />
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
          <Inp label="Address" value={w.dAddr} onChange={set('dAddr')} locked={lk('dAddr')} />
          <Inp label="PIN code" value={w.dPin} onChange={set('dPin')} locked={lk('dPin')} />
          <Sel label="Time window" value={w.dWin} onChange={set('dWin')} options={w.biz === 'biz' ? [['', 'Any time'], '10:30 dock slot', '14:00 dock slot'] : [['', 'Any time'], ...SLOTS]} />
        </Grid2>
        <p className="text-[13.5px] text-muted">{stn ? `${STATIONS[stn].name} · ${(2 + (+w.dPin % 7) * 0.8).toFixed(1)} km from station` : `${w.dPin} not serviceable`}</p>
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
        {w.route === 'Scheduled' && <Inp label="Scheduled date" type="date" value={w.sched} onChange={set('sched')} />}
      </Grid2>
      <p className="text-[13.5px] text-muted">
        Path: {w.biz === 'ful' ? `${FCS[w.puFc].name} → ${FCS[w.toFc].name}` : stn ? L.legs({ fc: fcOf(w), stn }).map((x) => x[2]).join(' → ') : '—'}
      </p>
    </>,
    <Grid2>
      <Sel label="Payment" value={w.pay} onChange={set('pay')} options={c.pays} locked={lk('pay')} />
      {w.pay === 'COD' && <Inp label="COD amount (₹)" type="number" value={w.cod} onChange={set('cod')} locked={lk('pay')} />}
      {['Invoice', 'Approved credit'].includes(w.pay) && <Sel label="Credit terms" value={w.terms} onChange={set('terms')} options={['Net 15', 'Net 30', 'Net 45']} />}
      {w.pay === 'Approved credit' && <p className="text-[13.5px] text-muted">{w.cust}: limit ₹5,00,000 · outstanding ₹1,82,400</p>}
    </Grid2>,
    <>
      <p className="mb-1 text-[13.5px] text-muted">Documents</p>
      <Chips all={c.docs} value={w.docs} onChange={set('docs')} />
      <Grid2>
        <Inp label="Invoice / challan number" placeholder="INV/26-27/…" value={w.inv} onChange={set('inv')} />
        <Inp label="E-way bill number" placeholder="12 digits, needed over ₹50,000" value={w.ewb} onChange={set('ewb')} />
        {w.docs.includes('Lorry receipt') && (
          <div>
            <Inp label="Lorry receipt" placeholder="Leave blank to generate" value={w.lr} onChange={set('lr')} />
            <button className="-mt-1.5 mb-2 font-semibold text-info" onClick={() => set('lr')(`LR/${w.puFc.split('-')[0]}/${++UI_STATE.seq.lr}`)}>Generate LR number</button>
          </div>
        )}
      </Grid2>
      <p className="text-[13.5px] text-muted">The shipping label and AWB are generated when you create the delivery.</p>
    </>,
    <Grid2>
      <Sel label="POD method" value={w.podM} onChange={set('podM')} options={c.pod} />
      <Sel label="OTP rule" value={w.otpR} onChange={set('otpR')} options={c.otp} />
      <Sel label="Identity verification" value={w.idv} onChange={set('idv')} options={c.idv} />
    </Grid2>,
    (() => {
      const load = stn ? orders.filter((o) => o.stn === stn && ['INB', 'DS', 'OFD'].includes(o.st)).length : 0
      const lim = 60
      const u = Math.round((load / lim) * 100)
      return (
        <>
          <Table cols={['Check', 'Result']}>
            <tr><Td>Serviceability</Td><Td>{w.biz === 'ful' ? 'Warehouse to warehouse' : stn ? `Serviceable · ${STATIONS[stn].name}` : 'Not serviceable'}</Td></tr>
            <tr><Td>Capacity</Td><Td>{stn ? `${STATIONS[stn].name} today ${u}% (${load} of ${lim})${u > 100 ? ' · over capacity, promise moves a day' : ''}` : '—'}</Td></tr>
            <tr><Td>Pricing reference</Td><Td><b>{inr(p.tot)}</b> <small className="text-muted">· base {inr(p.base)} · service {inr(p.svc)} · weight {inr(p.kg)} ({p.ch.toFixed(1)} kg) · COD {inr(p.cod)} · handling {inr(p.hnd)}</small></Td></tr>
            <tr><Td>SLA</Td><Td>{SLA_H[optOf(w)] ? `${SLA_H[optOf(w)]} h · promise ${fT(Date.now() + SLA_H[optOf(w)] * 3600e3)}` : 'Per service workflow'}{stn && w.biz !== 'ful' && ` · via ${HUBS[STATIONS[stn].city].name}`}</Td></tr>
            <tr><Td>Validation</Td><Td>{allErr.length ? <span className="text-accent">{allErr.length} issue{allErr.length === 1 ? '' : 's'}: {allErr.join(' · ')}</span> : <span className="font-semibold text-ok">All checks passed</span>}</Td></tr>
          </Table>
          <Button variant="primary" className="mt-3" disabled={allErr.length > 0 || readOnly} onClick={submit}>
            {w.imp ? 'Complete and create AWB' : w.biz === 'spc' ? 'Create job' : w.biz === 'ful' ? 'Create stock transfer' : 'Create delivery'}
          </Button>
        </>
      )
    })(),
  ]

  return (
    <>
      <PageHead
        title="Create delivery"
        sub="Ten steps that adapt to the business and service. Import an OMS order or a WMS-packed shipment to fill fields automatically."
        actions={<Button onClick={() => setW(fresh())}>Start over</Button>}
      />
      <Card title="Import">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-3">
          <Field label="OMS order">
            <select className={inputCls} value={w.imp && omsOrders.some((o) => o.id === w.imp) ? w.imp : ''} onChange={(e) => doImport(e.target.value)}>
              <option value="">Choose an order…</option>
              {omsOrders.map((o) => <option key={o.id} value={o.id}>{o.id} · {o.cust} · {o.opt}</option>)}
            </select>
          </Field>
          <Field label="WMS packed shipment">
            <select className={inputCls} value={w.imp && wmsOrders.some((o) => o.id === w.imp) ? w.imp : ''} onChange={(e) => doImport(e.target.value)}>
              <option value="">Choose a shipment…</option>
              {wmsOrders.map((o) => <option key={o.id} value={o.id}>{o.id} · {o.pcs} pcs · {o.wt} kg</option>)}
            </select>
          </Field>
        </div>
        {w.imp && <p className="text-[13.5px] text-muted">Completing {w.imp}. Fields marked “From OMS” or “From WMS” are locked: change them in the source system.</p>}
      </Card>

      <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav className="flex gap-1 overflow-x-auto lg:flex-col">
          {STEPS.map((s, i) => {
            const on = i === w.step
            const passed = i < w.step
            const bad = passed && errs[i].length > 0
            return (
              <button key={s} onClick={() => setW((x) => ({ ...x, step: i }))} className={`flex shrink-0 items-center gap-2.5 rounded-[10px] border-[1.5px] px-2.5 py-2 text-left ${on ? 'border-ink bg-brand' : 'border-transparent hover:bg-panel-2'}`}>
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
          {errs[w.step].length > 0 && w.step < 9 && (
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
