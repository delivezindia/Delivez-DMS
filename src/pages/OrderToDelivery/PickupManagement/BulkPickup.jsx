import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { RIDERS } from '@/data/network.js'
import { riderVehicle, vehicleOk } from '@/data/fleet.js'
import { BULK_RUNS, MERCHANT, PICKUPS, article, assignBlock, dayLabel, pkStat, vNeed, vehicleById, vehicleFree } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Field, Kpis, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { VehicleOptions, usePickups } from './components/parts.jsx'
import { assignPickup } from './components/flow.js'

const runPickups = (b) => b.ids.map((id) => PICKUPS.find((p) => p.id === id)).filter(Boolean)
const sumWt = (L) => +L.reduce((a, p) => a + p.wt, 0).toFixed(1)
// A run is done when none of its pickups is still open.
const runStatus = (b) => {
  const L = runPickups(b)
  if (b.st !== 'Assigned') return b.st
  if (L.length && L.every((p) => p.st === 'Picked')) return 'Collected'
  if (L.every((p) => !['Requested', 'Assigned'].includes(p.st))) return 'Closed'
  return 'Assigned'
}
const RUN_TONE = { Consolidated: 'y', Assigned: 'b', Collected: 'g', Closed: 'n' }

export default function BulkPickup({ readOnly }) {
  const { pickups, stations } = usePickups()
  const toast = useToast()
  const [dlg, setDlg] = useState(null)
  const [f, setF] = useState({})
  const [err, setErr] = useState('')

  // Same station, same day and same window: one crew can collect them in one run.
  const cand = pickups.filter((p) => p.st === 'Requested' && !p.bulk && !assignBlock(p))
  const byKey = {}
  cand.forEach((p) => (byKey[`${p.stn}|${p.date}|${p.win}`] ??= []).push(p))
  const groups = Object.entries(byKey)
    .filter(([, L]) => L.length >= 2)
    .sort(([a], [b]) => a.localeCompare(b))
  const runs = BULK_RUNS.filter((b) => stations.includes(b.stn))

  const consolidate = (L) => {
    if (L.length < 2) return toast('Need at least two pickups', true)
    const b = { id: `BP${101 + BULK_RUNS.length}`, stn: L[0].stn, date: L[0].date, win: L[0].win, ids: L.map((p) => p.id), st: 'Consolidated', t: Date.now() }
    BULK_RUNS.push(b)
    L.forEach((p) => (p.bulk = b.id))
    bump()
    toast(`${L.length} pickups consolidated into ${b.id}`)
  }
  const release = (b) => {
    runPickups(b).forEach((p) => (p.bulk = ''))
    b.ids = []
    b.st = 'Closed'
    bump()
    toast(`${b.id} released; its pickups can be scheduled one by one`)
  }
  const assign = () => {
    const L = runPickups(dlg).filter((p) => p.st === 'Requested')
    if (!L.length) return setErr('No open pickups left in this run')
    const blocked = L.map((p) => [p, assignBlock(p)]).find(([, why]) => why)
    if (blocked) return setErr(`${blocked[0].id}: ${blocked[1]}`)
    const v = vehicleById(f.v)
    if (!vehicleFree(v, f.r)) return setErr(`${v?.id ?? 'That vehicle'} belongs to another rider`)
    if (!vehicleOk(v, sumWt(L))) return setErr('Choose a vehicle that can carry the combined load')
    Object.assign(dlg, { st: 'Assigned', r: f.r, v: v.id })
    L.forEach((p) => assignPickup(p, f.r, v.id))
    bump()
    setDlg(null)
    toast(`${dlg.id} assigned to ${f.r}`)
  }
  const need = (wt) => vNeed(wt).toLowerCase()

  return (
    <>
      <PageHead title="Bulk pickup" sub="Consolidate pickups at the same station, day and time window into one collection run, then assign one crew member and a vehicle sized for the combined load." />
      <Kpis
        items={[
          { v: groups.length, l: 'Windows with 2+ pickups' },
          { v: groups.reduce((a, [, L]) => a + L.length, 0), l: 'Pickups that can be combined' },
          { v: runs.filter((b) => b.st === 'Consolidated').length, l: 'Consolidated, to assign' },
          { v: runs.filter((b) => runStatus(b) === 'Assigned').length, l: 'Bulk runs on the road' },
        ]}
      />
      <Card title="Ready to consolidate">
        {groups.length ? (
          <Table cols={['Station and window', 'Pickups', 'Shipments#', 'Consolidated weight#', 'Vehicle needed', '']}>
            {groups.map(([key, L]) => {
              const k = L[0].stn
              return (
                <tr key={key}>
                  <Td><b>{STATIONS[k].name}</b><br /><small className="text-muted">{dayLabel(L[0].date)} {L[0].win}</small></Td>
                  <Td>{L.map((p) => <div key={p.id}><span className="font-mono">{p.id}</span> · {p.mer}</div>)}</Td>
                  <Td num>{L.reduce((a, p) => a + p.pk, 0)}</Td>
                  <Td num>{sumWt(L)} kg</Td>
                  <Td>{vNeed(sumWt(L))}</Td>
                  <Td>{!readOnly && <Button small variant="primary" onClick={() => consolidate(L)}>Consolidate</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : (
          <Empty>No station has two or more approved, packed and unassigned pickups in the same window</Empty>
        )}
      </Card>
      <Card title="Bulk runs">
        {runs.length ? (
          <Table cols={['Bulk ID', 'Station and window', 'Pickups#', 'Shipments#', 'Weight#', 'Crew and vehicle', 'Status', '']}>
            {runs.map((b) => {
              const L = runPickups(b)
              const s = runStatus(b)
              const held = L.some((p) => MERCHANT.hold[p.mer])
              return (
                <tr key={b.id}>
                  <Td className="font-mono">{b.id}</Td>
                  <Td>{STATIONS[b.stn].name}<br /><small className="text-muted">{b.date ? `${dayLabel(b.date)} ${b.win}` : '—'}</small></Td>
                  <Td num>{L.length}<br /><small className="text-muted">{L.filter((p) => pkStat(p) === 'Completed').length} collected</small></Td>
                  <Td num>{L.reduce((a, p) => a + p.pk, 0)}</Td>
                  <Td num>{sumWt(L)} kg</Td>
                  <Td>{b.r ? <>{b.r}<br /><small className="font-mono text-muted">{b.v}</small></> : '—'}</Td>
                  <Td>
                    <span className="inline-flex flex-wrap gap-1">
                      <Badge tone={RUN_TONE[s]}>{s}</Badge>
                      {held && b.st === 'Consolidated' && <Badge tone="r">Merchant on hold</Badge>}
                    </span>
                  </Td>
                  <Td>
                    {!readOnly && b.st === 'Consolidated' && (
                      <div className="flex flex-wrap gap-1.5">
                        <Button small variant="primary" onClick={() => { const r = RIDERS[b.stn][0]; setF({ r, v: riderVehicle(r)?.id ?? '' }); setErr(''); setDlg(b) }}>Assign</Button>
                        <Button small onClick={() => release(b)}>Release</Button>
                      </div>
                    )}
                  </Td>
                </tr>
              )
            })}
          </Table>
        ) : (
          <Empty>No bulk runs yet</Empty>
        )}
      </Card>
      {dlg && (() => {
        const wt = sumWt(runPickups(dlg))
        return (
          <Modal title={`Assign ${dlg.id}`} onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" onClick={assign}>Assign</Button></>}>
            <p className="mb-3 text-sm text-muted">{plural(dlg.ids.length, 'pickup')} · {wt} kg · needs {article(need(wt))} {need(wt)} or bigger</p>
            <Field label="Crew"><select className={inputCls} value={f.r} onChange={(e) => setF({ ...f, r: e.target.value, v: riderVehicle(e.target.value)?.id ?? '' })}>{RIDERS[dlg.stn].map((r) => <option key={r}>{r}</option>)}</select></Field>
            <Field label="Vehicle">
              <select className={inputCls} value={f.v} onChange={(e) => setF({ ...f, v: e.target.value })}>
                <option value="">Select</option>
                <VehicleOptions stn={dlg.stn} wt={wt} r={f.r} />
              </select>
            </Field>
            {err && <p className="font-semibold text-accent">{err}</p>}
          </Modal>
        )
      })()}
    </>
  )
}
