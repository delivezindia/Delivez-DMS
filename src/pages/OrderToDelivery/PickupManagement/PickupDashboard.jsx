import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { RIDERS } from '@/data/network.js'
import { riderVehicle, stationVehicles, vehicleOk } from '@/data/fleet.js'
import { assignBlock, crewLoad, day0, dayLabel, pkStat } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { CargoCell, PickupBadge, usePickups } from './components/parts.jsx'
import { assignPickup } from './components/flow.js'

const STATS = ['Pending', 'Assigned', 'Completed', 'Missed']
const selCls = 'min-h-[42px] flex-[1_1_160px] rounded-lg border-[1.5px] border-line bg-white px-2.5'
const isToday = (p) => p.date >= day0() && p.date < day0(1)
// Pickups still counted as expected packages (failed and cancelled ones are not).
const live = (p) => !['Failed', 'Cancelled'].includes(p.st)

export default function PickupDashboard({ readOnly }) {
  const { pickups, stations } = usePickups()
  const toast = useToast()
  const [f, setF] = useState({ stn: '', st: '', mer: '' })
  const today = pickups.filter(isToday)
  const later = pickups.filter((p) => p.date >= day0(1) && live(p))
  const mers = [...new Set(today.map((p) => p.mer))].sort()
  // Filters that no longer fit the header scope are ignored (and shown as "All").
  const stn = stations.includes(f.stn) ? f.stn : ''
  const mer = mers.includes(f.mer) ? f.mer : ''
  const rows = today.filter((p) => (!stn || p.stn === stn) && (!f.st || pkStat(p) === f.st) && (!mer || p.mer === mer))
  const count = (s, L = today) => L.filter((p) => pkStat(p) === s).length
  const pkgs = (L) => L.filter(live).reduce((a, p) => a + p.pk, 0)
  const toAllocate = pickups.filter((p) => p.st === 'Requested' && !p.bulk && !assignBlock(p))

  const allocate = () => {
    let n = 0
    let skipped = 0
    toAllocate.forEach((p) => {
      const riders = [...RIDERS[p.stn]].sort((a, b) => crewLoad(a, p.stn) - crewLoad(b, p.stn))
      let r = riders.find((x) => vehicleOk(riderVehicle(x), p.wt))
      let v = r && riderVehicle(r)
      if (!r) {
        v = stationVehicles(p.stn).find((x) => !x.who && vehicleOk(x, p.wt))
        r = v && riders[0]
      }
      if (!r) return skipped++
      assignPickup(p, r, v.id)
      n++
    })
    bump()
    toast(`${plural(n, 'pickup')} allocated${skipped ? ` · ${skipped} need a bigger vehicle` : ''}`, skipped > 0 && n === 0)
  }

  const exportCsv = () => {
    const head = ['Pickup', 'Merchant', 'Station', 'Date', 'Window', 'Packages', 'Weight kg', 'Cargo', 'Crew', 'Vehicle', 'Status']
    const lines = rows.map((p) => [p.id, p.mer, STATIONS[p.stn].name, dayLabel(p.date), p.win, p.pk, p.wt, p.cargo, p.r, p.v, pkStat(p)])
    const csv = [head, ...lines].map((r) => r.map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
    const a = document.createElement('a')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.href = url
    a.download = 'pickups.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    toast(`${plural(rows.length, 'pickup')} exported`)
  }

  return (
    <>
      <PageHead
        title="Pickup dashboard"
        sub="Today’s merchant pickups across your stations: pending, assigned, completed and missed."
        actions={
          <>
            {!readOnly && (
              <Button variant="yellow" onClick={allocate} disabled={!toAllocate.length} title={toAllocate.length ? '' : 'No approved, packed pickups are waiting for a crew'}>
                Allocate pending{toAllocate.length ? ` (${toAllocate.length})` : ''}
              </Button>
            )}
            <Button onClick={exportCsv} disabled={!rows.length}>Export</Button>
          </>
        }
      />
      <Kpis
        items={[
          { v: count('Pending'), l: 'Pending', to: '/pickup-management/pickup-requests' },
          { v: count('Assigned'), l: 'Assigned', to: '/pickup-management/pickup-verification' },
          { v: count('Completed'), l: 'Completed', to: '/pickup-management/first-mile-collection' },
          { v: count('Missed'), l: 'Missed', tone: count('Missed') ? 'r' : '', to: '/pickup-management/failed-pickups' },
          { v: pkgs(today), l: 'Packages expected today', sub: later.length ? `${plural(later.length, 'pickup')} booked for later days` : '' },
        ]}
      />
      <Card>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Station" className={selCls} value={stn} onChange={(e) => setF({ ...f, stn: e.target.value })}>
            <option value="">All stations</option>
            {stations.map((k) => <option key={k} value={k}>{STATIONS[k].name}</option>)}
          </select>
          <select aria-label="Status" className={selCls} value={f.st} onChange={(e) => setF({ ...f, st: e.target.value })}>
            <option value="">All statuses</option>
            {[...STATS, 'Rescheduled', 'Cancelled'].map((s) => <option key={s}>{s}</option>)}
          </select>
          <select aria-label="Merchant" className={selCls} value={mer} onChange={(e) => setF({ ...f, mer: e.target.value })}>
            <option value="">All merchants</option>
            {mers.map((m) => <option key={m}>{m}</option>)}
          </select>
        </div>
        <p className="mt-2 text-[13.5px] text-muted">
          Allocate pending gives each approved, packed pickup to the station crew member with the fewest pickups and a vehicle big enough for the load. Held merchants, bulk-run pickups and windows that have ended are skipped. The filters apply to the list below; the tiles and station table show all of today.
        </p>
      </Card>
      <Card title="By station">
        {stations.length ? (
          <Table cols={['Station', 'Pending#', 'Assigned#', 'Completed#', 'Missed#', 'Packages#']}>
            {stations.map((k) => {
              const L = today.filter((p) => p.stn === k)
              return (
                <tr key={k}>
                  <Td><b>{STATIONS[k].name}</b></Td>
                  {STATS.map((s) => <Td key={s} num className={s === 'Missed' && count(s, L) ? 'font-semibold text-accent' : ''}>{count(s, L)}</Td>)}
                  <Td num>{pkgs(L)}</Td>
                </tr>
              )
            })}
          </Table>
        ) : (
          <Empty>No delivery stations in this scope. Pickups belong to delivery stations, so choose a city or a station in the header.</Empty>
        )}
      </Card>
      <Card title={`${plural(rows.length, 'pickup')} today`}>
        {rows.length ? (
          <Table cols={['Pickup', 'Merchant', 'Station', 'Window', 'Cargo', 'Crew and vehicle', 'Status']}>
            {rows.map((p) => (
              <tr key={p.id}>
                <Td className="font-mono">{p.id}</Td>
                <Td><b>{p.mer}</b></Td>
                <Td>{STATIONS[p.stn].name}</Td>
                <Td>{p.win}</Td>
                <Td><CargoCell p={p} /></Td>
                <Td>{p.r ? <>{p.r}<br /><small className="font-mono text-muted">{p.v}</small></> : '—'}</Td>
                <Td><PickupBadge p={p} /></Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No pickups match these filters</Empty>
        )}
      </Card>
    </>
  )
}
