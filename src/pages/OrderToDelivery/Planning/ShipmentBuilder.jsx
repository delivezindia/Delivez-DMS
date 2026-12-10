import { useState } from 'react'
import { useAuth } from '@/context/AuthContext.jsx'
import { STATIONS, stationOfPin } from '@/config/scope.js'
import { HOUR, NETWORK, SLA_H } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, Field, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { createOrder } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { svcAllows } from '@/pages/OrderToDelivery/NetworkPlanning/services/networkPlan.js'
import { inr } from '@/utils/format.js'
import { B2B_OPT, COD_CAP, HV_VALUE, PLCG, SLOTS, dayOf, day0, i2d, inPlanning, next7, offDay, plCap, plDay, reservedOn } from './services/planning.js'
import { CargoBadge } from './components/parts.jsx'

const blank = () => ({ ch: 'E-commerce', name: '', ph: '', addr: '', pin: '', pcs: '1', wt: '1', dims: '30×20×15', val: '', pay: 'Prepaid', cod: '', cg: 'General', opt: 'Standard', d: day0(1), slot: 'Any time', note: '' })
const DIMS = /^\s*\d+(\.\d+)?\s*[×xX*]\s*\d+(\.\d+)?\s*[×xX*]\s*\d+(\.\d+)?\s*$/
const servicesFor = (ch) => ['Standard', 'Express', 'Same day', 'Scheduled slot', ...(ch === 'B2B' ? B2B_OPT : [])]
// Latest day the chosen service promises, counted from now.
const promisedBy = (opt) => dayOf(Date.now() + (SLA_H[opt] ?? 72) * HOUR)
const dayLoad = (k, d) => NETWORK.orders.filter((o) => o.stn === k && inPlanning(o) && plDay(o) === d).length + reservedOn(k, d)

function validate(f) {
  const E = {}
  const k = /^\d{6}$/.test(f.pin) ? stationOfPin(f.pin) : null
  if (f.name.trim().length < 2) E.name = 'Enter the customer’s name'
  if (!/^[6-9]\d{9}$/.test(f.ph.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''))) E.ph = 'Enter a valid 10-digit mobile number'
  if (f.addr.trim().length < 6) E.addr = 'Enter the full address'
  if (!/^\d{6}$/.test(f.pin)) E.pin = 'Pincode must be 6 digits'
  else if (!k) E.pin = 'This pincode is not served by any station'
  if (!(Number.isInteger(+f.pcs) && +f.pcs >= 1 && +f.pcs <= 200)) E.pcs = 'A whole number from 1 to 200'
  if (!(+f.wt > 0 && +f.wt <= 2000)) E.wt = 'Weight must be more than 0 and up to 2,000 kg'
  if (!DIMS.test(f.dims)) E.dims = 'Enter length × width × height in cm, e.g. 30×20×15'
  if (!(+f.val > 0)) E.val = 'Enter the declared value'
  if (f.pay === 'COD') {
    if (!(+f.cod > 0 && +f.cod <= COD_CAP)) E.cod = `COD must be more than ₹0 and up to ${inr(COD_CAP)}`
    else if (+f.val > 0 && +f.cod > +f.val) E.cod = 'COD cannot be more than the declared value'
  }
  if (f.pay === 'Credit' && f.ch !== 'B2B') E.pay = 'Credit is only for Delivez Biz'
  if (!servicesFor(f.ch).includes(f.opt)) E.opt = `${f.opt} is only for Delivez Biz`
  else if (f.cg === 'Dangerous goods' && f.opt === 'Same day') E.opt = 'Dangerous goods cannot go same day'
  else if (f.opt === 'Scheduled slot' && f.slot === 'Any time') E.slot = 'Pick the delivery slot the customer booked'
  if (k && !E.pin && !E.opt) {
    const why = svcAllows(f.pin, f.opt, f.pay)
    if (why) E[/COD/.test(why) ? 'pay' : /suspended|not served/.test(why) ? 'pin' : 'opt'] = why
  }
  const d = +f.d
  const off = offDay(d, f.opt)
  if (off) E.d = `No deliveries on ${i2d(d)}: ${off}`
  else if (d > promisedBy(f.opt)) E.d = `${f.opt} promises delivery by ${i2d(promisedBy(f.opt))}; plan it on or before that day`
  else if (k && dayLoad(k, d) >= plCap(k, d)) E.d = `${STATIONS[k].name} is full on ${i2d(d)}; pick another day`
  return E
}

