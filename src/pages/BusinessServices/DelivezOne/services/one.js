// Delivez One: personal deliveries booked by individuals. The form changes with the service; a
// courier between two PIN codes goes direct inside a city or through the hub network between cities.
import { STATIONS, stationOfPin } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { route } from '@/pages/OrderToDelivery/RoutingEngine/services/routing.js'

export const SERVICES = ['Courier', 'Forgot Something', 'Return Pickup', 'Airport Luggage']
export const ONEF = {
  Courier: [['snd', 'Sender name and phone'], ['spin', 'Sender PIN code'], ['rcv', 'Receiver name and phone'], ['rpin', 'Receiver PIN code'], ['parcel', 'Parcel contents'], ['kg', 'Weight (kg)'], ['dims', 'Dimensions (cm)'], ['val', 'Declared value (₹)']],
  'Forgot Something': [['item', 'Item description'], ['cc', 'Collection contact and phone'], ['from', 'Collect from'], ['to', 'Deliver to'], ['urg', 'Urgency'], ['vfy', 'Verification (who confirms at collection)']],
  'Return Pickup': [['rma', 'Return authorisation number'], ['item', 'Item'], ['cond', 'Item condition'], ['from', 'Pickup address'], ['dest', 'Return destination']],
  'Airport Luggage': [['flt', 'Flight reference'], ['bags', 'Baggage count'], ['from', 'Pickup address or airport'], ['to', 'Deliver to'], ['idt', 'Handover identity (ID type and last 4 digits)']],
}
export const SELECTS = { urg: ['Within 60 minutes', 'Within 2 hours', 'Today'], cond: ['Unused, sealed', 'Opened, unused', 'Used', 'Damaged'] }
export const NUMS = ['kg', 'val', 'bags']
export const MAX_BAGS = 20
export const PINS = ['spin', 'rpin']
export const ONE_UI = { sv: 'Courier', f: null }
export const ONEB = []

// Empty form for a service. Fields are stored in the order they are filled, and an untouched select
// (urgency, condition) shows its first option without being stored, as on the artifact.
export const newForm = () => ({})
export const form = () => (ONE_UI.f ??= newForm(ONE_UI.sv))

export function oneRoute(svc, f) {
  if (svc !== 'Courier') return svc === 'Airport Luggage' ? 'Direct airport–address run' : 'Direct local run'
  const a = stationOfPin(f.spin)
  const z = stationOfPin(f.rpin)
  if (!a || !z) return 'PIN code not serviceable'
  const ha = STATIONS[a].city
  const hz = STATIONS[z].city
  if (ha === hz) return `Direct local route · ${STATIONS[a].name} → ${STATIONS[z].name}, no hubs`
  const r = route(ha, hz)
  return `Pan-India multi-hub route · ${r.p.join(' → ')} · about ${Math.round(r.h + 8)} h`
}

export function book() {
  const sv = ONE_UI.sv
  const f = form()
  const miss = ONEF[sv].filter(([k]) => !SELECTS[k] && !String(f[k] ?? '').trim())
  if (miss.length) return { err: `Fill: ${miss.map((x) => x[1]).join(', ')}` }
  const r = oneRoute(sv, f)
  if (sv === 'Courier' && /not serviceable/.test(r)) return { err: 'A PIN code is not serviceable' }
  if (sv === 'Airport Luggage') {
    const n = Number(f.bags)
    if (!Number.isInteger(n) || n < 1 || n > MAX_BAGS) return { err: `Baggage count must be 1 to ${MAX_BAGS}` }
  }
  const id = `ON${9101 + ONEB.length}`
  const b = { id, svc: sv, f: { ...f }, t: Date.now(), st: 'Booked', route: r }
  if (sv === 'Airport Luggage') b.tags = Array.from({ length: Number(f.bags) }, (_, i) => `DZL-${id.slice(2)}-${i + 1}`)
  ONEB.push(b)
  ONE_UI.f = null
  bump()
  return { msg: `${id} booked · ${r}` }
}
