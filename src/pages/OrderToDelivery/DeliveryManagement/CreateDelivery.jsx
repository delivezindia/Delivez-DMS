// Create delivery: ten steps that adapt to the business and service. An OMS order or a WMS-packed
// shipment can be imported to fill fields; Create issues the AWB straight away.
import { useState } from 'react'
import { USE_API } from '@/config/env.js'
import { LiveCreateDelivery } from './components/LiveCreate.jsx'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { useNetwork } from '@/hooks/useNetwork.js'
import { FULFILMENT_CENTRES as FCS, STATIONS, stationOfPin } from '@/config/scope.js'
import { HUBS, NETWORK, SKUS, fcCity } from '@/data/network.js'
import { UI_STATE, bump } from '@/data/store.js'
import { MER, merOf } from '@/data/pickups.js'
import { Badge, Button, Card, Field, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD, inr } from '@/utils/format.js'
import { day0, ymd } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { capDay, promise, slotsOf, svc as svcOf } from '@/pages/OrderToDelivery/NetworkPlanning/services/networkPlan.js'
import { route } from '@/pages/OrderToDelivery/RoutingEngine/services/routing.js'
import { newSTO } from '@/pages/OrderToDelivery/HubOperations/services/hubOps.js'
import { SVK, SVSEL, SVX, svCfg, svNew, svPath, svSteps } from '@/pages/BusinessServices/SpecializedServices/services/specialized.js'
import { B2BC, acct, crHold } from '@/pages/FinanceCustomers/CodFinance/services/finance.js'
import * as L from './services/lifecycle.js'
import { addrIQ } from './services/address.js'

const STEPS = ['Business and service', 'Shipment information', 'Pickup information', 'Delivery information', 'Transport requirements', 'Routing', 'Payment', 'Documentation', 'Verification', 'Review']
const HND = ['Fragile', 'This way up', 'Keep dry', 'Do not stack', 'Temperature controlled', 'Hazardous (DG)', 'High value']
const SKL = ['Open box', 'Doorstep QC', 'B2B dock', 'Cold-chain certified', 'High-value certified', 'Two-person lift']
const EQP = ['Trolley', 'Pallet jack', 'Tail-lift', 'Straps', 'Cold box', 'Tamper-evident bag']
const BCFG = {
  biz: { n: 'Delivez Biz · B2B', svcs: ['Standard', 'Appointment', 'Dock delivery'], pays: ['Invoice', 'Approved credit'], src: ['EDI / API', 'Account manager', 'Customer portal'], pu: ['Warehouse'], vehs: ['Mini-truck', '8–14 ft truck', '17–32 ft truck'], routes: ['Hub-based', 'Multi-leg', 'Scheduled'], docs: ['Tax invoice', 'E-way bill', 'Lorry receipt', 'Shipping label', 'Packing list'], pod: ['Signature and GRN', 'OTP and signature'], otp: ['OTP to receiving desk'], idv: ['Company ID of receiver'], cust: () => B2BC },
  exp: { n: 'Delivez Express · E-commerce', svcs: ['Standard', 'Express', 'Same day', 'Scheduled slot', 'Open box', 'Pickup point'], pays: ['Prepaid', 'COD'], src: ['OMS', 'Merchant panel', 'API'], pu: ['Warehouse', 'Merchant'], vehs: ['Two-wheeler', 'Cargo three-wheeler', 'Mini-truck'], routes: ['Hub-based', 'Direct', 'Scheduled'], docs: ['Tax invoice', 'Shipping label', 'E-way bill'], pod: ['OTP', 'OTP and photo'], otp: ['OTP for COD and value over ₹5,000', 'OTP for every delivery'], idv: ['None', 'Government ID for value over ₹50,000'], cust: () => MER },
  one: { n: 'Delivez One · D2C courier', svcs: ['Standard', 'Express', 'Same day'], pays: ['Prepaid'], src: ['Delivez One app', 'Website', 'Walk-in counter'], pu: ['Customer address'], vehs: ['Two-wheeler'], routes: ['Hub-based', 'Direct'], docs: ['Shipping label', 'Content declaration'], pod: ['OTP'], otp: ['OTP for every delivery'], idv: ['Sender ID (KYC) on booking'], cust: () => ['Individual sender'] },
  now: { n: 'Delivez Now · hyperlocal', svcs: ['Express 30 min', 'Standard 2 h'], pays: ['Prepaid', 'COD'], src: ['Delivez Now app', 'Partner store'], pu: ['Merchant shop'], vehs: ['Two-wheeler', 'Electric cargo loader'], routes: ['Direct'], docs: ['Shipping label'], pod: ['OTP'], otp: ['OTP for every delivery'], idv: ['None'], cust: () => ['Urban Pantry', 'Saffron Kitchenware', 'Apollo Pharmacy · Koramangala', 'Indigo Threads'] },
  ful: { n: 'Delivez Fulfilment · stock transfer', svcs: ['Standard', 'Express'], pays: ['Internal transfer'], src: ['WMS'], pu: ['Warehouse'], vehs: ['Mini-truck', '8–14 ft truck', '17–32 ft truck'], routes: ['Hub-based', 'Scheduled', 'Multi-leg'], docs: ['Delivery challan', 'E-way bill', 'Lorry receipt'], pod: ['GRN at receiving warehouse'], otp: ['No OTP · seal check'], idv: ['Warehouse staff ID'], cust: () => ['Delivez inventory'] },
  spc: { n: 'Delivez Specialised services', svcs: SVK.map((k) => SVX[k].n), pays: ['Invoice', 'Prepaid'], src: ['Account manager', 'Customer portal'], pu: ['Warehouse', 'Customer address'], vehs: ['Two-wheeler', 'Mini-truck', '8–14 ft truck', '17–32 ft truck', 'Refrigerated vehicle', 'Secure van', 'Drone and ground rider'], routes: ['Direct', 'Hub-based', 'Scheduled'], docs: ['Tax invoice', 'Shipping label', 'Service checklist'], pod: ['Service-specific (per workflow)'], otp: ['As per workflow'], idv: ['As per workflow'], cust: (k) => SVX[k]?.cust ?? [] },
}
const VCAPC = { 'Two-wheeler': 20, 'Cargo three-wheeler': 600, 'Electric cargo loader': 500, 'Mini-truck': 1200, '8–14 ft truck': 3000, '17–32 ft truck': 9000, 'Refrigerated vehicle': 2500, 'Secure van': 1000, 'Drone and ground rider': 5 }
// Hub Operations stock transfers use their own truck sizes.
const STO_VT = { 'Mini-truck': '17 ft', '8–14 ft truck': '17 ft', '17–32 ft truck': '32 ft MXL' }
const localDT = (t) => new Date(t - new Date().getTimezoneOffset() * 60e3).toISOString().slice(0, 16)
const phOk = (s) => /^\d{10}$/.test(String(s).replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''))

