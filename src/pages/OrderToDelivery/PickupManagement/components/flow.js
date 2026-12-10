// Pickup actions that also move the linked merchant orders through Delivery Management
// readiness (RDS.Merchant: ready to ship → pickup rider assigned → collected at the origin hub).
import { STATIONS } from '@/config/scope.js'
import { NETWORK, fcCity } from '@/data/network.js'
import { vehicleOk } from '@/data/fleet.js'
import { assignBlock, merOf, vehicleById } from '@/data/pickups.js'
import { RDS, readyStep } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'

// Merchant-shipped orders waiting on this pickup's merchant in the pickup's city (matched by name).
export const pkOrders = (p) => {
  const c = STATIONS[p.stn]?.city
  return NETWORK.orders.filter((o) => o.st === 'NEW' && o.rdm === 'Merchant' && o.vld && merOf(o) === p.mer && (o.city === c || fcCity(o.fc) === c))
}

// Advances linked orders that already reached step `from` up to step `to`. Returns how many moved.
const advance = (p, from, to) => {
  let n = 0
  pkOrders(p).forEach((o) => {
    if ((o.rd ?? 0) < from) return
    let moved = false
    while ((o.rd ?? 0) < Math.min(to, RDS.Merchant.length)) {
      readyStep(o)
      moved = true
    }
    if (moved) n++
  })
  return n
}

// Merchant confirms packed and labelled. A reserved crew from a recurring schedule is then assigned.
export function markReady(p) {
  p.ready = true
  advance(p, 0, 1)
  if (p.st === 'Requested' && p.resv && !assignBlock(p) && vehicleOk(vehicleById(p.resv.v), p.wt)) {
    assignPickup(p, p.resv.r, p.resv.v)
    return true
  }
  return false
}

export function assignPickup(p, r, v) {
  Object.assign(p, { r, v, st: 'Assigned' })
  advance(p, 1, 2)
}

// Handover at the origin hub completes merchant readiness for the linked orders.
export const collectOrders = (p) => advance(p, 2, 3)
