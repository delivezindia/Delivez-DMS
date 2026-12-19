// Column groups for the All deliveries table: [key, group label, [[column label, cell(o), csv(o)]]]
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { CH_TO_BIZ, HUBS, NETWORK, NOW, ST, fcCity } from '@/data/network.js'
import { BUSINESSES } from '@/config/scope.js'
import { crewId, gm, gt } from '@/data/hub.js'
import { merOf, h01 } from '@/data/pickups.js'
import { riderVehicle as fleetOf } from '@/data/fleet.js'
import { crew } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'
import { empId } from '@/pages/WorkforceFleet/CrewManagement/services/crew.js'
import { RCFIX, dlq } from '@/pages/System/Integrations/services/integrations.js'
import { SET } from '@/pages/FinanceCustomers/CodFinance/services/finance.js'
import { Badge, StatusBadge } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { LC, RDS, ago, lastEventAt, lcStage } from '../services/lifecycle.js'
import { ServiceChips, ShipLink } from './parts.jsx'

const DONE = ['DEL', 'RTO', 'CXL', 'SPL', 'CON'] // no clock running any more
const done = (o) => DONE.includes(o.st)
// Merchant account the order belongs to (o.mer when the booking named one).
export const merchantOf = (o) => (o.ch === 'B2B' ? '—' : merOf(o))
export const deliveryId = (o) => `DL${o.id.replace(/\D/g, '').slice(-7)}`
const vertical = (o) => (BUSINESSES.find((b) => b[0] === CH_TO_BIZ[o.ch])?.[1] ?? o.ch).replace('Delivez ', '')
// Client: the B2B customer, otherwise the merchant account the order belongs to.
export const clientOf = (o) => (o.ch === 'B2B' ? o.cust : merOf(o))
// Trip carrying the shipment: the one its bag (manifest) is loaded on.
const tripOf = (o) => {
  const m = o.mf && gm(o.mf)
  return m && m.trip ? gt(m.trip) : null
}
const onTruck = (o) => ['MAN', 'LH'].includes(o.st) && tripOf(o)
export const volWt = (o) => {
  const [l, w, h] = String(o.dims).split(/[×xX*]/).map(Number)
  const v = ((l * w * h) / 5000) * Math.max(1, o.pcs || 1)
  return Number.isFinite(v) ? v : 0
}
export const lrOf = (o) => o.lr || `LR/${o.fc.split('-')[0]}/${400 + (+o.id.replace(/\D/g, '') % 500)}`
// The rider's assigned vehicle registration (fleet master), '' when the rider has none.
export const riderVehicle = (o) => (o.rider ? fleetOf(o.rider)?.id ?? '' : '')
export const vehicleOf = (o) => (o.rider ? riderVehicle(o) || '—' : onTruck(o) ? tripOf(o).veh : '—')
export const crewIdOf = (o) => {
  if (o.rider) {
    const c = crew().find((x) => x.n === o.rider)
    return c ? empId(c) : '—'
  }
  return onTruck(o) ? crewId(tripOf(o)) : '—'
}
export const tripIdOf = (o) => tripOf(o)?.id || o.drs || '—'
export const routeIdOf = (o) => (o.drs ? `RT-${o.stn.split('-')[1]}-${o.drs.slice(-3)}` : '—')
const hm = (t) => fT(t).split(', ')[1]
const day0 = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime()
const dayOf = (t) => new Date(new Date(t).setHours(0, 0, 0, 0)).getTime()
// ETA window: rider pace when out for delivery, truck ETA plus sort and last mile when on the road; otherwise none.
export function etaWin(o) {
  const hf = [17, 18, 19, 20].includes(new Date().getHours()) ? 1.35 : 1
  if (o.st === 'OFD') {
    const d = NETWORK.drs.find((x) => x.id === o.drs)
    const pend = d ? d.ids.map((id) => NETWORK.orders.find((x) => x.id === id)).filter((x) => x && x.st === 'OFD') : [o]
    const pos = Math.max(0, pend.indexOf(o))
    const pace = 14 + h01(`${o.rider || ''}pc`) * 10
    const p = Date.now() + (pos + 1) * pace * hf * 6e4
    return { p, lo: p - 15 * 6e4, hi: p + 25 * 6e4 }
  }
  const t = tripOf(o)
  if (t && t.st === 'Departed') {
    const dl = (h01(`${t.id}dv`) < 0.18 ? 1.5 : 0) + h01(`${t.id}dl`) * 1.2
    const p = t.eta + dl * 3600e3 + 8 * 3600e3
    return { p, lo: p - 2 * 3600e3, hi: p + 3 * 3600e3 }
  }
  return null
}
export const etaOf = (o) => {
  if (done(o)) return '—'
  const e = etaWin(o)
  return e ? `${hm(e.lo)}–${hm(e.hi)}${dayOf(e.p) !== day0() ? ` · ${new Date(e.p).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}` : ''}` : '—'
}
const slaL = (o) => {
  const h = (o.sla - Date.now()) / 3600e3
  return h < 0 ? { late: true, text: `${Math.round(-h)} h late` } : { late: false, text: `${Math.round(h)} h left` }
}
export const wmsStatus = (o) => (o.src !== 'WMS' && o.rdm !== 'WMS' ? '—' : o.st === 'NEW' ? (o.rd ? RDS.WMS[Math.min(o.rd, 5) - 1] : 'Awaiting pick') : 'Dispatched')
export const cargoType = (o) => (o.val > 50000 ? 'High value' : o.ch === 'B2B' ? 'B2B palletised' : o.qc ? 'Serialised electronics' : (o.items || []).some((i) => /HM-|GR-/.test(i.sku)) ? 'Bulky / grocery' : 'General')
// Out of sync: a failed integration message for the order, or an OMS field mismatch not yet pushed.
export const syncState = (o) => {
  const failed = dlq().some((d) => d.ref === o.id && d.st === 'Failed')
  const mismatch = h01(`${o.id}rc`) < 0.03 && !RCFIX[o.id]
  return failed ? ['Failed', 'r'] : mismatch ? ['Out of sync', 'y'] : ['Synced', 'g']
}
export function payState(o) {
  if (o.pay === 'Prepaid') return ['Paid', 'g']
  if (o.pay === 'Credit') return o.bill ? ['Invoiced', 'g'] : ['On account', 'n']
  if (!o.pod) return ['To collect', 'y']
  if (o.pod.pm !== 'Cash') return [`${o.pod.pm} received`, 'g']
  if (SET.some((s) => s.ids.includes(o.id))) return ['Settled', 'g']
  const d = o.pod.drs && NETWORK.drs.find((x) => x.id === o.pod.drs)
  return d && d.st === 'Closed' ? ['Handed in', 'g'] : ['With rider', 'y']
}
export const substatus = (o) => (o.blk ? 'Blocked · WMS' : o.hold ? 'On hold' : o.st === 'NDR' && o.ndr ? o.ndr.r : LC[Math.min(lcStage(o), 8)][0])
export const crewOf = (o) => o.rider || (onTruck(o) ? tripOf(o).drv : '—')