function fresh(biz = 'exp') {
  const c = BCFG[biz]
  return {
    step: 0, biz, svc: c.svcs[0], cust: c.cust(SVK[0])[0] || '', bsrc: c.src[0], pri: 'Normal', imp: '', lock: {},
    pkgs: [{ l: 30, w: 20, h: 15, wt: 1.2, q: 1 }], contents: '', hnd: [],
    puType: c.pu[0], puFc: 'BLR-FC1', puMer: '', puAddr: '', puName: '', puPh: '', puReady: localDT(Date.now() + 2 * 3600e3),
    dName: '', dPh: '', dAddr: '', dPin: '560034', dWin: '', toFc: 'HYD-FC1',
    veh: c.vehs[0], equip: [], skills: [], route: c.routes[0], sched: ymd(day0(1)),
    pay: c.pays[0], cod: 0, val: 2499, terms: 'Net 30', inv: '', ewb: '', lr: '', docs: c.docs.slice(0, 2), podM: c.pod[0], otpR: c.otp[0], idv: c.idv[0],
  }
}
const n0 = (v) => (Number.isFinite(+v) ? +v : 0)
const svxOf = (w) => SVK[Math.max(0, BCFG.spc.svcs.indexOf(w.svc))]
const wtOf = (w) => w.pkgs.reduce((a, p) => a + n0(p.wt) * (n0(p.q) || 1), 0)
const volOf = (w) => w.pkgs.reduce((a, p) => a + ((n0(p.l) * n0(p.w) * n0(p.h)) / 5000) * (n0(p.q) || 1), 0)
const pcsOf = (w) => w.pkgs.reduce((a, p) => a + (n0(p.q) || 1), 0)
const optOf = (w) => (w.biz === 'now' ? 'Same day' : w.biz === 'spc' || w.biz === 'ful' ? 'Express' : w.svc)
// Origin FC: the chosen warehouse, otherwise the FC in the delivery city (Bengaluru if none).
const fcOf = (w) => {
  if (w.puType === 'Warehouse') return w.puFc
  const k = stationOfPin(w.dPin)
  return Object.keys(FCS).find((f) => k && FCS[f].city === STATIONS[k].city) || 'BLR-FC1'
}

