// Create delivery and Bulk upload on live data (api mode). Same ten steps and wording as the reference; only Delivez
// Express books here (decided 31 Dec 2026): the delivery is an OMS order (OMS's own create, status Pending), so WMS
// allocates, picks and packs it and issues the AWB, then it reaches DMS like every order
// (Backend src/dms/services/createDelivery.js). Other businesses point to where they are booked.
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { deliveryApi } from '@/services/dmsApi.js'
import { Button, Card, Field, LinkBtn, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD, inr } from '@/utils/format.js'
import { once } from '@/pages/OrderToDelivery/LastMileDispatch/components/LiveLastMile.jsx'

const STEPS = ['Business and service', 'Shipment information', 'Pickup information', 'Delivery information', 'Transport requirements', 'Routing', 'Payment', 'Documentation', 'Verification', 'Review']
const HND = ['Fragile', 'This way up', 'Keep dry', 'Do not stack', 'Temperature controlled', 'Hazardous (DG)', 'High value']
const SKL = ['Open box', 'Doorstep QC', 'B2B dock', 'Cold-chain certified', 'High-value certified', 'Two-person lift']
const EQP = ['Trolley', 'Pallet jack', 'Tail-lift', 'Straps', 'Cold box', 'Tamper-evident bag']
const BIZ = {
  biz: ['Delivez Biz · B2B', <>Delivez Biz B2B bookings are made on Delivez Biz and reach DMS at pickup or self-drop. <Link to="/pickup-management/pickup-requests" className="font-semibold text-info">Pickup requests</Link></>],
  exp: ['Delivez Express · E-commerce', null],
  one: ['Delivez One · D2C courier', 'Delivez One bookings are not live in DMS yet.'],
  now: ['Delivez Now · hyperlocal', 'Delivez Now bookings are not live in DMS yet.'],
  ful: ['Delivez Fulfilment · stock transfer', <>Stock transfers are raised in Hub operations. <Link to="/hub-operations/stock-transfers" className="font-semibold text-info">Stock transfers</Link></>],
  spc: ['Delivez Specialised services', 'Specialised service jobs are not live in DMS yet.'],
}
const EXP = {
  pays: ['Prepaid', 'COD'], src: ['OMS', 'Merchant panel', 'API'], pu: ['Warehouse', 'Merchant'], vehs: ['Two-wheeler', 'Cargo three-wheeler', 'Mini-truck'],
  routes: ['Hub-based', 'Direct', 'Scheduled'], docs: ['Tax invoice', 'Shipping label', 'E-way bill'], pod: ['OTP', 'OTP and photo'],
  otp: ['OTP for COD and value over ₹5,000', 'OTP for every delivery'], idv: ['None', 'Government ID for value over ₹50,000'],
}
const VCAPC = { 'Two-wheeler': 20, 'Cargo three-wheeler': 600, 'Mini-truck': 1200 }
const localDT = (t) => new Date(t - new Date().getTimezoneOffset() * 60e3).toISOString().slice(0, 16)
const tomorrow = () => { const d = new Date(Date.now() + 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const phOk = (s) => /^\d{10}$/.test(String(s).replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''))
const n0 = (v) => (Number.isFinite(+v) ? +v : 0)

function fresh(biz = 'exp', o = null) {
  return {
    step: 0, biz, svc: o?.services?.[0] || 'Standard', client: '', bsrc: EXP.src[0], pri: 'Normal',
    pkgs: [{ l: 30, w: 20, h: 15, wt: 1.2, q: 1 }], items: [{ sku: '', qty: 1 }], contents: '', hnd: [],
    puType: 'Warehouse', wh: o?.warehouses?.[0]?.code || '', puReady: localDT(Date.now() + 2 * 3600e3),
    dName: '', dPh: '', dAddr: '', dPin: '', dWin: '',
    veh: EXP.vehs[0], equip: [], skills: [], route: EXP.routes[0], sched: tomorrow(),
    pay: EXP.pays[0], cod: 0, val: '', inv: '', ewb: '', docs: EXP.docs.slice(0, 2), podM: EXP.pod[0], otpR: EXP.otp[0], idv: EXP.idv[0],
  }
}
const wtOf = (w) => w.pkgs.reduce((a, p) => a + n0(p.wt) * (n0(p.q) || 1), 0)
const volOf = (w) => w.pkgs.reduce((a, p) => a + ((n0(p.l) * n0(p.w) * n0(p.h)) / 5000) * (n0(p.q) || 1), 0)
const pcsOf = (w) => w.pkgs.reduce((a, p) => a + (n0(p.q) || 1), 0)
const goodsOf = (w, skus) => w.items.reduce((a, i) => a + (skus.find((s) => s.sku === i.sku)?.mrp || 0) * (n0(i.qty) || 0), 0)
const valOf = (w, skus) => (w.val === '' ? goodsOf(w, skus) : n0(w.val))

function errorsOf(w, i, x) {
  const E = []
  if (i === 0) {
    if (w.biz !== 'exp') E.push('Only Delivez Express deliveries are booked here')
    else if (!w.client) E.push('Choose a customer')
  }
  if (i === 1) {
    if (!w.pkgs.length) E.push('Add at least one package')
    w.pkgs.forEach((p, k) => { if (!(+p.wt > 0) || !(+p.l > 0) || !(+p.w > 0) || !(+p.h > 0)) E.push(`Package ${k + 1}: dimensions and weight needed`) })
    if (!w.items.some((it) => it.sku)) E.push('Add at least one item (SKU)')
    w.items.forEach((it, k) => { if (it.sku && !(n0(it.qty) >= 1)) E.push(`Item ${k + 1}: quantity needed`) })
    if (!w.contents.trim()) E.push('Describe the contents')
    if (w.hnd.includes('Hazardous (DG)')) E.push('Dangerous goods only through Delivez Biz')
  }
  if (i === 2) {
    if (w.puType !== 'Warehouse') E.push('Merchant pickup is not live yet: choose a warehouse')
    else if (!w.wh) E.push('Choose the warehouse')
    if (!w.puReady) E.push('Set a readiness time')
  }
  if (i === 3) {
    if (!w.dName.trim() || !phOk(w.dPh) || !w.dAddr.trim()) E.push('Recipient name, a valid phone and address are needed')
    if (!/^\d{6}$/.test(w.dPin)) E.push('Enter the 6-digit PIN code')
    else if (x.pin?.pin !== w.dPin) E.push('Checking the PIN…')
    else if (!x.pin.station) E.push(`${w.dPin} is not serviceable`)
    else if (!x.pin.station.inScope) E.push(`${w.dPin} is served by ${x.pin.station.name}, outside your stations`)
    else if (x.pin.blocked) E.push(x.pin.blocked)
    else if (x.pin.restricted?.includes(w.svc)) E.push(`${w.svc} is not available for ${w.dPin}: Restricted by operations`)
    if (w.svc === 'Scheduled slot' && !w.dWin) E.push('Choose a time window for a scheduled slot')
  }
  if (i === 4) {
    const cap = VCAPC[w.veh] || 1000
    if (wtOf(w) > cap) E.push(`${wtOf(w).toFixed(1)} kg is over the ${w.veh.toLowerCase()} limit of ${cap} kg`)
    if (w.hnd.includes('Temperature controlled') && !w.equip.includes('Cold box')) E.push('Temperature-controlled cargo needs a refrigerated vehicle or a cold box')
  }
  if (i === 5) {
    const st = x.pin?.station
    const wc = x.opts?.warehouses.find((h) => h.code === w.wh)?.city
    if (w.route === 'Direct' && st && wc && wc.trim().toLowerCase() !== st.city.trim().toLowerCase()) E.push('Direct routing only within the same city')
    if (w.route === 'Scheduled' && !w.sched) E.push('Pick a scheduled date')
  }
  if (i === 6) {
    if (w.pay === 'COD' && !(+w.cod > 0)) E.push('Enter the COD amount')
    if (w.pay === 'COD' && x.pin?.restricted?.includes('COD')) E.push(`COD is not available for ${w.dPin}: Restricted by operations`)
    if (w.pay === 'COD' && +w.cod > (x.opts?.codMax || 50000)) E.push(`COD over ${inr(x.opts?.codMax || 50000)} is not allowed`)
  }
  if (i === 7) {
    if (w.docs.includes('Tax invoice') && !w.inv.trim()) E.push('Enter the invoice or challan number')
    if (valOf(w, x.skus) > 50000 && !w.ewb.trim()) E.push('E-way bill number needed for value over ₹50,000')
  }
  if (i === 8 && !w.podM) E.push('Choose a POD method')
  return E
}

function price(w) {
  const ch = Math.max(wtOf(w), volOf(w))
  const base = 45
  const svc = { Express: 40, 'Same day': 75, 'Scheduled slot': 20, 'Open box': 15 }[w.svc] || 0
  const kg = 15 * ch
  const cod = w.pay === 'COD' ? Math.max(30, (+w.cod || 0) * 0.015) : 0
  const hnd = w.hnd.length * 20 + w.equip.length * 50
  return { ch, base, svc, kg, cod, hnd, tot: base + svc + kg + cod + hnd }
}

const Sel = ({ label, value, onChange, options }) => (
  <Field label={label}>
    <select className={inputCls} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{l}</option> })}
    </select>
  </Field>
)
const Inp = ({ label, value, onChange, ...rest }) => (
  <Field label={label}><input className={inputCls} value={value} onChange={(e) => onChange(e.target.value)} {...rest} /></Field>
)
const Multi = ({ label, all, value, onChange }) => (
  <Field label={label}>
    <div className="flex flex-wrap gap-1.5">
      {all.map((x) => {
        const on = value.includes(x)
        return <button key={x} type="button" onClick={() => onChange(on ? value.filter((y) => y !== x) : [...value, x])} className={`rounded-full border-[1.5px] px-2.5 py-1 text-[13px] font-semibold ${on ? 'border-ink bg-ink text-white' : 'border-line'}`}>{x}</button>
      })}
    </div>
  </Field>
)
const Grid2 = ({ children }) => <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-x-3">{children}</div>
const Cap = ({ children }) => <p className="mb-2 text-[13.5px] text-muted">{children}</p>

