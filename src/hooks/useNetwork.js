// Sample network data filtered by the header scope (business, region, city, hub, date range).
import { useMemo } from 'react'
import { useScope } from '@/context/ScopeContext.jsx'
import { FULFILMENT_CENTRES, REGIONS, STATIONS } from '@/config/scope.js'
import { CH_TO_BIZ, HOUR, NETWORK, fcCity, stationCity } from '@/data/network.js'
import { useStoreVersion } from '@/data/store.js'
import '@/data/hub.js' // derives bags and trips from the sample orders

export function rangeOK(rng, t) {
  const d0 = new Date() // today as of now (artifact rngOK), not as of page load
  d0.setHours(0, 0, 0, 0)
  const t0 = d0.getTime()
  const day = 24 * HOUR
  return { all: true, today: t >= t0, yday: t >= t0 - day && t < t0, '7d': t >= t0 - 6 * day, '30d': t >= t0 - 29 * day }[rng] ?? true
}

export function useNetwork() {
  const { scope } = useScope()
  const version = useStoreVersion()
  const today = new Date().toDateString() // re-filter after midnight
  return useMemo(() => {
    const cityOK = (h) => (!scope.city || h === scope.city) && (!scope.reg || REGIONS[scope.reg].cities.includes(h))
    const bizOK = (ch) => !scope.biz || CH_TO_BIZ[ch] === scope.biz
    const inScope = (o) => {
      if (!bizOK(o.ch) || !rangeOK(scope.rng, o.created)) return false
      if (scope.hub) return o.stn === scope.hub || o.fc === scope.hub
      return cityOK(o.city) || cityOK(fcCity(o.fc))
    }
    const orders = NETWORK.orders.filter(inScope)
    const ids = new Set(orders.map((o) => o.id))
    const tripTo = (t) => (STATIONS[t.to] ? stationCity(t.to) : t.to)
    return {
      scope,
      cityOK,
      orders,
      // Trips still planned or on the road always count; finished trips only inside the date range.
      trips: NETWORK.trips.filter((t) => (cityOK(t.from) || cityOK(tripTo(t))) && (t.st !== 'Arrived' || rangeOK(scope.rng, t.arr ?? t.dep ?? 0))),
      drs: NETWORK.drs.filter((d) => d.ids.some((i) => ids.has(i))),
      returns: NETWORK.returns.filter(
        (r) => bizOK(r.ch) && (scope.hub ? r.stn === scope.hub || r.fc === scope.hub : cityOK(stationCity(r.stn)) || cityOK(fcCity(r.fc))),
      ),
      transfers:
        scope.biz && scope.biz !== 'ful' ? [] : NETWORK.transfers.filter((x) => cityOK(fcCity(x.from)) || cityOK(fcCity(x.to))),
      // A fulfilment centre as hub covers every station in its city.
      stations: Object.keys(STATIONS).filter((k) =>
        scope.hub ? k === scope.hub || (FULFILMENT_CENTRES[scope.hub] && stationCity(k) === FULFILMENT_CENTRES[scope.hub].city) : cityOK(stationCity(k)),
      ),
    }
  }, [scope, version, today])
}
