// Column groups for the All deliveries table: [key, group label, [[column label, cell(o), csv(o)]]]
import { FULFILMENT_CENTRES as FCS, STATIONS, CITIES } from '@/config/scope.js'
import { HUBS, NETWORK, ST, fcCity } from '@/data/network.js'
import { Badge, StatusBadge } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { LC, RDS, ago, isTerminal, lastEventAt, lcStage, slaLeft } from '../services/lifecycle.js'
import { ServiceChips, ShipLink } from './parts.jsx'

const MERCHANTS = ['Urban Pantry', 'Saffron Kitchenware', 'Indigo Threads', 'Kaveri Crafts', 'Pixel Gadgets', 'Trailhead Sports']
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
export const merchantOf = (o) => (o.ch === 'B2B' ? '—' : MERCHANTS[hash(o.id) % MERCHANTS.length])
export const deliveryId = (o) => `DL${o.id.replace(/\D/g, '').padStart(7, '0').slice(-7)}`
const VERTICAL = { B2B: 'Biz · B2B', 'E-commerce': 'Express · E-commerce', D2C: 'One · D2C' }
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
export const crewIdOf = (o) => (crewOf(o) === '—' ? '—' : `EMP-${1000 + (hash(crewOf(o)) % 9000)}`)
export const routeIdOf = (o) => (runOf(o) ? `RT-${o.stn.split('-')[1]}-${runOf(o).id.slice(-3)}` : '—')
export const etaOf = (o) => (isTerminal(o) ? '—' : fT(Math.max(Date.now() + 3600e3, o.sla - 2 * 3600e3)))
export const wmsStatus = (o) =>
  o.rdm !== 'WMS' ? 'Merchant pickup' : o.st === 'CXL' ? 'Cancelled' : o.st === 'NEW' ? (o.blk ? 'Inventory block' : o.rd ? RDS.WMS[Math.min(o.rd, RDS.WMS.length) - 1] : 'Awaiting pick') : 'Dispatched'
export const cargoType = (o) => (o.val > 50000 ? 'High value' : o.ch === 'B2B' ? 'B2B palletised' : o.qc ? 'Serialised electronics' : /HM-|GR-/.test(o.items?.[0]?.sku) ? 'Bulky / grocery' : 'General')
export const syncState = (o) => {
  const h = hash(o.id + 'sync') % 100
  return h < 4 ? ['Failed', 'r'] : h < 9 ? ['Out of sync', 'y'] : ['Synced', 'g']
}
export function payState(o) {
  if (o.pay === 'Prepaid') return ['Paid', 'g']
  if (o.pay === 'COD' && ['RTO', 'CXL', 'CON', 'SPL'].includes(o.st) && !o.pod) return ['Not collected', 'n']
  if (o.pay === 'Credit') return o.bill ? ['Invoiced', 'g'] : ['On account', 'n']
  if (!o.pod) return ['To collect', 'y']
  if (o.pod.pm !== 'Cash') return [`${o.pod.pm} received`, 'g']
  if (o.cls) return ['Settled', 'g']
  return runOf(o)?.st === 'Closed' ? ['Handed in', 'g'] : ['With rider', 'y']
}
export const substatus = (o) => (o.blk ? 'Inventory block' : o.hold ? 'On hold' : o.st === 'NDR' ? o.ndr?.r : lcStage(o) > 8 ? ({ CXL: 'Cancelled', CON: 'Consolidated', SPL: 'Split' }[o.st] ?? 'Closed') : LC[lcStage(o)][0])
export const crewOf = (o) => o.rider || (['MAN', 'LH'].includes(o.st) && tripOf(o)?.drv) || '—'