export function LiveCreateDelivery({ readOnly }) {
  const toast = useToast()
  const navigate = useNavigate()
  const run = useRef(once()).current
  const [opts, setOpts] = useState(null)
  const [optErr, setOptErr] = useState('')
  const [w, setW] = useState(() => fresh())
  const [skus, setSkus] = useState([])
  const [pin, setPin] = useState(null)
  const [busy, setBusy] = useState(false)

  const loadOpts = () => {
    setOptErr('')
    deliveryApi.createOptions().then((o) => { setOpts(o); setW((x) => (x.wh ? x : { ...x, wh: o.warehouses[0]?.code || '' })) }, (e) => setOptErr(e.message || 'Could not load'))
  }
  useEffect(loadOpts, [])
  // the client's SKUs, with what the chosen warehouse has in stock
  useEffect(() => {
    if (!w.client) return setSkus([])
    let live = true
    deliveryApi.createSkus(w.client, w.wh).then((r) => live && setSkus(r.rows || []), () => live && setSkus([]))
    return () => { live = false }
  }, [w.client, w.wh])
  // the station for the PIN, its slots and the service promise
  useEffect(() => {
    if (!/^\d{6}$/.test(w.dPin)) return setPin(null)
    let live = true
    const t = setTimeout(() => deliveryApi.createPin(w.dPin).then((r) => live && setPin({ pin: w.dPin, ...r }), () => live && setPin({ pin: w.dPin, station: null })), 250)
    return () => { live = false; clearTimeout(t) }
  }, [w.dPin])

  const set = (k) => (v) => setW((x) => ({ ...x, [k]: v }))
  const x = { opts, pin, skus }
  const errs = STEPS.map((_, i) => (i < 9 ? errorsOf(w, i, x) : []))
  const allErr = errs.slice(0, 9).flatMap((e, i) => e.map((m) => [i, m]))
  const live = w.biz === 'exp'
  const st = pin?.pin === w.dPin ? pin?.station : null
  const whName = opts?.warehouses.find((h) => h.code === w.wh)?.name || w.wh

  const next = () => {
    if (errs[w.step].length) return toast(errs[w.step][0], true)
    setW((y) => ({ ...y, step: Math.min(9, y.step + 1) }))
  }
  const submit = () => run(async () => {
    if (readOnly) return toast('This role cannot create deliveries', true)
    if (allErr.length) return toast('Fix the issues listed first', true)
    setBusy(true)
    try {
      const r = await deliveryApi.createDelivery({
        name: w.dName, phone: w.dPh, address: w.dAddr, pin: w.dPin, warehouseCode: w.wh, clientId: Number(w.client),
        items: w.items.filter((i) => i.sku).map((i) => ({ sku: i.sku, qty: n0(i.qty) })), service: w.svc, slot: w.dWin, payment: w.pay, cod: w.pay === 'COD' ? n0(w.cod) : 0,
        value: valOf(w, skus), packages: w.pkgs.map((p) => ({ l: n0(p.l), w: n0(p.w), h: n0(p.h), wt: n0(p.wt), q: n0(p.q) || 1 })), handling: w.hnd, pod: w.podM,
        source: w.bsrc, vehicle: w.veh, equipment: w.equip, skills: w.skills, route: w.route, date: w.route === 'Scheduled' ? w.sched : '', priority: w.pri,
        invoice: w.inv, ewb: w.ewb, idv: w.idv, readyAt: w.puReady ? new Date(w.puReady).toISOString() : '', instructions: w.contents ? `Contents: ${w.contents}` : '',
      })
      setW(fresh('exp', opts))
      toast(`${r.orderId} created · WMS issues the AWB at packing`)
      navigate('/delivery-management/delivery-lifecycle')
    } catch (e) {
      toast(e.message || 'Could not create the delivery', true)
    } finally {
      setBusy(false)
    }
  })

  const head = <PageHead title="Create delivery" sub="Ten steps that adapt to the business and service. Import an OMS order or a WMS-packed shipment to fill fields automatically." actions={<Button onClick={() => setW(fresh('exp', opts))}>Start over</Button>} />
  if (optErr && !opts) return <>{head}<Card><p className="text-[14.5px] text-muted">{optErr} <LinkBtn onClick={loadOpts}>Try again</LinkBtn></p></Card></>
  if (!opts) return <>{head}<Card><p className="text-[14.5px] text-muted">Loading…</p></Card></>
  if (!opts.live) return <>{head}<Card><p className="text-[14.5px] text-muted">Your business scope does not include Delivez Express, so deliveries are not booked here.</p></Card></>

  const promise = st && pin?.promiseHours?.[w.svc] ? Date.now() + pin.promiseHours[w.svc] * 3600e3 : null
  const stepBody = [
    <>
      <Grid2>
        <Sel label="Business" value={w.biz} onChange={(v) => setW({ ...fresh(v, opts), client: w.client })} options={Object.entries(BIZ).map(([k, v]) => [k, v[0]])} />
        {live && <Sel label="Service" value={w.svc} onChange={set('svc')} options={opts.services} />}
        {live && <Sel label="Customer / merchant" value={w.client} onChange={set('client')} options={[['', 'Choose a client…'], ...opts.clients.map((c) => [String(c.id), `${c.name} · ${c.code}`])]} />}
        {live && <Sel label="Booking source" value={w.bsrc} onChange={set('bsrc')} options={EXP.src} />}
        {live && <Sel label="Priority" value={w.pri} onChange={set('pri')} options={['Normal', 'High', 'Critical']} />}
      </Grid2>
      {!live && <Cap>{BIZ[w.biz][1]}</Cap>}
    </>,
    <>
      <Table cols={['#', 'L cm', 'W cm', 'H cm', 'Weight kg', 'Qty', 'Volumetric kg', '']}>
        {w.pkgs.map((pk, k) => {
          const upd = (key) => (e) => setW((y) => ({ ...y, pkgs: y.pkgs.map((p, j) => (j === k ? { ...p, [key]: e.target.value } : p)) }))
          return (
            <tr key={k}>
              <Td>{k + 1}</Td>
              {['l', 'w', 'h', 'wt', 'q'].map((key) => <Td key={key}><input className={`${inputCls} !min-h-9 w-20`} type="number" min="0" step="any" value={pk[key]} onChange={upd(key)} /></Td>)}
              <Td>{(((n0(pk.l) * n0(pk.w) * n0(pk.h)) / 5000) * (n0(pk.q) || 1)).toFixed(1)}</Td>
              <Td>{w.pkgs.length > 1 && <button type="button" className="font-semibold text-info" onClick={() => setW((y) => ({ ...y, pkgs: y.pkgs.filter((_, j) => j !== k) }))}>Remove</button>}</Td>
            </tr>
          )
        })}
      </Table>
      <Button small className="my-2" onClick={() => setW((y) => ({ ...y, pkgs: [...y.pkgs, { l: 30, w: 20, h: 15, wt: 1, q: 1 }] }))}>Add package</Button>
      <Cap>{pcsOf(w)} pieces · actual {wtOf(w).toFixed(1)} kg · volumetric {volOf(w).toFixed(1)} kg · chargeable {Math.max(wtOf(w), volOf(w)).toFixed(1)} kg</Cap>
      <Table cols={['Item (client SKU)', 'Qty', 'In stock', '']}>
        {w.items.map((it, k) => {
          const s = skus.find((y) => y.sku === it.sku)
          const upd = (patch) => setW((y) => {
            const items = y.items.map((p, j) => (j === k ? { ...p, ...patch } : p))
            const auto = items.filter((i) => i.sku).map((i) => `${n0(i.qty) || 1} × ${skus.find((z) => z.sku === i.sku)?.name || i.sku}`).join(', ')
            return { ...y, items, contents: !y.contents || y.contents === y.autoContents ? auto : y.contents, autoContents: auto }
          })
          return (
            <tr key={k}>
              <Td>
                <select className={`${inputCls} !min-h-9`} value={it.sku} onChange={(e) => upd({ sku: e.target.value })} disabled={!w.client}>
                  <option value="">{w.client ? 'Choose a SKU…' : 'Choose the customer first'}</option>
                  {skus.map((y) => <option key={y.sku} value={y.sku}>{y.sku} · {y.name}</option>)}
                </select>
              </Td>
              <Td><input className={`${inputCls} !min-h-9 w-20`} type="number" min="1" value={it.qty} onChange={(e) => upd({ qty: e.target.value })} /></Td>
              <Td>{s ? <span className={s.available < n0(it.qty) ? 'font-semibold text-accent' : ''}>{s.available} at {whName || 'the warehouse'}</span> : '—'}</Td>
              <Td>{w.items.length > 1 && <button type="button" className="font-semibold text-info" onClick={() => setW((y) => ({ ...y, items: y.items.filter((_, j) => j !== k) }))}>Remove</button>}</Td>
            </tr>
          )
        })}
      </Table>
      <Button small className="my-2" onClick={() => setW((y) => ({ ...y, items: [...y.items, { sku: '', qty: 1 }] }))}>Add item</Button>
      <Field label="Contents">
        <textarea className={`${inputCls} py-2`} placeholder="e.g. 2 × wireless headphones" value={w.contents} onChange={(e) => set('contents')(e.target.value)} />
      </Field>
      <Inp label="Declared value (₹)" type="number" value={w.val === '' ? goodsOf(w, skus) : w.val} onChange={set('val')} />
      <Multi label="Handling restrictions" all={HND} value={w.hnd} onChange={set('hnd')} />
    </>,
    <>
      <Grid2>
        <Sel label="Pickup from" value={w.puType} onChange={set('puType')} options={EXP.pu} />
        {w.puType === 'Warehouse' && <Sel label="Warehouse" value={w.wh} onChange={set('wh')} options={opts.warehouses.map((h) => [h.code, `${h.name}${h.city ? ` · ${h.city}` : ''}`])} />}
        <Inp label="Ready from" type="datetime-local" value={w.puReady} onChange={set('puReady')} />
      </Grid2>
      <Cap>WMS picks and packs the order at this warehouse; the ready time is the dispatch-by time.</Cap>
    </>,
    <>
      <Grid2>
        <Inp label="Recipient name" value={w.dName} onChange={set('dName')} />
        <Inp label="Phone" placeholder="+91 …" value={w.dPh} onChange={set('dPh')} />
        <Inp label="Address" placeholder="House, street, area" value={w.dAddr} onChange={set('dAddr')} />
        <Inp label="PIN code" value={w.dPin} onChange={(v) => set('dPin')(v.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" />
        <Sel label="Time window" value={w.dWin} onChange={set('dWin')} options={[['', ''], ...(pin?.slots || [])]} />
      </Grid2>
      <Cap>
        {!/^\d{6}$/.test(w.dPin) ? 'Enter the PIN to find the delivery station.' : !st ? (pin?.pin === w.dPin ? <span className="font-semibold text-accent">{w.dPin} not serviceable</span> : 'Checking the PIN…')
          : <>{st.name}{st.city ? `, ${st.city}` : ''}{!st.inScope && <span className="font-semibold text-accent"> · outside your stations</span>}{pin?.blocked && <span className="font-semibold text-accent"> · {pin.blocked}</span>}</>}
      </Cap>
    </>,
    <>
      <Grid2><Sel label="Vehicle type" value={w.veh} onChange={set('veh')} options={EXP.vehs} /></Grid2>
      <Cap>Capacity {VCAPC[w.veh] || '—'} kg · this load {wtOf(w).toFixed(1)} kg</Cap>
      <Multi label="Special equipment" all={EQP} value={w.equip} onChange={set('equip')} />
      <Multi label="Crew skills required" all={SKL} value={w.skills} onChange={set('skills')} />
    </>,
    <>
      <Grid2>
        <Sel label="Routing" value={w.route} onChange={set('route')} options={EXP.routes} />
        {w.route === 'Scheduled' && <Inp label="Scheduled date" type="date" value={w.sched} onChange={set('sched')} />}
      </Grid2>
      <Cap>Path: {st ? (w.route === 'Direct' ? [whName, 'Customer'] : [whName, st.name, 'Customer']).join(' → ') : '—'}</Cap>
    </>,
    <Grid2>
      <Sel label="Payment" value={w.pay} onChange={set('pay')} options={EXP.pays} />
      {w.pay === 'COD' && <Inp label="COD amount (₹)" type="number" value={w.cod} onChange={set('cod')} />}
    </Grid2>,
    <>
      <Multi label="Documents" all={EXP.docs} value={w.docs} onChange={set('docs')} />
      <Grid2>
        <Inp label="Invoice / challan number" placeholder="INV/26-27/…" value={w.inv} onChange={set('inv')} />
        <Inp label="E-way bill number" placeholder="12 digits, needed over ₹50,000" value={w.ewb} onChange={set('ewb')} />
      </Grid2>
      <Cap>The shipping label and AWB are generated by WMS when the order is packed.</Cap>
    </>,
    <Grid2>
      <Sel label="POD method" value={w.podM} onChange={set('podM')} options={EXP.pod} />
      <Sel label="OTP rule" value={w.otpR} onChange={set('otpR')} options={EXP.otp} />
      <Sel label="Identity verification" value={w.idv} onChange={set('idv')} options={EXP.idv} />
    </Grid2>,
    (() => {
      const p = price(w)
      const er = (t) => <span className="font-semibold text-accent">{t}</span>
      return (
        <>
          <Table cols={['Check', 'Result']}>
            <tr><Td><b>Serviceability</b></Td><Td>{st ? (st.inScope ? <><span className="font-semibold text-ok">Serviceable</span> · {st.name}</> : er(`${st.name} · outside your stations`)) : er('Not serviceable')}</Td></tr>
            <tr><Td><b>Capacity</b></Td><Td>{st ? <>{st.name}: {pin.slots.length} delivery windows · stock {w.items.filter((i) => i.sku).map((i, k) => { const s = skus.find((y) => y.sku === i.sku); const short = s && s.available < n0(i.qty); return <span key={k} className={short ? 'font-semibold text-accent' : ''}>{k ? ', ' : ''}{i.sku} {s ? s.available : '—'}{short ? ' · short at this warehouse' : ''}</span> })}{!w.items.some((i) => i.sku) && '—'}</> : '—'}</Td></tr>
            <tr><Td><b>Pricing reference</b></Td><Td>{inr(p.tot)} · base {inr(p.base)} + service {inr(p.svc)} + {p.ch.toFixed(1)} kg {inr(p.kg)}{p.cod ? ` + COD ${inr(p.cod)}` : ''}{p.hnd ? ` + handling ${inr(p.hnd)}` : ''}</Td></tr>
            <tr><Td><b>SLA</b></Td><Td>{promise ? <><b>{fD(promise)}</b> · {pin.promiseHours[w.svc]} h from booking{w.dWin ? ` · ${w.dWin}` : ''}</> : '—'}</Td></tr>
            <tr>
              <Td><b>Validation</b></Td>
              <Td>{allErr.length ? <>{er(`${allErr.length} issue(s)`)}<br /><small>{allErr.map(([s, e]) => <span key={s + e} className="block">Step {s + 1}: {e}</span>)}</small></> : <span className="font-semibold text-ok">All checks passed</span>}</Td>
            </tr>
          </Table>
          <div className="mt-3 flex gap-2">
            {!readOnly && <Button variant="yellow" disabled={allErr.length > 0 || busy} onClick={submit}>{busy ? 'Creating…' : 'Create delivery'}</Button>}
          </div>
        </>
      )
    })(),
  ]

  return (
    <>
      {head}
      <Card title="Import">
        <Cap>Orders pushed by OMS and WMS are already deliveries: WMS packs them and issues the AWB, and they move through the stages on their own. Follow them in <Link to="/delivery-management/delivery-lifecycle" className="font-semibold text-info">Delivery lifecycle</Link>.</Cap>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav className="scroll-thin flex gap-1 overflow-x-auto lg:flex-col" aria-label="Steps">
          {STEPS.map((s, i) => {
            const on = i === w.step
            const e = i < 9 ? errs[i].length : allErr.length
            const ok = i < w.step && !e
            return (
              <button key={s} onClick={() => setW((y) => ({ ...y, step: i }))} className={`flex shrink-0 items-center gap-2.5 rounded-lg border-[1.5px] px-2.5 py-2 text-left ${on ? 'border-ink bg-brand' : 'border-transparent hover:bg-panel-2'}`}>
                <i className={`grid size-[26px] shrink-0 place-items-center rounded-full text-[13px] font-bold not-italic ${on ? 'bg-ink text-brand' : ok ? 'bg-ink text-white' : 'bg-panel-2'}`}>{ok ? '✓' : i + 1}</i>
                <span className="max-lg:hidden">{s}</span>
                {i < w.step && e > 0 && <em className="ml-auto font-extrabold not-italic text-accent">!</em>}
              </button>
            )
          })}
        </nav>
        <Card title={`${w.step + 1}. ${STEPS[w.step]}`}>
          <p className="-mt-1.5 mb-3 text-[13.5px] text-muted">{BIZ[w.biz][0]} · {w.svc}</p>
          {live || w.step === 0 ? stepBody[w.step] : <Cap>{BIZ[w.biz][1]}</Cap>}
          {w.step < 9 && errs[w.step].length > 0 && (
            <p className="mt-2.5 text-sm font-semibold text-accent">{errs[w.step].map((e) => <span key={e} className="block">{e}</span>)}</p>
          )}
          <div className="mt-3.5 flex justify-between gap-2">
            <Button disabled={w.step === 0} onClick={() => setW((y) => ({ ...y, step: y.step - 1 }))}>Back</Button>
            {w.step < 9 && <Button variant="primary" onClick={next}>Next</Button>}
          </div>
        </Card>
      </div>
    </>
  )
}

/* ── Bulk upload ──────────────────────────────────────────────────────────────── */

const COLS = 'name, phone, address, pin, warehouse_code, sku, qty, service, payment, cod_amount (optional)'
/* one CSV line: a field in double quotes may hold commas ("12, MG Road"); "" inside quotes is one quote */
function cells(l) {
  const out = []
  let cur = ''
  let q = false
  for (let k = 0; k < l.length; k++) {
    const c = l[k]
    if (q) {
      if (c === '"' && l[k + 1] === '"') { cur += '"'; k++ }
      else if (c === '"') q = false
      else cur += c
    } else if (c === '"') q = true
    else if (c === ',') { out.push(cur); cur = '' }
    else cur += c
  }
  out.push(cur)
  return out
}
function parse(t) {
  return t
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .filter((l) => !/^name,/i.test(l))
    .map((l, i) => {
      const [name = '', phone = '', address = '', pin = '', warehouseCode = '', sku = '', qty = '', service = '', payment = '', cod = ''] = cells(l).map((x) => (x || '').trim())
      // a blank qty is 1; anything else goes as typed, so a wrong qty is shown as an error, never turned into 1
      return { i: i + 1, line: l, name, phone, address, pin, warehouseCode, sku, qty: qty === '' ? 1 : qty, service: service || 'Standard', payment: payment || 'Prepaid', cod: Number(cod) || 0 }
    })
}

export function LiveBulkUpload({ readOnly }) {
  const toast = useToast()
  const navigate = useNavigate()
  const run = useRef(once()).current
  const [txt, setTxt] = useState('')
  const [rows, setRows] = useState(null)
  const [busy, setBusy] = useState(false)
  const [opts, setOpts] = useState(null)
  const [optErr, setOptErr] = useState('')
  // a failed load is an error with a retry, never read as "your business is not allowed"
  const loadOpts = () => { setOptErr(''); deliveryApi.createOptions().then(setOpts, (e) => setOptErr(e.message || 'Could not load')) }
  useEffect(loadOpts, [])
  const valid = rows?.filter((r) => r.ok && !r.orderId) ?? []

  // a template with this network's own warehouse and a client SKU, so it validates as it is
  const template = async () => {
    const wh = opts?.warehouses?.[0]?.code || 'WH-CODE'
    const pin = opts?.samplePin || '560001'
    let sku = 'SKU-CODE'
    for (const c of (opts?.clients || []).slice(0, 5)) {
      const r = await deliveryApi.createSkus(c.id, wh).catch(() => null)
      if (r?.rows?.[0]) { sku = r.rows[0].sku; break }
    }
    setTxt(`name,phone,address,pin,warehouse_code,sku,qty,service,payment,cod_amount
Anita Rao,+91 9845011122,12 MG Road,${pin},${wh},${sku},2,Express,COD,499
Faizal Khan,+91 9900223344,4 Lake View,${pin},${wh},${sku},1,Standard,Prepaid,
Ritu Jain,+91 98,7 Park St,${pin},${wh},${sku},1,Standard,Prepaid,`)
    setRows(null)
  }
  const check = (create) => run(async () => {
    const list = parse(txt)
    if (!list.length) return toast('Paste rows or choose a file first', true)
    setBusy(true)
    try {
      const r = await deliveryApi.bulkUpload(list.map(({ line: _line, ...x }) => x), create)
      const out = list.map((x, k) => ({ ...x, ...r.rows[k] }))
      if (create && out.some((x) => !x.orderId)) {
        // some rows were not created: keep them on screen with their reasons
        toast(`${r.created} deliveries created · ${out.length - r.created} rows not created, see the reasons below`, !r.created)
        setRows(out)
        // only the rows not created stay in the box, so a second Create never books a row twice
        setTxt(out.filter((x) => !x.orderId).map((x) => x.line).join('\n'))
      } else if (create) {
        toast(`${r.created} deliveries created · WMS issues the AWBs at packing`)
        setTxt('')
        setRows(null)
        navigate('/delivery-management/delivery-lifecycle')
      } else setRows(out)
    } catch (e) {
      toast(e.message || 'Could not check the rows', true)
    } finally {
      setBusy(false)
    }
  })
  const onFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const t = await file.text()
    e.target.value = '' // choosing the same file again reloads it
    setTxt(t)
    setRows(null)
  }

  return (
    <>
      <PageHead
        title="Bulk upload deliveries"
        sub="Create many deliveries from a CSV. Rows are checked first; only valid rows are created."
        actions={<Button onClick={template}>Insert template</Button>}
      />
      {optErr && !opts ? (
        <Card><p className="text-[14.5px] text-muted">{optErr} <LinkBtn onClick={loadOpts}>Try again</LinkBtn></p></Card>
      ) : opts && !opts.live ? (
        <Card><p className="text-[14.5px] text-muted">Your business scope does not include Delivez Express, so deliveries are not booked here.</p></Card>
      ) : (
        <Card>
          <label className="flex flex-col gap-1 text-[13.5px] text-muted">
            Columns: {COLS}
            <textarea rows={8} value={txt} onChange={(e) => { setTxt(e.target.value); setRows(null) }} className={`${inputCls} py-2 font-mono text-[13px]`} />
          </label>
          <label className="mt-2 flex flex-col gap-1 text-[13.5px] text-muted">
            Or choose a .csv file
            <input type="file" accept=".csv,text/csv" onChange={onFile} className="text-sm text-ink" />
          </label>
          <p className="mt-1.5 text-[13.5px] text-muted">The station comes from the PIN. Each row becomes an OMS order for the warehouse; WMS packs it and issues the AWB.</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Button onClick={() => check(false)} disabled={busy}>Validate</Button>
            {!readOnly && <Button variant="primary" disabled={!valid.length || busy} onClick={() => check(true)}>Create {valid.length} deliveries</Button>}
          </div>
        </Card>
      )}
      {rows && (
        <Card title="Validation">
          <Table cols={['Row', 'Consignee', 'Station', 'Item', 'Result']}>
            {rows.map((r) => (
              <tr key={r.i}>
                <Td>{r.i}</Td>
                <Td>{r.name}</Td>
                <Td>{r.station || r.pin}</Td>
                <Td className="whitespace-nowrap">{r.sku} × {r.qty}</Td>
                <Td>{r.orderId ? <b className="text-ok">Created {r.orderId}</b> : r.ok ? <b className="text-ok">Ready</b> : <b className="text-accent">{r.error}</b>}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  )
}
