// Address scoring and geocoding (dummy). Used by Address intelligence and by order validation.
import { STATIONS, stationOfPin } from '@/config/scope.js'

export const ADDR_MIN = 75 // lowest score that passes validation without a customer confirmation
export const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const GEO = { BLR: [12.97, 77.59], BOM: [19.08, 72.88], DEL: [28.61, 77.21], HYD: [17.44, 78.39], MAA: [13.08, 80.27], CCU: [22.57, 88.36], NAG: [21.15, 79.09] }
const h01 = (s) => ([...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 10000) / 10000
export const localityOf = (k) => norm(STATIONS[k].area).split(' ')[0]

// { c: [[label, ok, points]], sc, k, lat, lng, conf } — lat/lng are null when the PIN is not served.
export function addrIQ(addr, pin) {
  const a = String(addr ?? '')
  const k = stationOfPin(pin)
  // [check, passed, points, what is missing when it fails]
  const c = [
    ['House or unit number', /^\s*(\d+|unit|shop|plot|flat)/i.test(a), 25, 'house or unit number'],
    ['Street or road', /(road|cross|street|layout|avenue|main|lane|nagar|sector|block)/i.test(a), 25, 'street or road'],
    ['Locality matches PIN', k ? norm(a).includes(localityOf(k)) : false, 25, k ? `locality ${STATIONS[k].area.split(' ')[0]} for ${pin}` : 'locality'],
    ['PIN serviceable', !!k, 25, 'a serviceable PIN'],
  ]
  const sc = c.reduce((s, x) => s + (x[1] ? x[2] : 0), 0)
  const g = k ? GEO[STATIONS[k].city] : null
  return {
    c, sc, k,
    lat: g ? +(g[0] + (h01(a + 'la') - 0.5) * 0.12).toFixed(5) : null,
    lng: g ? +(g[1] + (h01(a + 'ln') - 0.5) * 0.12).toFixed(5) : null,
    conf: !k ? 'Not geocoded' : sc >= 75 ? 'Rooftop' : sc >= 50 ? 'Street' : 'Locality only',
  }
}
export const addrOk = (o) => !!o.aconf || addrIQ(`${o.addr} ${o.pin}`, o.pin).sc >= ADDR_MIN
