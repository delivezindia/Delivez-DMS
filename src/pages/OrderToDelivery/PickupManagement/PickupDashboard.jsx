import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { RIDERS } from '@/data/network.js'
import { riderVehicle, stationVehicles, vehicleOk } from '@/data/fleet.js'
import { MERCHANT, crewLoad, pkStat } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { CargoCell, PickupBadge, usePickups } from './components/parts.jsx'

const STATS = ['Pending', 'Assigned', 'Completed', 'Missed']
const selCls = 'min-h-[42px] flex-[1_1_160px] rounded-lg border-[1.5px] border-line bg-white px-2.5'

export default function PickupDashboard({ readOnly }) {
  const { pickups, stations } = usePickups()
  const toast = useToast()
  const [f, setF] = useState({ stn: '', st: '', mer: '' })
  const rows = pickups.filter((p) => (!f.stn || p.stn === f.stn) && (!f.st || pkStat(p) === f.st) && (!f.mer || p.mer === f.mer))
  const count = (s, L = pickups) => L.filter((p) => pkStat(p) === s).length

  const allocate = () => {
    let n = 0
    let skipped = 0
    pickups.filter((p) => p.st === 'Requested' && p.ap && !MERCHANT.hold[p.mer]).forEach((p) => {
      const riders = [...RIDERS[p.stn]].sort((a, b) => crewLoad(a, p.stn) - crewLoad(b, p.stn))
      let r = riders.find((x) => vehicleOk(riderVehicle(x), p.wt))
      let v = r && riderVehicle(r)
      if (!r) {
        v = stationVehicles(p.stn).find((x) => !x.who && vehicleOk(x, p.wt))
        r = v && riders[0]
      }
      if (!r) return skipped++
      Object.assign(p, { r, v: v.id, st: 'Assigned' })
      n++
    })
    bump()
    toast(`${plural(n, 'pickup')} allocated${skipped ? ` · ${skipped} need a bigger vehicle` : ''}`, skipped > 0 && n === 0)
  }

  const exportCsv = () => {
    const head = ['Pickup', 'Merchant', 'Station', 'Window', 'Packages', 'Weight kg', 'Cargo', 'Crew', 'Vehicle', 'Status']
    const lines = rows.map((p) => [p.id, p.mer, STATIONS[p.stn].name, p.win, p.pk, p.wt, p.cargo, p.r, p.v, pkStat(p)])
    const csv = [head, ...lines].map((r) => r.map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.download = 'pickups.csv'
    a.click()
    toast('Pickups exported')
  }

  return (
    <>
      <PageHead
        title="Pickup dashboard"
        sub="Today’s merchant pickups across your stations: pending, assigned, completed and missed."
        actions={
          <>
            {!readOnly && <Button variant="yellow" onClick={allocate}>Allocate pending</Button>}
            <Button onClick={exportCsv}>Export</Button>
          </>
        }
      />
      <Kpis
        items={[
          { v: count('Pending'), l: 'Pending', to: '/pickup-management/pickup-requests' },
          { v: count('Assigned'), l: 'Assigned', to: '/pickup-management/pickup-verification' },
          { v: count('Completed'), l: 'Completed' },
          { v: count('Missed'), l: 'Missed', tone: count('Missed') ? 'r' : '', to: '/pickup-management/failed-pickups' },
          { v: pickups.filter((p) => p.st !== 'Failed').reduce((a, p) => a + p.pk, 0), l: 'Packages expected' },
        ]}
      />
      <Card>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Station" className={selCls} value={f.stn} onChange={(e) => setF({ ...f, stn: e.target.value })}>
            <option value="">All stations</option>
            {stations.map((k) => <option key={k} value={k}>{STATIONS[k].name}</option>)}
          </select>
          <select aria-label="Status" className={selCls} value={f.st} onChange={(e) => setF({ ...f, st: e.target.value })}>
            <option value="">All statuses</option>
            {STATS.map((s) => <option key={s}>{s}</option>)}
          </select>
          <select aria-label="Merchant" className={selCls} value={f.mer} onChange={(e) => setF({ ...f, mer: e.target.value })}>
            <option value="">All merchants</option>
            {[...new Set(pickups.map((p) => p.mer))].sort().map((m) => <option key={m}>{m}</option>)}
          </select>
        </div>
        <p className="mt-2 text-[13.5px] text-muted">Allocate pending gives each approved pickup to the station crew member with the fewest pickups and a vehicle big enough for the load. Held merchants are skipped.</p>
      </Card>
      <Card title="By station">
        <Table cols={['Station', 'Pending#', 'Assigned#', 'Completed#', 'Missed#', 'Packages#']}>
          {stations.map((k) => {
            const L = pickups.filter((p) => p.stn === k)
            return (
              <tr key={k}>
                <Td><b>{STATIONS[k].name}</b></Td>
                {STATS.map((s) => <Td key={s} num className={s === 'Missed' && count(s, L) ? 'font-semibold text-accent' : ''}>{count(s, L)}</Td>)}
                <Td num>{L.reduce((a, p) => a + p.pk, 0)}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
      <Card title={plural(rows.length, 'pickup')}>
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