// Last status DMS sent to OMS in this session ('Order confirmed' before any): status changes and reschedules.
const OMAP = { RTD: 'Shipment created', LH: 'Shipment dispatched', INB: 'In-transit status', DS: 'In-transit status', OFD: 'In-transit status', HOLD: 'In-transit status', NDR: 'Delivery failed', DEL: 'Delivered with POD', RTO: 'In-transit status', CXL: 'In-transit status' }
export const omsStatus = (o) => {
  for (let i = o.ev.length - 1; i > 0; i--) {
    const e = o.ev[i]
    if (e.t <= NOW) break
    if (e.note.startsWith('Rescheduled')) return 'Updated ETA'
    if (e.s !== o.ev[i - 1].s && OMAP[e.s]) return OMAP[e.s]
  }
  return 'Order confirmed'
}
const createdBy = (o) => (/manual|Create delivery|Bulk/i.test(o.ev[0].note) ? 'Ops user' : /document/i.test(o.ev[0].note) ? 'AI document processing' : `${o.src} integration`)

export const GROUPS = [
  ['id', 'Identification', [
    ['Delivery ID', (o) => <span className="font-mono">{deliveryId(o)}</span>, deliveryId],
    ['Shipment ID', (o) => <span className="font-mono">{o.id}</span>, (o) => o.id],
    ['Order ID', (o) => <span className="font-mono">{o.ref}</span>, (o) => o.ref],
    ['AWB', (o) => (o.awb ? <ShipLink o={o} /> : <small className="text-muted">Not created</small>), (o) => o.awb || ''],
    ['Reference', (o) => <small className="font-mono">{o.inv || '—'}</small>, (o) => o.inv],
  ]],
  ['biz', 'Business', [
    ['Vertical', vertical, vertical],
    ['Service', (o) => <ServiceChips o={o} />, (o) => o.opt],
    ['Client', clientOf, clientOf],
    ['Merchant', merchantOf, merchantOf],
    ['Branch', (o) => FCS[o.fc].name.split(' · ')[1], (o) => FCS[o.fc].name.split(' · ')[1]],
  ]],
  ['loc', 'Location', [
    ['Origin', (o) => FCS[o.fc].name, (o) => FCS[o.fc].name],
    ['Destination', (o) => `${STATIONS[o.stn].cn} ${o.pin}`, (o) => `${STATIONS[o.stn].cn} ${o.pin}`],
    ['Pickup hub', (o) => (o.hl ? <small>Direct · hub bypassed</small> : HUBS[fcCity(o.fc)].name.replace(' Gateway', '')), (o) => (o.hl ? 'Direct · hub bypassed' : HUBS[fcCity(o.fc)].name.replace(' Gateway', ''))],
    ['Destination hub', (o) => `${HUBS[o.city].name.replace(' Gateway', '')} · ${STATIONS[o.stn].name}`, (o) => `${HUBS[o.city].name.replace(' Gateway', '')} · ${STATIONS[o.stn].name}`],
  ]],
  ['shp', 'Shipment', [
    ['Packages', (o) => o.pcs, (o) => o.pcs],
    ['Actual weight', (o) => `${o.wt} kg`, (o) => o.wt],
    ['Volumetric weight', (o) => `${volWt(o).toFixed(1)} kg`, (o) => volWt(o).toFixed(1)],
    ['Cargo type', cargoType, cargoType],
  ]],
  ['asg', 'Assignment', [
    ['Crew', crewOf, crewOf],
    ['Crew ID', crewIdOf, crewIdOf],
    ['Vehicle', vehicleOf, vehicleOf],
    ['Trip ID', tripIdOf, tripIdOf],
    ['Route ID', routeIdOf, routeIdOf],
  ]],
  ['sla', 'SLA', [
    ['Promised pickup', (o) => fT(o.rEta || o.created + 4 * 3600e3), (o) => fT(o.rEta || o.created + 4 * 3600e3)],
    ['Promised delivery', (o) => fT(o.sla), (o) => fT(o.sla)],
    ['ETA', etaOf, etaOf],
    ['Remaining', (o) => (done(o) ? (o.st === 'DEL' && o.pod ? (o.pod.t <= o.sla ? <span className="text-ok">On time</span> : <span className="text-accent">Late</span>) : '—') : <span className={slaL(o).late ? 'font-semibold text-accent' : ''}>{slaL(o).text}</span>), (o) => (done(o) ? (o.st === 'DEL' && o.pod ? (o.pod.t <= o.sla ? 'On time' : 'Late') : '—') : slaL(o).text)],
  ]],
  ['exe', 'Execution', [
    ['Status', (o) => <StatusBadge st={o.st} />, (o) => ST[o.st][0]],
    ['Substatus', (o) => <small>{substatus(o)}</small>, substatus],
    ['Last scan', (o) => <><span title={o.ev[o.ev.length - 1].note}>{o.ev[o.ev.length - 1].note.length > 48 ? `${o.ev[o.ev.length - 1].note.slice(0, 48)}…` : o.ev[o.ev.length - 1].note}</span><br /><small className="text-muted">{ago(lastEventAt(o))} ago</small></>, (o) => o.ev[o.ev.length - 1].note],
    ['Last location', (o) => <small>{o.ev[o.ev.length - 1].loc}</small>, (o) => o.ev[o.ev.length - 1].loc],
  ]],
  ['pay', 'Payment', [
    ['Mode', (o) => o.pay, (o) => o.pay],
    ['Collection', (o) => (o.cod ? inr(o.cod) : '—'), (o) => o.cod || ''],
    ['Payment status', (o) => <Badge tone={payState(o)[1]}>{payState(o)[0]}</Badge>, (o) => payState(o)[0]],
  ]],
  ['int', 'Integration', [
    ['OMS status', (o) => <small>{omsStatus(o)}</small>, omsStatus],
    ['WMS status', (o) => <small>{wmsStatus(o)}</small>, wmsStatus],
    ['Sync', (o) => <Badge tone={syncState(o)[1]}>{syncState(o)[0]}</Badge>, (o) => syncState(o)[0]],
  ]],
  ['aud', 'Audit', [
    ['Created by', createdBy, createdBy],
    ['Created', (o) => fT(o.created), (o) => fT(o.created)],
    ['Last updated', (o) => fT(lastEventAt(o)), (o) => fT(lastEventAt(o))],
    ['Source', (o) => o.src, (o) => o.src],
  ]],
]
export const DEFAULT_GROUPS = ['id', 'biz', 'loc', 'asg', 'sla', 'exe', 'pay']
