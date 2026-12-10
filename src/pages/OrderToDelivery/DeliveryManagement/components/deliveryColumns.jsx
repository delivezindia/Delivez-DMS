// Column groups for the All deliveries table: [key, group label, [[column label, cell(o), csv(o)]]]
import { FULFILMENT_CENTRES as FCS, STATIONS, CITIES } from '@/config/scope.js'
import { CH_TO_BIZ, HUBS, NETWORK, ST, fcCity } from '@/data/network.js'
import { BUSINESSES } from '@/config/scope.js'
import { crewId } from '@/data/hub.js'
import { merOf } from '@/data/pickups.js'
import { Badge, StatusBadge } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { LC, RDS, ago, isTerminal, lastEventAt, lcStage, slaLeft } from '../services/lifecycle.js'
import { ServiceChips, ShipLink } from './parts.jsx'

const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
// Same merchant Pickup Management shows for the order (o.mer when the booking named one).
export const merchantOf = (o) => (o.ch === 'B2B' ? '—' : o.mer ?? merOf(o))
export const deliveryId = (o) => `DL${o.id.replace(/\D/g, '').padStart(7, '0').slice(-7)}`
const vertical = (o) => (BUSINESSES.find((b) => b[0] === CH_TO_BIZ[o.ch])?.[1] ?? o.ch).replace('Delivez ', '')
// Client: the B2B customer, otherwise the merchant account the order belongs to.
export const clientOf = (o) => (o.ch === 'B2B' ? o.cust : merchantOf(o))
const runOf = (o) => NETWORK.drs.find((d) => d.ids.includes(o.id))
const tripOf = (o) => o.trip && NETWORK.trips.find((t) => t.id === o.trip)
export const volWt = (o) => {
  const [l, w, h] = String(o.dims).split(/[×xX*]/).map(Number)
  const v = ((l * w * h) / 5000) * Math.max(1, o.pcs || 1)
  return Number.isFinite(v) ? v : 0
}
export const lrOf = (o) => o.lr || `LR/${o.fc.split('-')[0]}/${400 + (+o.id.replace(/\D/g, '') % 500)}`
// One rider vehicle per rider, with the plate of the station's state (used by every screen).
export const riderVehicle = (o) => (o.rider ? `${HUBS[o.city]?.state[0] ?? 'KA'} 0${hash(o.rider) % 9 + 1} EV ${1000 + (hash(o.rider) % 8999)}` : '')
export const vehicleOf = (o) => riderVehicle(o) || tripOf(o)?.veh || '—'
export const crewIdOf = (o) => (o.rider ? `DZE${10000 + (hash(o.rider) % 89999)}` : ['MAN', 'LH'].includes(o.st) && tripOf(o) ? crewId(tripOf(o)) : '—')
export const routeIdOf = (o) => (runOf(o) ? `RT-${o.stn.split('-')[1]}-${runOf(o).id.slice(-3)}` : '—')
const hm = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
// ETA window: rider pace when out for delivery, otherwise the promise less the buffer.
export const etaOf = (o) => {
  if (isTerminal(o)) return '—'
  const p = o.st === 'OFD' ? Date.now() + 40 * 6e4 : Math.max(Date.now() + 3600e3, o.sla - 2 * 3600e3)
  const today = new Date(p).toDateString() === new Date().toDateString()
  return `${hm(p - 15 * 6e4)}–${hm(p + 25 * 6e4)}${today ? '' : ` · ${new Date(p).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}`}`
}
export const wmsStatus = (o) => (o.src !== 'WMS' && o.rdm !== 'WMS' ? '—' : o.st === 'NEW' ? (o.rd ? RDS.WMS[Math.min(o.rd, RDS.WMS.length) - 1] : 'Awaiting pick') : 'Dispatched')
export const cargoType = (o) => (o.val > 50000 ? 'High value' : o.ch === 'B2B' ? 'B2B palletised' : o.qc ? 'Serialised electronics' : /HM-|GR-/.test(o.items?.[0]?.sku) ? 'Bulky / grocery' : 'General')
export const syncState = (o) => {
  const h = hash(o.id + 'sync') % 100
  return h < 4 ? ['Failed', 'r'] : h < 9 ? ['Out of sync', 'y'] : ['Synced', 'g']
}
export function payState(o) {
  if (o.pay === 'Prepaid') return ['Paid', 'g']
  if (o.pay === 'Credit') return o.bill ? ['Invoiced', 'g'] : ['On account', 'n']
  if (!o.pod) return ['To collect', 'y']
  if (o.pod.pm !== 'Cash') return [`${o.pod.pm} received`, 'g']
  if (o.cls) return ['Settled', 'g']
  return runOf(o)?.st === 'Closed' ? ['Handed in', 'g'] : ['With rider', 'y']
}
export const substatus = (o) => (o.blk ? 'Blocked · WMS' : o.hold ? 'On hold' : o.st === 'NDR' && o.ndr ? o.ndr.r : LC[Math.min(lcStage(o), 8)][0])
export const crewOf = (o) => o.rider || (['MAN', 'LH'].includes(o.st) && tripOf(o)?.drv) || '—'

// Last status DMS sent to OMS (the OMS outbound events), 'Order confirmed' before any.
const OMS_MSG = { RTD: 'Shipment created', MAN: 'Shipment created', LH: 'Shipment dispatched', INB: 'In-transit status', DS: 'In-transit status', HOLD: 'In-transit status', OFD: 'Updated ETA', NDR: 'Delivery failed', DEL: 'Delivered with POD', RTO: 'Return completed' }
export const omsStatus = (o) => OMS_MSG[o.st] ?? 'Order confirmed'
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
    ['Destination', (o) => `${CITIES[o.city]} ${o.pin}`, (o) => `${CITIES[o.city]} ${o.pin}`],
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
    ['Trip ID', (o) => tripOf(o)?.id || runOf(o)?.id || '—', (o) => tripOf(o)?.id || runOf(o)?.id || ''],
    ['Route ID', routeIdOf, routeIdOf],
  ]],
  ['sla', 'SLA', [
    ['Promised pickup', (o) => fT(o.rEta || o.created + 4 * 3600e3), (o) => fT(o.rEta || o.created + 4 * 3600e3)],
    ['Promised delivery', (o) => fT(o.sla), (o) => fT(o.sla)],
    ['ETA', etaOf, etaOf],
    ['Remaining', (o) => (o.st === 'DEL' && o.pod ? (o.pod.t <= o.sla ? <span className="text-ok">On time</span> : <span className="text-accent">Late</span>) : isTerminal(o) ? '—' : <span className={slaLeft(o).late ? 'font-semibold text-accent' : ''}>{slaLeft(o).text}</span>), (o) => (o.st === 'DEL' && o.pod ? (o.pod.t <= o.sla ? 'On time' : 'Late') : isTerminal(o) ? '—' : slaLeft(o).text)],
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
