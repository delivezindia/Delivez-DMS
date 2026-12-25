import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { RIDERS } from '@/data/network.js'
import { riderVehicle, vehicleOk } from '@/data/fleet.js'
import { MERCHANT, crewLoad, pkStat, pkVehicles } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, Field, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { CargoCell, PickupBadge, usePickups } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LivePickupDashboard } from './components/LivePickups.jsx'

const STATS = ['Pending', 'Assigned', 'Completed', 'Missed']

function SamplePickupDashboard({ readOnly }) {
  const { pickups, stations } = usePickups()
  const toast = useToast()
  const [f, setF] = useState({ stn: '', st: '', mer: '' })
  const mers = [...new Set(pickups.map((p) => p.mer))].sort()
  // A filter that no longer fits the header scope is ignored.
  const stn = stations.includes(f.stn) ? f.stn : ''
  const mer = mers.includes(f.mer) ? f.mer : ''
  const rows = pickups.filter((p) => (!stn || p.stn === stn) && (!f.st || pkStat(p) === f.st) && (!mer || p.mer === mer))
  const count = (s, L = pickups) => L.filter((p) => pkStat(p) === s).length

  const allocate = () => {
    let n = 0
    let skipped = 0
    pickups.filter((p) => p.st === 'Requested' && p.ap && !MERCHANT.hold[p.mer]).forEach((p) => {
      const riders = [...RIDERS[p.stn]].sort((a, b) => crewLoad(a, p.stn) - crewLoad(b, p.stn))
      const own = riders.find((x) => vehicleOk(riderVehicle(x), p.wt))
      const big = pkVehicles(p.stn).find((x) => !x.who && vehicleOk(x, p.wt))
      if (!own && !big) return skipped++
      Object.assign(p, { r: own || riders[0], v: own ? riderVehicle(own).id : big.id, st: 'Assigned' })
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
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.href = url
    a.download = 'pickups.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    toast('Pickups exported')
  }
  const sel = (k, label, opts, value) => (
    <Field label={label}>
      <select className={inputCls} value={value} onChange={(e) => setF({ ...f, [k]: e.target.value })}>
        <option value="">All</option>
        {opts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </Field>
  )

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
        <div className="grid grid-cols-1 gap-x-3 md:grid-cols-3">
          {sel('stn', 'Station', stations.map((k) => [k, STATIONS[k].name]), stn)}
          {sel('st', 'Status', STATS.map((s) => [s, s]), f.st)}
          {sel('mer', 'Merchant', mers.map((m) => [m, m]), mer)}
        </div>
        <p className="text-[13.5px] text-muted">Allocate pending gives each approved pickup to the station crew member with the fewest pickups and a vehicle big enough for the load. Held merchants are skipped.</p>
      </Card>
      <Card title="By station">
        <Table cols={['Station', 'Pending#', 'Assigned#', 'Completed#', 'Missed#', 'Packages#']}>
          {stations.map((k) => {
            const L = pickups.filter((p) => p.stn === k)
            return (
              <tr key={k}>
                <Td>{STATIONS[k].name}</Td>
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
                <Td>{p.r ? <>{p.r}<br /><small className="font-mono text-muted">{p.v || ''}</small></> : '—'}</Td>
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

// api mode: the same screen on the server's pickups
export default function PickupDashboard(props) {
  return USE_API ? <LivePickupDashboard {...props} /> : <SamplePickupDashboard {...props} />
}