function errorsOf(w, i) {
  const E = []
  if (i === 0) {
    if (!w.cust) E.push('Choose a customer')
    if (w.biz === 'biz' && crHold(w.cust)) E.push(`${w.cust} is on credit hold`)
  }
  if (i === 1) {
    if (!w.pkgs.length) E.push('Add at least one package')
    w.pkgs.forEach((p, k) => { if (!(+p.wt > 0) || !(+p.l > 0) || !(+p.w > 0) || !(+p.h > 0)) E.push(`Package ${k + 1}: dimensions and weight needed`) })
    if (!w.contents.trim()) E.push('Describe the contents')
    if (w.hnd.includes('Hazardous (DG)') && w.biz !== 'biz') E.push('Dangerous goods only through Delivez Biz')
  }
  if (i === 2) {
    if (w.puType === 'Warehouse' && !w.puFc) E.push('Choose the warehouse')
    if (w.puType !== 'Warehouse' && (!w.puAddr.trim() || !w.puName.trim() || !phOk(w.puPh))) E.push('Pickup address, contact name and a valid phone are needed')
    if (!w.puReady) E.push('Set a readiness time')
  }
  if (i === 3) {
    if (w.biz === 'ful') {
      if (w.toFc === w.puFc) E.push('Destination warehouse must differ from origin')
    } else {
      if (!w.dName.trim() || !phOk(w.dPh) || !w.dAddr.trim()) E.push('Recipient name, a valid phone and address are needed')
      const r = svcOf(w.dPin)
      if (!r.k) E.push(`${w.dPin} is not serviceable`)
      else if (!r.ok) E.push(`${w.dPin} is suspended`)
      if (w.biz === 'now' && r.k && !Object.values(FCS).some((f) => f.city === STATIONS[r.k].city)) E.push('Hyperlocal needs a pickup in the same city')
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
    if (w.pay === 'Approved credit' && crHold(w.cust)) E.push('Account on credit hold')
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

const From = ({ v }) => (v ? <Badge tone="g">From {v}</Badge> : null)
// A value set by an import that the business's list lacks is still shown as it is, not as the first option.
const Sel = ({ label, value, onChange, options, locked }) => (
  <Field label={<>{label} <From v={locked} /></>}>
    <select className={inputCls} value={value} disabled={!!locked} onChange={(e) => onChange(e.target.value)}>
      {(value && !options.some((o) => (Array.isArray(o) ? o[0] : o) === value) ? [...options, value] : options).map((o) => (Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o}>{o}</option>))}
    </select>
  </Field>
)
const Inp = ({ label, value, onChange, locked, ...rest }) => (
  <Field label={<>{label} <From v={locked} /></>}>
    <input className={inputCls} value={value} readOnly={!!locked} onChange={(e) => onChange(e.target.value)} {...rest} />
  </Field>
)
// Multi-select as checkbox chips.
const Multi = ({ label, all, value, onChange }) => (
  <div className="mb-2.5 flex flex-col gap-1 text-[13.5px] text-muted">
    <span>{label}</span>
    <div className="flex flex-wrap gap-1.5">
      {all.map((x) => (
        <label key={x} className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-line bg-white px-2 py-1 text-sm text-ink">
          <input type="checkbox" className="size-4 accent-ink" checked={value.includes(x)} onChange={(e) => onChange(e.target.checked ? [...value, x] : value.filter((y) => y !== x))} /> {x}
        </label>
      ))}
    </div>
  </div>
)
const Grid2 = ({ children }) => <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-x-3">{children}</div>
const Cap = ({ children }) => <p className="mb-2 text-[13.5px] text-muted">{children}</p>

export default function CreateDelivery(props) {
  return USE_API ? <LiveCreateDelivery {...props} /> : <SampleCreateDelivery {...props} />
}

function SampleCreateDelivery({ readOnly }) {
  const { orders } = useNetwork()
  const { user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [w, setW] = useState(() => fresh())
  const set = (k) => (v) => setW((x) => ({ ...x, [k]: v, ...(k === 'svc' && x.biz === 'spc' ? { cust: BCFG.spc.cust(SVK[Math.max(0, BCFG.spc.svcs.indexOf(v))])[0] } : {}) }))
  const c = BCFG[w.biz]
  const sx = svxOf(w)
  const errs = STEPS.map((_, i) => (i < 9 ? errorsOf(w, i) : []))
  const allErr = errs.slice(0, 9).flatMap((e, i) => e.map((x) => [i, x]))
  const lk = (k) => w.lock[k]

  const omsOrders = orders.filter((o) => o.st === 'NEW' && o.src === 'OMS').slice(-12)
  const wmsOrders = orders.filter((o) => o.st === 'NEW' && o.rdm === 'WMS' && (o.rd || 0) >= 3).slice(-12)

  const doImport = (id, from) => {
    const o = NETWORK.orders.find((x) => x.id === id)
    if (!o) return setW(fresh())
    const biz = o.ch === 'B2B' ? 'biz' : o.ch === 'D2C' ? 'one' : 'exp'
    const base = fresh(biz)
    const dw = +(o.items ?? []).reduce((a, i) => a + i.q * (SKUS.find((s) => s.sku === i.sku)?.w ?? 0), 0).toFixed(1)
    const x = {
      ...base, imp: o.id, svc: BCFG[biz].svcs.includes(o.opt) ? o.opt : BCFG[biz].svcs[0], cust: o.ch === 'B2B' ? o.cust : merOf(o), bsrc: BCFG[biz].src[0],
      contents: (o.items ?? []).map((i) => `${i.q} × ${i.n}`).join(', ') || o.item, val: o.val, dName: o.cust, dPh: o.phone, dAddr: o.addr, dPin: o.pin, dWin: o.slot || '',
      pay: o.pay === 'Credit' ? 'Approved credit' : o.pay, cod: o.cod, inv: o.inv, ewb: o.ewb ? o.ewb.replace('EWB ', '') : '',
      hnd: [o.ob && 'Fragile', o.val > 50000 && 'High value'].filter(Boolean), skills: [o.ob && 'Open box', o.qc && 'Doorstep QC'].filter(Boolean), puType: 'Warehouse', puFc: o.fc,
      lock: Object.fromEntries(['svc', 'cust', 'contents', 'val', 'dName', 'dPh', 'dAddr', 'dPin', 'pay', 'cod', 'inv'].map((k) => [k, 'OMS'])),
    }
    if ((o.rdm === 'WMS' && (o.rd || 0) >= 3) || from === 'WMS') {
      const d = String(o.dims).split('×').map(Number)
      x.pkgs = [{ l: d[0], w: d[1], h: d[2], wt: +(o.wt / Math.max(1, o.pcs)).toFixed(2), q: o.pcs }]
      Object.assign(x.lock, { pkgs: 'WMS', puFc: 'WMS', puReady: 'WMS' })
      x.puReady = localDT(o.rEta || Date.now())
    } else x.pkgs = [{ l: 30, w: 20, h: 15, wt: Math.max(dw, 0.3), q: o.pcs }]
    setW(x)
  }

  const next = () => {
    if (errs[w.step].length) return toast(errs[w.step][0], true)
    setW((x) => ({ ...x, step: Math.min(9, x.step + 1) }))
  }

  const submit = () => {
    if (readOnly) return toast(`${user?.roleLabel ?? 'This role'} cannot create deliveries`, true)
    if (allErr.length) return toast('Fix the issues listed first', true)
    const req = { veh: w.veh, equip: w.equip, skills: w.skills, route: w.route, pod: w.podM, otp: w.otpR, idv: w.idv, pri: w.pri, hnd: w.hnd, src: w.bsrc }
    if (w.biz === 'spc') {
      const j = svNew(sx, Math.random())
      j.t = Date.now()
      j.sla = j.t + svCfg(sx).sla * 3600e3
      j.cust = w.cust || j.cust
      j.to = `${w.dAddr} ${w.dPin}`
      j.req = req
      j.log = [[j.t, `Job created in Create delivery (${w.bsrc}, ${w.pri} priority)`]]
      SVSEL[sx] = j.id
      bump()
      setW(fresh())
      toast(`${j.id} created`)
      return navigate(svPath(sx))
    }
    if (w.biz === 'ful') {
      // Same record as Hub Operations › Stock transfers, so it can be dispatched and received there.
      const s = newSTO(w.puFc, w.toFc, [{ sku: SKUS[0].sku, q: pcsOf(w) }], STO_VT[w.veh] ?? '17 ft')
      s.inv = w.inv
      s.ewb = w.ewb
      s.req = req
      setW(fresh())
      toast(`${s.id} created`)
      return navigate('/hub-operations/stock-transfers')
    }
    let o
    if (w.imp) {
      o = NETWORK.orders.find((x) => x.id === w.imp)
      o.vld = true
      o.rd = L.RDS[o.rdm].length
      delete o.vErr
    } else {
      o = L.createOrder({
        ch: w.biz === 'biz' ? 'B2B' : w.biz === 'one' ? 'D2C' : 'E-commerce', src: 'OMS', fc: fcOf(w), stn: stationOfPin(w.dPin), pin: w.dPin, addr: w.dAddr, name: w.biz === 'biz' ? w.cust : w.dName, phone: w.dPh,
        pay: w.pay === 'COD' ? 'COD' : w.pay === 'Prepaid' ? 'Prepaid' : 'Credit', opt: optOf(w), cod: +w.cod, val: +w.val || 0, item: w.contents.slice(0, 60),
        items: [{ sku: 'GEN', n: w.contents.slice(0, 60), q: 1, p: +w.val || 0, sr: '' }], via: 'Create delivery', validate: false, ready: true,
      })
      o.cod = w.pay === 'COD' ? +w.cod : 0
      o.vld = true
      o.ev[0].note = `Order created in Create delivery (${BCFG[w.biz].n}, ${w.bsrc})`
    }
    o.pcs = pcsOf(w)
    o.wt = +wtOf(w).toFixed(1)
    const p0 = w.pkgs[0]
    o.dims = `${p0.l}×${p0.w}×${p0.h}`
    if (w.dWin) o.slot = w.dWin
    if (w.inv) o.inv = w.inv
    if (w.ewb) o.ewb = `EWB ${w.ewb}`
    o.ob = o.ob || w.skills.includes('Open box')
    o.req = req
    if (w.biz === 'now') o.hl = 1
    L.createAwb(o)
    L.log(o, 'Delivez DMS', `Delivery details completed: ${w.veh}, ${w.route.toLowerCase()} routing, POD ${w.podM.toLowerCase()}${w.equip.length ? `, ${w.equip.join(', ')}` : ''}`)
    setW(fresh())
    toast(`${o.awb || o.id} created`)
    navigate(`/delivery-management/all-deliveries/${o.id}`)
  }

  const r = svcOf(w.dPin)
  const q = w.dAddr && r.k ? addrIQ(w.dAddr, w.dPin) : null
  const pathOf = () => {
    const f = fcOf(w)
    const hp = (a, b) => route(a, b).p.map((h) => HUBS[h].name)
    if (w.biz === 'ful') return hp(fcCity(f), fcCity(w.toFc))
    const k = stationOfPin(w.dPin)
    if (!k) return []
    return w.route === 'Direct' ? [FCS[f].name, 'Customer'] : [...hp(fcCity(f), STATIONS[k].city), STATIONS[k].name]
  }

  const stepBody = [
    <>
      <Grid2>
        <Sel label="Business" value={w.biz} onChange={(v) => setW(fresh(v))} options={Object.entries(BCFG).map(([k, v]) => [k, v.n])} />
        <Sel label="Service" value={w.svc} onChange={set('svc')} options={c.svcs} locked={lk('svc')} />
        <Sel label={w.biz === 'biz' ? 'Account' : w.biz === 'spc' ? 'Customer' : 'Customer / merchant'} value={w.cust} onChange={set('cust')} options={[...new Set([...c.cust(sx), ...(w.cust ? [w.cust] : [])])]} locked={lk('cust')} />
        <Sel label="Booking source" value={w.bsrc} onChange={set('bsrc')} options={c.src} />
        <Sel label="Priority" value={w.pri} onChange={set('pri')} options={['Normal', 'High', 'Critical']} />
      </Grid2>
      {w.biz === 'spc' && <Cap>{SVX[sx].d}. Creating this opens a {SVX[sx].n} job with {svSteps(sx).length} workflow steps.</Cap>}
      {w.biz === 'now' && <Cap>Hyperlocal: picked up from the shop and delivered directly by one rider, no hub.</Cap>}
      {w.biz === 'ful' && <Cap>Warehouse to warehouse. Creates a stock transfer order.</Cap>}
    </>,
    <>
      <Table cols={['#', 'L cm', 'W cm', 'H cm', 'Weight kg', 'Qty', 'Volumetric kg', '']}>
        {w.pkgs.map((pk, k) => {
          const upd = (key) => (e) => setW((x) => ({ ...x, pkgs: x.pkgs.map((y, j) => (j === k ? { ...y, [key]: e.target.value } : y)) }))
          return (
            <tr key={k}>
              <Td>{k + 1}</Td>
              {['l', 'w', 'h', 'wt', 'q'].map((key) => (
                <Td key={key}><input className={`${inputCls} !min-h-9 w-20`} type="number" min="0" step="any" value={pk[key]} readOnly={!!lk('pkgs')} onChange={upd(key)} /></Td>
              ))}
              <Td>{(((n0(pk.l) * n0(pk.w) * n0(pk.h)) / 5000) * (n0(pk.q) || 1)).toFixed(1)}</Td>
              <Td>{w.pkgs.length > 1 && !lk('pkgs') && <button type="button" className="font-semibold text-info" onClick={() => setW((x) => ({ ...x, pkgs: x.pkgs.filter((_, j) => j !== k) }))}>Remove</button>}</Td>
            </tr>
          )
        })}
      </Table>
      {lk('pkgs') ? <p className="my-2"><From v={lk('pkgs')} /> packed dimensions and weight</p> : <Button small className="my-2" onClick={() => setW((x) => ({ ...x, pkgs: [...x.pkgs, { l: 30, w: 20, h: 15, wt: 1, q: 1 }] }))}>Add package</Button>}
      <Cap>{pcsOf(w)} pieces · actual {wtOf(w).toFixed(1)} kg · volumetric {volOf(w).toFixed(1)} kg · chargeable {Math.max(wtOf(w), volOf(w)).toFixed(1)} kg</Cap>
      <Field label={<>Contents <From v={lk('contents')} /></>}>
        <textarea className={`${inputCls} py-2`} placeholder="e.g. 2 × wireless headphones" value={w.contents} readOnly={!!lk('contents')} onChange={(e) => set('contents')(e.target.value)} />
      </Field>
      <Inp label="Declared value (₹)" type="number" value={w.val} onChange={set('val')} locked={lk('val')} />
      <Multi label="Handling restrictions" all={HND} value={w.hnd} onChange={set('hnd')} />
    </>,
    <>
      <Grid2>
        <Sel label="Pickup from" value={w.puType} onChange={set('puType')} options={c.pu} />
        {w.puType === 'Warehouse' ? (
          <Sel label="Warehouse" value={w.puFc} onChange={set('puFc')} options={Object.entries(FCS).map(([k, v]) => [k, v.name])} locked={lk('puFc')} />
        ) : (
          <>
            {['Merchant', 'Merchant shop'].includes(w.puType) && <Sel label="Merchant" value={w.puMer} onChange={set('puMer')} options={[...new Set([...c.cust(sx), ...MER])]} />}
            <Inp label="Pickup address" placeholder="Shop or house, street, area" value={w.puAddr} onChange={set('puAddr')} />
            <Inp label="Contact name" value={w.puName} onChange={set('puName')} />
            <Inp label="Contact phone" placeholder="+91 …" value={w.puPh} onChange={set('puPh')} />
          </>
        )}
        <Inp label="Ready from" type="datetime-local" value={w.puReady} onChange={set('puReady')} locked={lk('puReady')} />
      </Grid2>
      {lk('puReady') && <Cap>Readiness from WMS staging.</Cap>}
    </>,
    w.biz === 'ful' ? (
      <Grid2>
        <Sel label="Destination warehouse" value={w.toFc} onChange={set('toFc')} options={Object.entries(FCS).map(([k, v]) => [k, v.name])} />
        <Sel label="Receiving window" value={w.dWin} onChange={set('dWin')} options={[['', ''], '08:00–12:00', '12:00–16:00', '16:00–20:00']} />
      </Grid2>
    ) : (
      <>
        <Grid2>
          <Inp label="Recipient name" value={w.dName} onChange={set('dName')} locked={lk('dName')} />
          <Inp label="Phone" placeholder="+91 …" value={w.dPh} onChange={set('dPh')} locked={lk('dPh')} />
          <Inp label="Address" placeholder="House, street, area" value={w.dAddr} onChange={set('dAddr')} locked={lk('dAddr')} />
          <Inp label="PIN code" value={w.dPin} onChange={set('dPin')} locked={lk('dPin')} />
          <Sel label="Time window" value={w.dWin} onChange={set('dWin')} options={[['', ''], ...(w.biz === 'biz' ? ['10:30 dock slot', '14:00 dock slot'] : slotsOf(r.k || 'BLR-KRM'))]} />
        </Grid2>
        <Cap>
          {r.k ? `${STATIONS[r.k].name} · ${r.km} km from station${q && q.lat != null ? ` · geocode ${q.lat}, ${q.lng} (${q.conf.toLowerCase()}, score ${q.sc})` : ''}` : <span className="font-semibold text-accent">{w.dPin} not serviceable</span>}
        </Cap>
      </>
    ),
    <>
      <Grid2>
        <Sel label="Vehicle type" value={w.veh} onChange={set('veh')} options={c.vehs} />
      </Grid2>
      <Cap>Capacity {VCAPC[w.veh] || '—'} kg · this load {wtOf(w).toFixed(1)} kg</Cap>
      <Multi label="Special equipment" all={EQP} value={w.equip} onChange={set('equip')} />
      <Multi label="Crew skills required" all={SKL} value={w.skills} onChange={set('skills')} />
      {(() => {
        const sk = w.biz === 'spc' ? ['High-value certified', 'Cold-chain certified'].filter((x) => (x.startsWith('High') && sx === 'hv') || (x.startsWith('Cold') && sx === 'cold')) : []
        return sk.length > 0 && <Cap>{SVX[sx].n} also needs: {sk.join(', ')}.</Cap>
      })()}
    </>,
    <>
      <Grid2>
        <Sel label="Routing" value={w.route} onChange={set('route')} options={c.routes} />
        {w.route === 'Scheduled' && <Inp label="Scheduled date" type="date" value={w.sched} onChange={set('sched')} />}
      </Grid2>
      <Cap>Path: {pathOf().join(' → ') || '—'}</Cap>
    </>,
    <>
      <Grid2>
        <Sel label="Payment" value={w.pay} onChange={set('pay')} options={c.pays} locked={lk('pay')} />
        {w.pay === 'COD' && <Inp label="COD amount (₹)" type="number" value={w.cod} onChange={set('cod')} locked={lk('cod')} />}
        {['Invoice', 'Approved credit'].includes(w.pay) && <Sel label="Credit terms" value={w.terms} onChange={set('terms')} options={['Net 15', 'Net 30', 'Net 45']} />}
      </Grid2>
      {w.pay === 'Approved credit' && (() => {
        const a = acct(w.cust)
        return <Cap>{w.cust}: limit {inr(a.lim)}, outstanding {inr(a.out)} ({Math.round(a.u * 100)}%){a.hold && <> · <span className="font-semibold text-accent">on hold</span></>}</Cap>
      })()}
    </>,
    <>
      <Multi label="Documents" all={c.docs} value={w.docs} onChange={set('docs')} />
      <Grid2>
        <Inp label="Invoice / challan number" placeholder="INV/26-27/…" value={w.inv} onChange={set('inv')} locked={lk('inv')} />
        <Inp label="E-way bill number" placeholder="12 digits, needed over ₹50,000" value={w.ewb} onChange={set('ewb')} />
        {w.docs.includes('Lorry receipt') && <Inp label="Lorry receipt" placeholder="Leave blank to generate" value={w.lr} onChange={set('lr')} />}
      </Grid2>
      {w.docs.includes('Lorry receipt') && !w.lr && (
        <button type="button" className="mb-2 font-semibold text-info" onClick={() => { UI_STATE.seq.lr = (UI_STATE.seq.lr || 55000) + 1; set('lr')(`LR/${w.puFc.split('-')[0]}/${UI_STATE.seq.lr}`) }}>Generate LR number</button>
      )}
      <Cap>The shipping label and AWB are generated when you create the delivery.</Cap>
    </>,
    <Grid2>
      <Sel label="POD method" value={w.podM} onChange={set('podM')} options={c.pod} />
      <Sel label="OTP rule" value={w.otpR} onChange={set('otpR')} options={c.otp} />
      <Sel label="Identity verification" value={w.idv} onChange={set('idv')} options={c.idv} />
    </Grid2>,
    (() => {
      const k = stationOfPin(w.dPin)
      const cd = k ? capDay(k, day0()) : null
      const p = price(w)
      const pm = k && w.biz !== 'ful' ? promise(fcOf(w), k, optOf(w)) : null
      const er = (t) => <span className="font-semibold text-accent">{t}</span>
      return (
        <>
          <Table cols={['Check', 'Result']}>
            <tr><Td><b>Serviceability</b></Td><Td>{w.biz === 'ful' ? `${FCS[w.puFc].name} → ${FCS[w.toFc].name}` : r.k ? (r.ok ? <><span className="font-semibold text-ok">Serviceable</span> · {STATIONS[r.k].name}</> : er('Suspended')) : er('Not serviceable')}</Td></tr>
            <tr><Td><b>Capacity</b></Td><Td>{cd ? <>{STATIONS[k].name} today {cd.u}% ({cd.dem} of {cd.lim}){cd.u > 100 && <> · {er('over capacity, promise moves a day')}</>}</> : '—'}</Td></tr>
            <tr><Td><b>Pricing reference</b></Td><Td>{inr(p.tot)} · base {inr(p.base)} + service {inr(p.svc)} + {p.ch.toFixed(1)} kg {inr(p.kg)}{p.cod ? ` + COD ${inr(p.cod)}` : ''}{p.hnd ? ` + handling ${inr(p.hnd)}` : ''}</Td></tr>
            <tr><Td><b>SLA</b></Td><Td>{pm ? (pm.no ? er(pm.no) : <><b>{fD(pm.d)}</b> · {pm.win}</>) : w.biz === 'ful' ? `${route(fcCity(w.puFc), fcCity(w.toFc)).h} h transit` : '—'}</Td></tr>
            <tr>
              <Td><b>Validation</b></Td>
              <Td>{allErr.length ? <>{er(`${allErr.length} issue(s)`)}<br /><small>{allErr.map(([s, e]) => <span key={s + e} className="block">Step {s + 1}: {e}</span>)}</small></> : <span className="font-semibold text-ok">All checks passed</span>}</Td>
            </tr>
          </Table>
          <div className="mt-3 flex gap-2">
            {!readOnly && <Button variant="yellow" disabled={allErr.length > 0} onClick={submit}>{w.imp ? 'Complete and create AWB' : w.biz === 'spc' ? 'Create job' : w.biz === 'ful' ? 'Create stock transfer' : 'Create delivery'}</Button>}
          </div>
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
            <select className={inputCls} value={omsOrders.some((o) => o.id === w.imp) ? w.imp : ''} onChange={(e) => doImport(e.target.value, 'OMS')}>
              <option value="">Choose an order…</option>
              {omsOrders.map((o) => <option key={o.id} value={o.id}>{o.id} · {o.cust} · {o.opt}</option>)}
            </select>
          </Field>
          <Field label="WMS packed shipment">
            <select className={inputCls} value={wmsOrders.some((o) => o.id === w.imp) ? w.imp : ''} onChange={(e) => doImport(e.target.value, 'WMS')}>
              <option value="">Choose a shipment…</option>
              {wmsOrders.map((o) => <option key={o.id} value={o.id}>{o.id} · {o.pcs} pcs · {o.wt} kg</option>)}
            </select>
          </Field>
        </div>
        {w.imp && <Cap>Completing {w.imp}. Fields marked “From OMS” or “From WMS” are locked: change them in the source system.</Cap>}
      </Card>

      <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav className="scroll-thin flex gap-1 overflow-x-auto lg:flex-col" aria-label="Steps">
          {STEPS.map((s, i) => {
            const on = i === w.step
            const e = i < 9 ? errs[i].length : allErr.length
            const ok = i < w.step && !e
            return (
              <button key={s} onClick={() => setW((x) => ({ ...x, step: i }))} className={`flex shrink-0 items-center gap-2.5 rounded-lg border-[1.5px] px-2.5 py-2 text-left ${on ? 'border-ink bg-brand' : 'border-transparent hover:bg-panel-2'}`}>
                <i className={`grid size-[26px] shrink-0 place-items-center rounded-full text-[13px] font-bold not-italic ${on ? 'bg-ink text-brand' : ok ? 'bg-ink text-white' : 'bg-panel-2'}`}>{ok ? '✓' : i + 1}</i>
                <span className="max-lg:hidden">{s}</span>
                {i < w.step && e > 0 && <em className="ml-auto font-extrabold not-italic text-accent">!</em>}
              </button>
            )
          })}
        </nav>
        <Card title={`${w.step + 1}. ${STEPS[w.step]}`}>
          <p className="-mt-1.5 mb-3 text-[13.5px] text-muted">{c.n}{w.biz === 'spc' ? ` · ${w.svc}` : ''} · {w.svc}</p>
          {stepBody[w.step]}
          {w.step < 9 && errs[w.step].length > 0 && (
            <p className="mt-2.5 text-sm font-semibold text-accent">{errs[w.step].map((e) => <span key={e} className="block">{e}</span>)}</p>
          )}
          <div className="mt-3.5 flex justify-between gap-2">
            <Button disabled={w.step === 0} onClick={() => setW((x) => ({ ...x, step: x.step - 1 }))}>Back</Button>
            {w.step < 9 && <Button variant="primary" onClick={next}>Next</Button>}
          </div>
        </Card>
      </div>
    </>
  )
}