export const GROUPS = [
  ['id', 'Identification', [
    ['Delivery ID', (o) => <span className="font-mono">{deliveryId(o)}</span>, deliveryId],
    ['Shipment ID', (o) => <span className="font-mono">{o.id}</span>, (o) => o.id],
    ['Order ID', (o) => o.ref, (o) => o.ref],
    ['AWB', (o) => (o.awb ? <ShipLink o={o} /> : <small className="text-muted">Not created</small>), (o) => o.awb || ''],
    ['Reference', (o) => o.inv || '—', (o) => o.inv],
  ]],
  ['biz', 'Business', [
    ['Vertical', (o) => VERTICAL[o.ch], (o) => VERTICAL[o.ch]],
    ['Service', (o) => <ServiceChips o={o} />, (o) => o.opt],
    ['Client', (o) => (o.ch === 'B2B' ? o.cust : 'Delivez marketplace'), (o) => (o.ch === 'B2B' ? o.cust : 'Delivez marketplace')],
    ['Merchant', merchantOf, merchantOf],
    ['Branch', (o) => FCS[o.fc].name.split(' · ')[1], (o) => FCS[o.fc].name.split(' · ')[1]],
  ]],
  ['loc', 'Location', [
    ['Origin', (o) => FCS[o.fc].name, (o) => FCS[o.fc].name],
    ['Destination', (o) => `${CITIES[o.city]} ${o.pin}`, (o) => `${CITIES[o.city]} ${o.pin}`],
    ['Pickup hub', (o) => HUBS[fcCity(o.fc)].name.replace(' Gateway', ''), (o) => HUBS[fcCity(o.fc)].name],
    ['Destination hub', (o) => `${HUBS[o.city].name.replace(' Gateway', '')} · ${STATIONS[o.stn].name}`, (o) => STATIONS[o.stn].name],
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
    ['Promised pickup', (o) => fT(o.created + 4 * 3600e3), (o) => fT(o.created + 4 * 3600e3)],
    ['Promised delivery', (o) => fT(o.sla), (o) => fT(o.sla)],
    ['ETA', etaOf, etaOf],
    ['Remaining', (o) => (o.st === 'DEL' ? (o.pod.t <= o.sla ? <Badge tone="g">On time</Badge> : <Badge tone="r">Late</Badge>) : isTerminal(o) ? '—' : <span className={slaLeft(o).late ? 'font-semibold text-accent' : ''}>{slaLeft(o).text}</span>), (o) => (isTerminal(o) ? '' : slaLeft(o).text)],
  ]],
  ['exe', 'Execution', [
    ['Status', (o) => <StatusBadge st={o.st} />, (o) => ST[o.st][0]],
    ['Substatus', substatus, substatus],
    ['Last scan', (o) => <><span title={o.ev[o.ev.length - 1].note}>{o.ev[o.ev.length - 1].note.length > 48 ? `${o.ev[o.ev.length - 1].note.slice(0, 47)}…` : o.ev[o.ev.length - 1].note}</span><br /><small className="text-muted">{ago(lastEventAt(o))} ago</small></>, (o) => o.ev[o.ev.length - 1].note],
    ['Last location', (o) => o.ev[o.ev.length - 1].loc, (o) => o.ev[o.ev.length - 1].loc],
  ]],
  ['pay', 'Payment', [
    ['Mode', (o) => o.pay, (o) => o.pay],
    ['Collection', (o) => (o.cod ? inr(o.cod) : '—'), (o) => o.cod || ''],
    ['Payment status', (o) => <Badge tone={payState(o)[1]}>{payState(o)[0]}</Badge>, (o) => payState(o)[0]],
  ]],
  ['int', 'Integration', [
    ['OMS status', (o) => (o.st === 'NEW' ? 'Order confirmed' : `${ST[o.st][0]} sent`), (o) => (o.st === 'NEW' ? 'Order confirmed' : ST[o.st][0])],
    ['WMS status', wmsStatus, wmsStatus],
    ['Sync', (o) => <Badge tone={syncState(o)[1]}>{syncState(o)[0]}</Badge>, (o) => syncState(o)[0]],
  ]],
  ['aud', 'Audit', [
    ['Created by', (o) => (o.via ? 'Ops user' : `${o.src} integration`), (o) => (o.via ? 'Ops user' : `${o.src} integration`)],
    ['Created', (o) => fT(o.created), (o) => fT(o.created)],
    ['Last updated', (o) => fT(lastEventAt(o)), (o) => fT(lastEventAt(o))],
    ['Source', (o) => o.src, (o) => o.src],
  ]],
]
export const DEFAULT_GROUPS = ['id', 'biz', 'loc', 'asg', 'sla', 'exe', 'pay']
