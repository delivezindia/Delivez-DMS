// Sample fleet: each rider's own vehicle plus shared station vehicles. Used by pickup and dispatch screens.
import { STATIONS } from '@/config/scope.js'
import { RIDERS } from './network.js'

const PLATE = { BLR: 'KA', BOM: 'MH', DEL: 'DL', HYD: 'TS', MAA: 'TN', CCU: 'WB', NAG: 'MH' }
const VTYPES = [['Two-wheeler', 20], ['Electric cargo loader', 500], ['Two-wheeler', 20]]

export const FLEET = Object.keys(STATIONS).flatMap((k, i) => {
  const pre = PLATE[STATIONS[k].city]
  return [
    ...RIDERS[k].map((who, j) => ({ id: `${pre} ${String(10 + i).padStart(2, '0')} EV ${4100 + i * 10 + j}`, t: VTYPES[j][0], cap: VTYPES[j][1], st: 'Active', who, base: k })),
    { id: `${pre} ${String(10 + i).padStart(2, '0')} MT ${7200 + i}`, t: 'Mini-truck', cap: 1200, st: 'Active', who: '', base: k },
    { id: `${pre} ${String(10 + i).padStart(2, '0')} CL ${8300 + i}`, t: 'Cargo three-wheeler', cap: 600, st: i % 3 === 0 ? 'Maintenance' : 'Active', who: '', base: k },
  ]
})

export const stationVehicles = (k) => FLEET.filter((f) => f.base === k)
export const riderVehicle = (r) => FLEET.find((f) => f.who === r)
export const vehicleOk = (f, wt) => !!f && f.st === 'Active' && (f.cap || 0) >= wt

// Shared with Fleet Management: breakdown reports (read by Live tracking alerts) and the vehicle
// opened in Fleet › Vehicle details (set from the Live map drawer).
export const BREAKDOWNS = []
export const FLEET_UI = { vd: '', cls: '' }