function FieldE({ label, error, children }) {
  return (
    <Field label={label}>
      {children}
      {error && <small className="font-semibold text-accent">{error}</small>}
    </Field>
  )
}

export default function ShipmentBuilder({ readOnly }) {
  const { user } = useAuth()
  const toast = useToast()
  const [f, setF] = useState(blank)
  const [err, setErr] = useState({})
  const set = (k) => (e) => {
    setF({ ...f, [k]: e.target.value })
    setErr({ ...err, [k]: '' })
  }
  const stn = /^\d{6}$/.test(f.pin) ? stationOfPin(f.pin) : null
  const pinWhy = stn ? svcAllows(f.pin, 'Standard') : ''
  const built = NETWORK.orders.filter((o) => o.src === 'Shipment builder').slice(-10).reverse()

  const build = () => {
    if (readOnly) return
    const E = validate(f)
    setErr(E)
    if (Object.keys(E).length) return toast('Check the highlighted fields', true)
    const name = f.note.trim() || `${f.cg} shipment`
    let o
    try {
      o = createOrder({
        ch: f.ch, name: f.name.trim(), phone: `+91 ${f.ph.replace(/\D/g, '').slice(-10)}`, addr: f.addr.trim(), pin: f.pin, pcs: +f.pcs, wt: +f.wt, dims: f.dims.trim(),
        val: +f.val, pay: f.pay, cod: f.pay === 'COD' ? +f.cod : 0, opt: f.opt, slot: f.slot === 'Any time' ? '' : f.slot,
        items: [{ sku: 'MANUAL', n: name, q: 1, p: +f.val, sr: '' }], item: f.pcs > 1 ? `${name} · ${f.pcs} packages` : name,
        via: 'Shipment builder', src: 'Shipment builder',
      })
    } catch (e) {
      return toast(e.message || 'The shipment could not be created', true)
    }
    o.cg = f.cg
    o.note = f.note.trim()
    o.plan = { d: +f.d, slot: f.slot, by: user?.roleLabel ?? 'Ops user', t: Date.now() }
    if (o.ev?.[0]) o.ev[0].note = 'Shipment created in Shipment builder'
    bump()
    toast(`${o.id} built and added to the ${STATIONS[o.stn].name} pool for ${i2d(+f.d)}${o.vld ? '' : ' · validate it in the Delivery lifecycle before dispatch'}`)
    setF(blank())
  }

  const inp = (k, props = {}) => <input className={`${inputCls} ${err[k] ? 'border-accent' : ''}`} value={f[k]} onChange={set(k)} {...props} />
  const sel = (k, opts) => (
    <select className={`${inputCls} ${err[k] ? 'border-accent' : ''}`} value={f[k]} onChange={set(k)}>
      {opts.map((o) => (Array.isArray(o) ? <option key={o[0]} value={o[0]} disabled={o[2]}>{o[1]}</option> : <option key={o}>{o}</option>))}
    </select>
  )

  return (
    <>
      <PageHead title="Shipment builder" sub="Create a shipment with its cargo, payment and delivery plan. It goes straight into the shipment pool for pooling and routing." />
      <Card title="New shipment">
        <fieldset disabled={readOnly} className="m-0 min-w-0 border-0 p-0">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-x-3">
            <FieldE error={err.ch} label="Business">{sel('ch', [['E-commerce', 'Delivez Express'], ['D2C', 'Delivez One'], ['B2B', 'Delivez Biz']])}</FieldE>
            <FieldE error={err.name} label="Customer name">{inp('name', { placeholder: 'Full name' })}</FieldE>
            <FieldE error={err.ph} label="Phone">{inp('ph', { type: 'tel', placeholder: '10-digit mobile' })}</FieldE>
            <FieldE error={err.addr} label="Address">{inp('addr', { placeholder: 'House, street, area' })}</FieldE>
            <FieldE error={err.pin} label="Pincode">
              {inp('pin', { placeholder: '6 digits', inputMode: 'numeric', maxLength: 6 })}
              {/^\d{6}$/.test(f.pin) && !err.pin && (stn ? pinWhy ? <small className="font-semibold text-accent">{pinWhy}</small> : <small className="font-semibold text-ok">Served by {STATIONS[stn].name}</small> : <small className="font-semibold text-accent">Not served by any station</small>)}
            </FieldE>
            <FieldE error={err.pcs} label="Packages">{inp('pcs', { type: 'number', min: 1, max: 200, step: 1 })}</FieldE>
            <FieldE error={err.wt} label="Total weight (kg)">{inp('wt', { type: 'number', min: 0, step: '0.1' })}</FieldE>
            <FieldE error={err.dims} label="Dimensions (cm)">{inp('dims', { placeholder: 'L×W×H' })}</FieldE>
            <FieldE error={err.val} label="Declared value (₹)">
              {inp('val', { type: 'number', min: 0 })}
              {+f.val > HV_VALUE && <small className="text-muted">Over {inr(HV_VALUE)}: pooled as high value</small>}
            </FieldE>
            <FieldE error={err.pay} label="Payment">{sel('pay', ['Prepaid', 'COD', 'Credit'])}</FieldE>
            {f.pay === 'COD' && <FieldE error={err.cod} label="Amount to collect (₹)">{inp('cod', { type: 'number', min: 0 })}</FieldE>}
            <FieldE error={err.cg} label="Cargo type">{sel('cg', PLCG)}</FieldE>
            <FieldE error={err.opt} label="Service">{sel('opt', servicesFor(f.ch))}</FieldE>
            <FieldE error={err.d} label="Planned delivery day">{sel('d', next7().map((d) => [d, `${i2d(d)}${offDay(d, f.opt) ? ` (${offDay(d, f.opt).toLowerCase()})` : ''}`, !!offDay(d, f.opt)]))}</FieldE>
            <FieldE error={err.slot} label="Slot">{sel('slot', ['Any time', ...SLOTS])}</FieldE>
            <FieldE error={err.note} label="Contents / handling notes">{inp('note', { placeholder: 'Optional' })}</FieldE>
          </div>
          {f.cg === 'Dangerous goods' && <p className="mb-2 text-sm font-semibold text-accent">Dangerous goods travel on their own load, on the mini van, with a DG-certified rider.</p>}
          {['Cold chain', 'Pharma'].includes(f.cg) && <p className="mb-2 text-sm text-muted">Temperature-controlled cargo is pooled only with other temperature-controlled shipments and travels on the mini van.</p>}
          <div className="flex gap-2">
            <Button variant="primary" onClick={build}>Build shipment and add to pool</Button>
            <Button onClick={() => { setF(blank()); setErr({}) }}>Clear</Button>
          </div>
        </fieldset>
      </Card>
      <Card title="Recently built">
        {built.length ? (
          <Table cols={['Shipment', 'Station', 'Cargo', 'Planned']}>
            {built.map((o) => (
              <tr key={o.id}>
                <Td><ShipLink o={o} sub={o.cust} /></Td>
                <Td>{STATIONS[o.stn].name}</Td>
                <Td><CargoBadge cg={o.cg || 'General'} /></Td>
                <Td>{o.plan ? <>{i2d(o.plan.d)}<br /><small className="text-muted">{o.plan.slot}</small></> : '—'}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No shipments built yet</Empty>
        )}
        <p className="mt-2 text-[13.5px] text-muted">Built shipments start as new orders and follow the normal validation and warehouse flow; they can be pooled for their planned day now.</p>
      </Card>
    </>
  )
}
