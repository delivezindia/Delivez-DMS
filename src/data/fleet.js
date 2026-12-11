// Fleet exactly as the artifact builds it: fleet() (each rider's two-wheeler, one Tata Ace per
// station, every trip vehicle) followed by fleetMig() (company EV cargo loader and Cargo 3W per
// station, a reefer and a specialised van per fulfilment centre). Used by every vehicle screen.
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { NETWORK, RIDERS, VCAP } from './network.js'

const SC = { BLR: 'KA', BOM: 'MH', DEL: 'HR', HYD: 'TS', MAA: 'TN', CCU: 'WB', NAG: 'MH' }
const XCAP = { 'EV cargo loader': 500, 'Cargo 3W': 600, 'Reefer 14 ft': 2500, 'Medical van': 800, 'Secure van': 1000, 'Fragile-cargo van': 1200 }
const hr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return ((h >>> 0) % 10000) / 10000 }
const fl = Math.floor
const ymd = (t) => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
const dt = (o) => ymd(Date.now() + o * 864e5)

function build() {
  const F = []
  const seen = new Set()
  Object.keys(STATIONS).forEach((k) => {
    const sc = SC[STATIONS[k].city]
    RIDERS[k].forEach((r) => {
      const h = hr(r + k)
      const ev = h < 0.5
      F.push({ id: `${sc} ${String(1 + fl(h * 50)).padStart(2, '0')} ${ev ? 'EV' : 'HK'} ${1000 + fl(h * 8999)}`, t: ev ? 'EV scooter' : 'Motorbike', cap: 20, own: 'Company (Delivez)', base: k, who: r, odo: Math.round(4000 + h * 30000), next: Math.round(4000 + h * 30000 + 200 + hr(r) * 2800), ins: dt(Math.round(-5 + h * 360)), fit: dt(Math.round(30 + h * 700)), st: 'Active' })
    })
    F.push({ id: `${sc} ${10 + fl(hr(k) * 40)} TA ${2000 + fl(hr(`${k}v`) * 7000)}`, t: 'Tata Ace', cap: 750, own: 'Dedicated', base: k, who: '', odo: Math.round(30000 + hr(k) * 60000), next: Math.round(30000 + hr(k) * 60000 + hr(`${k}n`) * 4000), ins: dt(Math.round(20 + hr(`${k}i`) * 300)), fit: dt(Math.round(-3 + hr(`${k}f`) * 400)), st: 'Active' })
  })
  NETWORK.trips.forEach((t) => {
    if (seen.has(t.veh)) return
    seen.add(t.veh)
    const h = hr(t.veh)
    F.push({ id: t.veh, t: t.vt, cap: VCAP[t.vt] || 5000, own: h < 0.5 ? 'Dedicated' : 'Market (spot)', base: t.from, who: t.drv, odo: Math.round(80000 + h * 300000), next: Math.round(80000 + h * 300000 + hr(`${t.veh}n`) * 9000), ins: dt(Math.round(10 + h * 300)), fit: dt(Math.round(15 + h * 500)), st: 'Active' })
  })
  Object.keys(STATIONS).forEach((k) => {
    const sc = SC[STATIONS[k].city]
    ;[['EV cargo loader', 'EL'], ['Cargo 3W', 'CL']].forEach(([t, c]) => {
      const h = hr(k + t)
      F.push({ id: `${sc} ${String(10 + fl(h * 80))} ${c} ${1000 + fl(h * 8999)}`, t, cap: XCAP[t], own: 'Company (Delivez)', base: k, who: '', odo: Math.round(5000 + h * 40000), next: Math.round(5000 + h * 40000 + 300 + hr(`${k + t}n`) * 3000), ins: dt(Math.round(15 + h * 340)), fit: dt(Math.round(40 + h * 600)), st: 'Active' })
    })
  })
  Object.keys(FCS).forEach((k, i) => {
    const h0 = FCS[k].city
    ;['Reefer 14 ft', ['Medical van', 'Secure van', 'Fragile-cargo van'][i % 3]].forEach((t) => {
      const h = hr(k + t)
      F.push({
        id: `${SC[h0]} ${String(10 + fl(h * 80))} ${t[0]}V ${1000 + fl(h * 8999)}`, t, cap: XCAP[t], own: 'Dedicated', base: h0, who: '', odo: Math.round(20000 + h * 90000), next: Math.round(20000 + h * 90000 + hr(`${k + t}n`) * 6000), ins: dt(Math.round(-4 + h * 300)), fit: dt(Math.round(20 + h * 500)), st: 'Active',
        spec: t === 'Reefer 14 ft' ? '2–8 °C · temperature logger' : t === 'Medical van' ? 'Medical · cold box and spill kit' : t === 'Secure van' ? 'Secure · GPS lock, armed escort' : 'Fragile · air suspension, racking',
      })
    })
  })
  return F
}
export const FLEET = build()
export const isTwoWheeler = (f) => f.t === 'EV scooter' || f.t === 'Motorbike'

export const stationVehicles = (k) => FLEET.filter((f) => f.base === k)
export const riderVehicle = (r) => FLEET.find((f) => f.who === r)
export const vehicleOk = (f, wt) => !!f && f.st === 'Active' && (f.cap || 0) >= wt

// Shared with Fleet Management: breakdown reports (read by Live tracking alerts) and the vehicle
// opened in Fleet › Vehicle details (set from the Live map drawer).
export const BREAKDOWNS = []
export const FLEET_UI = { vd: '', cls: '' }
